// Magpie's Make and Settings faces. The page handles only an Auth attempt id, never the key; the finished attempt is
// adopted by the kind's server code, which stores its credential in Pi's vault.

import { Stack, Text } from "@earendil-works/elanor-react";
import { type Context, defineFacet, type InputOf, Translations } from "@earendil-works/pi-roam/v1";
import { type AttemptId, flowOf } from "@earendil-works/pi-roam/v1/auth";
import {
	ActionRow,
	ErrorLine,
	InputRow,
	type MakeProps,
	PickRow,
	RefreshIcon,
	RowList,
	RowNote,
	type ThingSettingsProps,
	thingPage,
	useAction,
	useMakeState,
	useMessages,
	ValueRow,
} from "@earendil-works/pi-roam/v1/web";
import { SignInForm, SignInResume } from "@earendil-works/pi-roam/v1/web/auth";
import { ModelsRefreshedRow, ModelsRow, PromptCacheSettings } from "@earendil-works/pi-roam/v1/web/providers";
import { useState } from "react";
import { MAGPIE_APIS, type MagpieApi, type MagpieConnection, MagpieProvider } from "./contract.ts";
import { DEFAULT_GATEWAY_URL, isGatewayAddress, normalizeGatewayRoot } from "./gateway-address.ts";
import { MagpieIcon } from "./magpie-icon.tsx";
import { messages } from "./messages.ts";

const FLOW = flowOf(MagpieProvider);
const STATUS_READ = ["info"] as const;
const SETTINGS_READ = ["info", "connection", "models", "modelsRefreshedAt", "promptCache"] as const;

export default defineFacet((_host, self) => {
	thingPage(self, MagpieProvider, {
		title: messages.message("kindTitle"),
		icon: MagpieIcon,
		views: [],
		configuration: true,
		make: { component: MagpieMake },
		status: { component: MagpieStatus, read: STATUS_READ },
		settings: { component: MagpieSettings, read: SETTINGS_READ },
	});
	self.contribute(Translations, messages.translations);
});

/** New provider: gateway root, protocol and a vault-backed key sign-in. */
function MagpieMake({ onState, blocked, prefill }: MakeProps<InputOf<typeof MagpieProvider>>) {
	const { t } = useMessages(messages);
	const [address, setAddress] = useState(prefill?.baseUrl ?? DEFAULT_GATEWAY_URL);
	const [api, setApi] = useState<MagpieApi>(prefill?.api ?? MAGPIE_APIS[0]);
	const [done, setDone] = useState<AttemptId | undefined>(undefined);
	useMakeState(onState, () => {
		if (!isGatewayAddress(address.trim())) return { kind: "missing", line: t("checkAddress") };
		if (done === undefined) return { kind: "missing", line: t("finishSignIn") };
		return {
			kind: "ready",
			input: { baseUrl: normalizeGatewayRoot(address), api, attempt: done },
			name: "Magpie",
		};
	}, [address, api, done, t]);
	return (
		<div data-magpie-make={blocked ? "blocked" : ""} inert={blocked}>
			<RowList>
				<InputRow
					data={{ "data-magpie-address": "" }}
					label={t("address")}
					onChange={setAddress}
					placeholder={DEFAULT_GATEWAY_URL}
					value={address}
				/>
				<PickRow
					data={{ "data-magpie-api": api }}
					label={t("api")}
					onPick={setApi}
					presentation="dropdown"
					options={MAGPIE_APIS.map((value) => ({ value, label: value }))}
					value={api}
				/>
			</RowList>
			<RowNote>{t("addressHint")}</RowNote>
			<RowNote>{t("keyHint")}</RowNote>
			<SignInResume value="started-here">
				<SignInForm
					flow={FLOW}
					name="Magpie"
					onDone={setDone}
					onUndone={() => setDone(undefined)}
					press="choices"
				/>
			</SignInResume>
		</div>
	);
}

/** The status line reads only the interface's public login info. */
function MagpieStatus({ held }: ThingSettingsProps<typeof MagpieProvider, typeof STATUS_READ>) {
	const { t } = useMessages(messages);
	const status = held.data.info.status;
	return <Text data-magpie-status={status}>{t(status === "signedIn" ? "signedIn" : "signInNeeded")}</Text>;
}

/** Settings: connection, model catalog, refresh, re-authentication and prompt-cache controls. */
function MagpieSettings({ thing, held, readOnly }: ThingSettingsProps<typeof MagpieProvider, typeof SETTINGS_READ>) {
	const { t } = useMessages(messages);
	const { info, connection, models, modelsRefreshedAt, promptCache } = held.data;
	const manage = readOnly ? undefined : held.can.manage;
	const configure = readOnly ? undefined : held.can.configure;
	const refreshing = useAction(manage);
	const signing = useAction(manage);
	const saving = useAction(configure);
	const refresh = manage?.refreshModels;
	const again = manage?.signInAgain;
	return (
		<Stack align="stretch" gap="small" data-magpie-settings="">
			<ConnectionEditor
				key={`${connection.baseUrl}/${connection.api}`}
				connection={connection}
				readOnly={configure === undefined}
				saving={saving}
				save={configure?.setConnection}
			/>
			<RowList>
				<ModelsRow models={models.rows} providerName={info.providerName} />
				<ModelsRefreshedRow
					refreshedAt={modelsRefreshedAt}
					refresh={
						refresh === undefined
							? undefined
							: { run: () => void refreshing.run((ctx) => refresh({}, ctx)), pending: refreshing.pending }
					}
				/>
			</RowList>
			<ErrorLine text={refreshing.error} />
			{again === undefined ? null : (
				<div data-magpie-sign-in-again="">
					<SignInForm
						flow={FLOW}
						Icon={RefreshIcon}
						label={t("signInAgain")}
						name="Magpie"
						onDone={(attempt) => void signing.run((ctx) => again({ attempt }, ctx))}
						press="row"
					/>
					<ErrorLine text={signing.error} />
				</div>
			)}
			<PromptCacheSettings promptCache={promptCache} provider={thing} set={manage?.setPromptCache} />
		</Stack>
	);
}

/** The current route, editable with Configure. Saving a new route clears its old credential by design. */
function ConnectionEditor({
	connection,
	readOnly,
	saving,
	save,
}: {
	readonly connection: { readonly baseUrl: string; readonly api: MagpieApi };
	readonly readOnly: boolean;
	readonly saving: ReturnType<typeof useAction>;
	readonly save?: (input: MagpieConnection, context: Context) => Promise<unknown>;
}) {
	const { t } = useMessages(messages);
	const [address, setAddress] = useState(connection.baseUrl);
	const [api, setApi] = useState<MagpieApi>(connection.api);
	if (readOnly) {
		return (
			<RowList>
				<ValueRow label={t("address")} value={connection.baseUrl} />
				<ValueRow label={t("api")} value={connection.api} />
			</RowList>
		);
	}
	const unchanged = normalizeGatewayRoot(address) === connection.baseUrl && api === connection.api;
	return (
		<div inert={saving.pending} data-magpie-connection="">
			<RowList>
				<InputRow label={t("address")} onChange={setAddress} value={address} />
				<PickRow
					label={t("api")}
					onPick={setApi}
					presentation="dropdown"
					options={MAGPIE_APIS.map((value) => ({ value, label: value }))}
					value={api}
				/>
				<ActionRow
					disabled={saving.pending || unchanged || !isGatewayAddress(address.trim())}
					label={t("saveConnection")}
					onChoose={() => void saving.run((ctx) => save!({ baseUrl: normalizeGatewayRoot(address), api }, ctx))}
				/>
			</RowList>
			<ErrorLine text={saving.error} />
		</div>
	);
}
