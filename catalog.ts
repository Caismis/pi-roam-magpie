// Magpie's host-independent gateway and catalog mapping. The tolerant wire parsing and ETag client are shared with the
// original Pi extension through @x-magpie/core; this module only applies Pi Roam's model defaults.

import type { Api, Model } from "@earendil-works/pi-roam/v1";
import type { ModelId } from "@earendil-works/pi-roam/v1/providers";
import { baseUrlFor, type GatewayRow, parseCatalog } from "@x-magpie/core";
import { MAGPIE_NAME, MAGPIE_PROVIDER, type MagpieApi } from "./contract.ts";

export { baseUrlFor, fetchCatalog } from "@x-magpie/core";
export {
	DEFAULT_API,
	DEFAULT_API_KEY,
	DEFAULT_GATEWAY_URL,
	isGatewayAddress,
	normalizeGatewayRoot,
} from "./gateway-address.ts";

/** The default request limits when a gateway row omits them, matching the original Pi extension. */
export const DEFAULT_CONTEXT_WINDOW = 128_000;
export const DEFAULT_MAX_TOKENS = 16_384;

/** One live catalog as pi-ai model definitions for Pi Roam. */
export function mapMagpieCatalog(rows: GatewayRow[], gatewayUrl: string, api: MagpieApi): Model<Api>[] {
	const baseUrl = baseUrlFor(gatewayUrl, api);
	return parseCatalog(rows).map((model) => {
		const levels = typeof model.reasoning === "object" ? model.reasoning.levels : undefined;
		const known = levels !== undefined && Object.keys(levels).length > 0;
		return {
			type: "chat",
			id: model.id as ModelId,
			name: model.name ?? model.id,
			api,
			provider: MAGPIE_PROVIDER,
			baseUrl,
			reasoning: levels !== undefined,
			...(known ? { thinkingLevelMap: levels } : {}),
			input: model.input ?? ["text"],
			cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
			contextWindow: model.contextWindow ?? DEFAULT_CONTEXT_WINDOW,
			maxTokens: model.maxOutputTokens ?? DEFAULT_MAX_TOKENS,
		} as Model<Api>;
	});
}

/** A stable provider label for diagnostics and request-auth source lines. */
export function magpieSource(): string {
	return `${MAGPIE_NAME} API key`;
}
