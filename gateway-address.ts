// Browser-safe gateway constants and address checks. This module deliberately imports nothing from @x-magpie/core:
// its package index also exports Node's shared-file configuration helpers, which must stay out of the web bundle.

import type { MagpieApi } from "./contract.ts";

export const DEFAULT_GATEWAY_URL = "http://127.0.0.1:3425";
export const DEFAULT_API: MagpieApi = "openai-responses";
export const DEFAULT_API_KEY = "magpie";

/** Whether `value` is an http(s) gateway address. Credentials in URLs are refused. */
export function isGatewayAddress(value: string): boolean {
	try {
		const url = new URL(value);
		return (url.protocol === "http:" || url.protocol === "https:") && url.username === "" && url.password === "";
	} catch {
		return false;
	}
}

/** The canonical gateway root: trimmed, without trailing slashes or one trailing /v1. */
export function normalizeGatewayRoot(value: string): string {
	return value.trim().replace(/\/+$/, "").replace(/\/v1$/, "");
}
