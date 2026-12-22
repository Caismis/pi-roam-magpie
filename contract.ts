// Magpie's public contract: a model provider people make with a gateway address, its wire API and a finished key
// sign-in. The credential itself never belongs to this contract; Auth hands it to the server, which keeps it in Secrets.

import { editor, type IdOf, method, nul, obj, oneOf, str } from "@earendil-works/pi-roam/v1";
import { AttemptId } from "@earendil-works/pi-roam/v1/auth";
import { ModelProvider, type ProviderTypeId } from "@earendil-works/pi-roam/v1/providers";
import { messages } from "./messages.ts";
import { roamPlugin } from "./plugin.ts";

/** The wire protocols a Magpie gateway speaks. */
export const MAGPIE_APIS = ["openai-responses", "openai-completions", "anthropic-messages"] as const;

/** A wire protocol a Magpie gateway speaks. */
export const MagpieApi = oneOf(...MAGPIE_APIS);

/** A wire protocol a Magpie gateway speaks. */
export type MagpieApi = (typeof MAGPIE_APIS)[number];

/** The provider id and display name Pi Roam shows in its model picker. */
export const MAGPIE_PROVIDER = "magpie" as ProviderTypeId;
export const MAGPIE_NAME = "Magpie";

/** The gateway's connection, safe for everyone let in on the provider to read. */
export const MagpieConnection = obj({
	baseUrl: str({ min: 1, max: 2000 }),
	api: MagpieApi,
});

/** The gateway's connection, safe for everyone let in on the provider to read. */
export type MagpieConnection = {
	readonly baseUrl: string;
	readonly api: MagpieApi;
};

/**
 * A Magpie gateway (`magpie.roam.provider`). Its catalog comes from `GET <gateway>/v1/models`; its API key stays in
 * Pi's vault. Configure changes the route and deliberately clears the old key and cached catalog, so a credential is
 * never sent to a destination other than the one for which it was entered.
 */
export const MagpieProvider = roamPlugin.thing("provider", {
	implements: ModelProvider,
	version: 1,
	make: { atLeast: editor, for: "people" },
	state: { connection: MagpieConnection },
	methods: {
		/** Changes the gateway route; the person then signs in again for that route. */
		setConnection: method(MagpieConnection, nul()),
	},
	ticks: {
		configure: { label: messages.message("tickConfigure"), gives: ["setConnection"], for: "people" },
	},
	input: obj({
		baseUrl: str({ min: 1, max: 2000 }),
		api: MagpieApi,
		attempt: AttemptId,
	}),
});

/** A Magpie model provider thing's id. */
export type MagpieProviderId = IdOf<typeof MagpieProvider>;
export const MagpieProviderId = str<MagpieProviderId>();
