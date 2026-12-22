// Magpie on the server: a shared account object per provider keeps its connection, cached catalog and refresh loop;
// the kind's objects expose the model-provider interface. API keys enter through Auth and are read from Secrets only
// long enough to build one catalog request or one model request's authorization.

import {
	arr,
	bool,
	type Ctx,
	defineFacet,
	type EpochMs,
	type FacetHost,
	invalid,
	type JsonValue,
	method,
	nul,
	num,
	obj,
	opt,
	PersonId,
	type PiRoamPrincipal,
	reportError,
	type Schema,
	str,
	unknown,
} from "@earendil-works/pi-roam/v1";
import { AttemptId, flowOf } from "@earendil-works/pi-roam/v1/auth";
import {
	DEFAULT_PROMPT_CACHE,
	ModelId,
	ModelProviderInfo,
	ModelsRefreshedAt,
	PromptCache,
	RequestAuth,
} from "@earendil-works/pi-roam/v1/providers";
import { thingServer } from "@earendil-works/pi-roam/v1/server";
import { type CredentialFlow, CredentialFlows, saveSignInCredential } from "@earendil-works/pi-roam/v1/server/auth";
import {
	CheckSchedule,
	ModelDefinitions,
	ModelRows,
	modelInfo,
	modelRows,
	setPromptCache,
} from "@earendil-works/pi-roam/v1/server/providers";
import { Secrets, withSecret } from "@earendil-works/pi-roam/v1/server/secrets";
import {
	baseUrlFor,
	DEFAULT_API,
	DEFAULT_API_KEY,
	DEFAULT_GATEWAY_URL,
	fetchCatalog,
	isGatewayAddress,
	magpieSource,
	mapMagpieCatalog,
	normalizeGatewayRoot,
} from "./catalog.ts";
import {
	MAGPIE_NAME,
	MAGPIE_PROVIDER,
	MagpieApi,
	MagpieConnection,
	MagpieProvider,
	MagpieProviderId,
} from "./contract.ts";
import { messages } from "./messages.ts";
import { roamPlugin } from "./plugin.ts";

const FOUR_HOURS = 4 * 60 * 60 * 1000;
const RETRY_DELAY = 15 * 60 * 1000;

/** The selected credential's opaque vault token and the route it was entered for. Never the key itself. */
const ConnectionValue = roamPlugin.thingValue(MagpieProvider, "connection", {
	version: 1,
	schema: obj({ baseUrl: str(), api: MagpieApi, token: str() }),
	empty: { baseUrl: DEFAULT_GATEWAY_URL, api: DEFAULT_API, token: "" },
});

/** The last usable model catalog, available offline at the next activation. */
type StoredCatalog = { models: JsonValue[]; checkedAt: number; etag?: string };
const CatalogValue = roamPlugin.thingValue(MagpieProvider, "catalog", {
	version: 1,
	// Model definitions are JSON by construction. The wire schema stays tolerant; this cast supplies ThingValue's
	// JSON-only static type without weakening the runtime check of the other fields.
	schema: obj({ models: arr(unknown()), checkedAt: num(), etag: opt(str()) }) as unknown as Schema<StoredCatalog>,
	empty: { models: [], checkedAt: 0 },
});
const EMPTY_CATALOG: StoredCatalog = { models: [], checkedAt: 0 };

/** Pi Roam's common prompt-cache settings for this provider. */
const PromptCacheValue = roamPlugin.thingValue(MagpieProvider, "prompt-cache", {
	version: 1,
	schema: PromptCache,
	empty: DEFAULT_PROMPT_CACHE,
});

/** One provider's shared account, whatever pages and workers hold it. */
const MagpieAccount = roamPlugin.local("account", {
	version: 1,
	params: { provider: MagpieProviderId },
	members: {
		connection: MagpieConnection,
		info: ModelProviderInfo,
		rows: ModelRows,
		refreshedAt: ModelsRefreshedAt,
		definition: method(obj({ model: ModelId }), unknown()),
		authorize: method(obj({}), RequestAuth),
		signIn: method(obj({ person: PersonId, attempt: AttemptId }), nul()),
		setConnection: method(MagpieConnection, nul()),
		refresh: method(obj({ force: bool() }), nul()),
	},
});

/** The key sign-in flow. An empty key means Magpie's documented local default, not an absent credential. */
function magpieFlow(): CredentialFlow {
	return {
		flow: flowOf(MagpieProvider),
		methods: [{ method: "api_key", label: messages.message("keyMethod") }],
		failures: "own",
		run: async (interaction) => {
			const entered = await interaction.prompt({
				type: "secret",
				message: "Gateway API key (optional; default magpie)",
			});
			return { type: "api_key", key: entered.trim() || DEFAULT_API_KEY };
		},
	};
}

/** Checks and canonicalizes a route entered on the page or by a kind method. */
function connectionOf(input: MagpieConnection): MagpieConnection {
	const baseUrl = normalizeGatewayRoot(input.baseUrl);
	if (!isGatewayAddress(baseUrl)) {
		throw invalid("args", "magpie: the gateway must be an http(s) address without URL credentials", {
			message: messages.message("checkAddress"),
		});
	}
	return { baseUrl, api: input.api };
}

/** Serves one shared Magpie account per provider thing. */
function serveAccount(host: FacetHost<PiRoamPrincipal>): void {
	host.serve(MagpieAccount, ({ provider }, self) => {
		const connection = ConnectionValue.at(self, provider);
		const catalog = CatalogValue.at(self, provider);
		const schedule = new CheckSchedule();
		// A connection change makes a fresh catalog due at once. The refresh also compares the complete route and
		// credential token before saving, so an answer for an old selection can never replace the new one.
		self.on(connection.value, () => schedule.dueAt(0));

		/** One request's authorization, resolved from the route and credential selected now. */
		const authorize = async (ctx: Ctx<PiRoamPrincipal>): Promise<RequestAuth> => {
			const selected = connection.value.value;
			if (selected.token === "") {
				throw invalid("args", `magpie: ${provider} has no credential`, {
					message: messages.message("keyMissing"),
				});
			}
			const secrets = await ctx.get(Secrets, {});
			return withSecret(
				secrets,
				{ thing: provider, token: selected.token },
				(bytes) => {
					let credential: unknown;
					try {
						credential = JSON.parse(new TextDecoder().decode(bytes));
					} catch {
						throw new Error("magpie: the saved credential is not readable");
					}
					const key = (credential as { key?: unknown } | null)?.key;
					if (typeof key !== "string") throw new Error("magpie: the saved credential has no API key");
					return {
						auth: {
							apiKey: key || DEFAULT_API_KEY,
							baseUrl: baseUrlFor(selected.baseUrl, selected.api),
						},
						source: magpieSource(),
					};
				},
				ctx,
			);
		};

		/** Fetches and saves the live catalog. A route or credential change while it ran discards its answer. */
		const refresh = async (force: boolean, ctx: Ctx<PiRoamPrincipal>): Promise<null> => {
			const selected = connection.value.value;
			const previous = catalog.value.value;
			const { auth } = await authorize(ctx);
			const fetched = await fetchCatalog(selected.baseUrl, {
				apiKey: auth.apiKey,
				etag: force ? undefined : previous.etag,
				signal: ctx.abortSignal,
			});
			if ("error" in fetched) {
				throw invalid("args", `magpie: ${provider}: ${fetched.error}`, {
					message: messages.message("refreshFailed", fetched.error),
				});
			}
			const current = connection.value.value;
			if (current.baseUrl !== selected.baseUrl || current.api !== selected.api || current.token !== selected.token) {
				throw invalid("args", `magpie: ${provider}'s route changed during its refresh`, {
					message: messages.message("routeChanged"),
				});
			}
			const next: StoredCatalog =
				"unchanged" in fetched
					? { ...previous, checkedAt: Date.now() }
					: {
							models: mapMagpieCatalog(fetched.rows, selected.baseUrl, selected.api) as unknown as JsonValue[],
							checkedAt: Date.now(),
							...(fetched.etag === undefined ? {} : { etag: fetched.etag }),
						};
			await catalog.update(() => next, ctx);
			return null;
		};

		schedule.dueAt(0);
		self.onLive((ctx) =>
			schedule.run(async () => {
				try {
					await refresh(false, ctx);
					schedule.dueIn(FOUR_HOURS);
				} catch (error) {
					reportError(`magpie: refreshing ${provider}'s models`, error, ctx);
					schedule.dueIn(catalog.value.value.models.length === 0 ? RETRY_DELAY : FOUR_HOURS);
				}
			}, ctx),
		);

		return {
			connection: self.derive([connection.value], ([selected]) => ({
				baseUrl: selected.baseUrl,
				api: selected.api,
			})),
			info: self.derive([connection.value], ([selected]) => ({
				providerType: MAGPIE_PROVIDER,
				providerName: MAGPIE_NAME,
				method: "api_key" as const,
				status: selected.token === "" ? ("signInAgain" as const) : ("signedIn" as const),
				catalog: { kind: "listed" as const },
			})),
			rows: modelRows(
				self,
				self.derive([catalog.value], ([saved]) =>
					saved.models.map((model) => modelInfo(model as unknown as Parameters<typeof modelInfo>[0])),
				),
			),
			refreshedAt: self.derive(
				[catalog.value],
				([saved]): ModelsRefreshedAt =>
					saved.checkedAt === 0 ? { kind: "never" } : { kind: "refreshed", at: saved.checkedAt as EpochMs },
			),
			definition: async ({ model }) =>
				catalog.value.value.models.find((entry) => (entry as { id?: unknown }).id === model) ?? null,
			authorize: (_args, ctx) => authorize(ctx),
			signIn: async ({ person, attempt }, ctx) => {
				const selected = connection.value.value;
				const secrets = await ctx.get(Secrets, {});
				const { token } = await saveSignInCredential(
					{ person, attempt, flow: flowOf(MagpieProvider), thing: provider, binding: "unbound" },
					(credential) => {
						const key = (credential as { key?: unknown } | null)?.key;
						if (typeof key !== "string") throw new Error("magpie: the sign-in returned no API key");
						return { value: { type: "api_key", key: key || DEFAULT_API_KEY }, metadata: null };
					},
					ctx,
				);
				try {
					await connection.update((current) => {
						if (current.baseUrl !== selected.baseUrl || current.api !== selected.api) {
							throw invalid("args", `magpie: ${provider}'s route changed during sign-in`, {
								message: messages.message("routeChanged"),
							});
						}
						return { ...current, token };
					}, ctx);
				} catch (error) {
					await secrets.remove({ thing: provider, token }, ctx).catch(() => undefined);
					throw error;
				}
				await secrets.keepOnly({ thing: provider, tokens: [token] }, ctx);
				return null;
			},
			setConnection: async (input, ctx) => {
				const next = connectionOf(input);
				const previous = connection.value.value;
				if (next.baseUrl === previous.baseUrl && next.api === previous.api) return null;
				await connection.update(() => ({ ...next, token: "" }), ctx);
				await catalog.update(() => EMPTY_CATALOG, ctx);
				// A route change never carries a credential to another destination.
				await (await ctx.get(Secrets, {})).keepOnly({ thing: provider }, ctx);
				return null;
			},
			refresh: async ({ force }, ctx) => refresh(force, ctx),
		};
	});
}

export default defineFacet((host, self) => {
	serveAccount(host);
	thingServer(host, MagpieProvider, {
		policy: { restrict: {} },
		values: [ConnectionValue, CatalogValue, PromptCacheValue],
		implement: ({ thing, caller, self: object }) => {
			const account = object.get(MagpieAccount, { provider: thing });
			const promptCache = PromptCacheValue.at(object, thing);
			return {
				connection: account.connection,
				info: account.info,
				models: object.list("models", account.rows).value,
				modelsRefreshedAt: account.refreshedAt,
				authorize: (_args, ctx) => account.authorize({}, ctx),
				signInAgain: async ({ attempt }, ctx) => {
					if (caller.kind !== "person" || caller.person === undefined) {
						throw invalid("args", "magpie: sign-in must be adopted through a person", {
							message: messages.message("noAttempt"),
						});
					}
					return account.signIn({ person: caller.person, attempt }, ctx);
				},
				refreshModels: async (_args, ctx) => account.refresh({ force: true }, ctx),
				promptCache: promptCache.value,
				setPromptCache: (change, ctx) => setPromptCache(promptCache, change, ctx),
				setConnection: (input, ctx) => account.setConnection(input, ctx),
			};
		},
		making: async ({ thing, input, by }, ctx) => {
			if (by.kind !== "person" || by.person === undefined) {
				throw invalid("args", "magpie: only a person makes a provider", {
					message: messages.message("noAttempt"),
				});
			}
			const connection = connectionOf(input);
			const { token } = await saveSignInCredential(
				{ person: by.person, attempt: input.attempt, flow: flowOf(MagpieProvider), thing, binding: "unbound" },
				(credential) => {
					const key = (credential as { key?: unknown } | null)?.key;
					if (typeof key !== "string") throw new Error("magpie: the sign-in returned no API key");
					return { value: { type: "api_key", key: key || DEFAULT_API_KEY }, metadata: null };
				},
				ctx,
			);
			await ConnectionValue.start(thing, { ...connection, token }, ctx);
			await CatalogValue.start(thing, EMPTY_CATALOG, ctx);
		},
	});
	self.contribute(CredentialFlows, [magpieFlow()]);
	self.contribute(ModelDefinitions, [
		{
			kind: MagpieProvider.name,
			definition: async (provider, model, ctx) => {
				const found = await (await ctx.get(MagpieAccount, { provider: provider as MagpieProviderId })).definition(
					{ model },
					ctx,
				);
				return (found ?? undefined) as JsonValue | undefined;
			},
		},
	]);
});
