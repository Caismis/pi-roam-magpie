// The texts Magpie's provider form, Settings and sign-in flow show.

import { roamPlugin } from "./plugin.ts";

export const messages = roamPlugin.messages({
	en: {
		kindTitle: "Magpie",
		tickConfigure: "Configure",
		address: "Gateway address",
		api: "API",
		addressHint: "The gateway root, with or without /v1.",
		keyHint: 'Optional for a local gateway. Leave it empty to use the default key "magpie".',
		keyMethod: "Magpie gateway API key",
		keyPrompt: 'Gateway API key (optional; default "magpie")',
		finishSignIn: "Finish signing in first.",
		checkAddress: "Enter an http(s) gateway address.",
		signedIn: "Signed in · API key",
		signInNeeded: "Sign in again for this gateway",
		signInAgain: "Sign in again",
		saveConnection: "Save connection",
		connectionSaved: "Connection saved. Sign in again for the new route.",
		refreshFailed: (details: string) => `Couldn't refresh Magpie's models. ${details}`,
		noAttempt: "Sign in to Magpie first.",
		keyMissing: "Sign in to Magpie for this gateway.",
		routeChanged: "The gateway changed during sign-in. Try again.",
		noRequestCode: (api: string) => `Magpie has no request code for ${api}.`,
	},
});
