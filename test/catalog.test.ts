import assert from "node:assert/strict";
import { it } from "node:test";
import { baseUrlFor, isGatewayAddress, mapMagpieCatalog, normalizeGatewayRoot } from "../catalog.ts";
import { DEFAULT_GATEWAY_URL } from "../gateway-address.ts";
import { magpieRequestProvider } from "../worker.ts";

it("normalizes gateway roots and accepts only credential-free http(s) addresses", () => {
	assert.equal(normalizeGatewayRoot(` ${DEFAULT_GATEWAY_URL}/v1/ `), DEFAULT_GATEWAY_URL);
	assert.equal(baseUrlFor("http://localhost:3425/v1", "openai-responses"), "http://localhost:3425/v1");
	assert.equal(baseUrlFor("http://localhost:3425/v1", "anthropic-messages"), "http://localhost:3425");
	assert.equal(isGatewayAddress("https://gateway.example/v1"), true);
	assert.equal(isGatewayAddress("ftp://gateway.example"), false);
	assert.equal(isGatewayAddress("https://key:secret@gateway.example"), false);
	assert.equal(isGatewayAddress("not a URL"), false);
});

it("maps live catalog fields and Pi's defaults without dropping reasoning levels", () => {
	const models = mapMagpieCatalog(
		[
			{
				id: "reasoning-model",
				context_window: 200_000,
				max_output_tokens: 32_000,
				reasoning: true,
				supported_reasoning_levels: [{ effort: "high" }, { effort: "none" }, { effort: "low" }],
				modalities: { input: ["text", "image"] },
			},
			{ id: "plain-model", reasoning: false },
			{ id: "plain-model" },
			{ name: "missing-id" },
		],
		"http://localhost:3425/v1",
		"openai-responses",
	);
	assert.equal(models.length, 2);
	assert.deepEqual(models[0], {
		type: "chat",
		id: "reasoning-model",
		name: "reasoning-model",
		api: "openai-responses",
		provider: "magpie",
		baseUrl: "http://localhost:3425/v1",
		reasoning: true,
		thinkingLevelMap: { off: "none", low: "low", high: "high" },
		input: ["text", "image"],
		cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
		contextWindow: 200_000,
		maxTokens: 32_000,
	});
	assert.equal(models[1]?.reasoning, false);
	assert.equal(models[1]?.contextWindow, 128_000);
	assert.equal(models[1]?.maxTokens, 16_384);
	assert.deepEqual(models[1]?.input, ["text"]);
});

it("registers a provider whose requests support exactly Magpie's three APIs", () => {
	const provider = magpieRequestProvider();
	assert.equal(provider.id, "magpie");
	assert.equal(provider.name, "Magpie");
	assert.deepEqual(provider.chatApis, ["openai-responses", "openai-completions", "anthropic-messages"]);
	assert.deepEqual(provider.getModels(), []);
});
