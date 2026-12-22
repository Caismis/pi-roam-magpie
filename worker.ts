// Magpie on a session's worker: model definitions and request auth come from the held provider on the server. Only
// pi-ai's protocol implementations run here, loaded lazily at the first request of each API.

import { defineFacet, PluginError, type Provider } from "@earendil-works/pi-roam/v1";
import {
	anthropicMessagesApi,
	openAICompletionsApi,
	openAIResponsesApi,
	type ProviderStreams,
} from "@earendil-works/pi-roam/v1/worker";
import { thingHarness } from "@earendil-works/pi-roam/v1/worker/harness";
import { ModelProviderCode } from "@earendil-works/pi-roam/v1/worker/providers";
import { MAGPIE_APIS, MAGPIE_NAME, MAGPIE_PROVIDER, type MagpieApi, MagpieProvider } from "./contract.ts";
import { messages } from "./messages.ts";
import { roamPlugin } from "./plugin.ts";

/** Pi's stream implementation for each API Magpie speaks. */
const FACTORIES: Record<MagpieApi, () => ProviderStreams> = {
	"openai-responses": openAIResponsesApi,
	"openai-completions": openAICompletionsApi,
	"anthropic-messages": anthropicMessagesApi,
};

/** A pi-ai provider which delegates each request to the implementation of that model's API. */
export function magpieRequestProvider(): Provider {
	const made = new Map<MagpieApi, ProviderStreams>();
	const streams = (api: string): ProviderStreams => {
		if (!(MAGPIE_APIS as readonly string[]).includes(api)) {
			throw new PluginError(roamPlugin.id("no-request-code"), `magpie: no request code for ${api}`, {
				message: messages.message("noRequestCode", api),
			});
		}
		const key = api as MagpieApi;
		let stream = made.get(key);
		if (stream === undefined) {
			stream = FACTORIES[key]();
			made.set(key, stream);
		}
		return stream;
	};
	return {
		id: MAGPIE_PROVIDER,
		name: MAGPIE_NAME,
		auth: { apiKey: { name: "Magpie API key", resolve: async () => undefined } },
		chatApis: MAGPIE_APIS,
		getModels: () => [],
		stream: (model, context, options) => streams(model.api).stream(model, context, options),
		streamSimple: (model, context, options) => streams(model.api).streamSimple(model, context, options),
	};
}

export default defineFacet((_host, self) => {
	thingHarness(self, MagpieProvider);
	self.contribute(ModelProviderCode, [{ kind: MagpieProvider.name, load: async () => magpieRequestProvider() }]);
});
