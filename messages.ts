// The texts Magpie's provider form, Settings and sign-in flow show.

import { roamPlugin } from "./plugin.ts";

/** Pi offers both a regional Chinese choice and a script-based Simplified Chinese choice; both use these texts. */
const SIMPLIFIED_CHINESE = {
	kindTitle: "Magpie",
	tickConfigure: "配置",
	address: "网关地址",
	api: "接口协议",
	addressHint: "网关根地址，带不带末尾 /v1 均可。",
	keyHint: "本地网关可留空，此时使用默认密钥“magpie”。",
	keyMethod: "Magpie 网关 API 密钥",
	keyPrompt: "网关 API 密钥（可选，默认为“magpie”）",
	finishSignIn: "请先完成登录。",
	checkAddress: "请输入有效的 http(s) 网关地址。",
	signedIn: "已登录 · API 密钥",
	signInNeeded: "请重新登录此网关",
	signInAgain: "重新登录",
	saveConnection: "保存连接",
	connectionSaved: "连接已保存。请重新登录新路由。",
	refreshFailed: (details: string) => `无法刷新 Magpie 模型。${details}`,
	noAttempt: "请先登录 Magpie。",
	keyMissing: "请登录此 Magpie 网关。",
	routeChanged: "登录期间网关已更改，请重试。",
	noRequestCode: (api: string) => `Magpie 不支持 ${api} 请求协议。`,
} as const;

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
	"zh-CN": SIMPLIFIED_CHINESE,
	"zh-Hans": SIMPLIFIED_CHINESE,
});
