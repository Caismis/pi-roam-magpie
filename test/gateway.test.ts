import assert from "node:assert/strict";
import { createServer, type Server } from "node:http";
import { afterEach, beforeEach, it } from "node:test";
import { fetchCatalog } from "../catalog.ts";

let server: Server;
let root: string;
let authorization: string | undefined;
let validator: string | undefined;

beforeEach(async () => {
	authorization = undefined;
	validator = undefined;
	server = createServer((request, response) => {
		authorization = request.headers.authorization;
		validator = request.headers["if-none-match"] as string | undefined;
		if (request.url !== "/v1/models") {
			response.writeHead(404).end();
			return;
		}
		if (request.headers.authorization !== "Bearer test-key") {
			response.writeHead(401, { "content-type": "application/json" }).end(JSON.stringify({ error: "no" }));
			return;
		}
		if (request.headers["if-none-match"] === '"catalog-1"') {
			response.writeHead(304).end();
			return;
		}
		response.writeHead(200, { "content-type": "application/json", etag: '"catalog-1"' });
		response.end(JSON.stringify({ models: [{ id: "one" }] }));
	});
	await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
	const address = server.address();
	assert.ok(address !== null && typeof address === "object");
	root = `http://127.0.0.1:${address.port}`;
});

afterEach(async () => {
	await new Promise<void>((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())));
});

it("fetches either models spelling with bearer auth and revalidates with ETag", async () => {
	const first = await fetchCatalog(`${root}/v1`, { apiKey: "test-key" });
	assert.deepEqual(first, { rows: [{ id: "one" }], etag: '"catalog-1"' });
	assert.equal(authorization, "Bearer test-key");
	const second = await fetchCatalog(root, { apiKey: "test-key", etag: '"catalog-1"' });
	assert.deepEqual(second, { unchanged: true });
	assert.equal(validator, '"catalog-1"');
});

it("returns a user-readable authentication failure", async () => {
	const result = await fetchCatalog(root, { apiKey: "wrong" });
	assert.ok("error" in result);
	assert.match(result.error, /check the magpie key/);
});
