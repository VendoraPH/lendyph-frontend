/**
 * The runtime switches' read (Vendora Settings Link contract §2, §9), over
 * REAL HTTP against a stub of `GET /modules`.
 *
 * WHAT THIS PROVES: the call goes to `GET /modules`; the answer is read bare
 * or in Lendy's `{data}` envelope; an answer without `features` is refused, so
 * the last good one is kept. WHAT IT DOES NOT PROVE: that the backend behaves
 * as written.
 */
import { test, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";

let server: Server;
let seen: string[] = [];
let body: unknown = null;
let modules: typeof import("./modules.service");

before(async () => {
  server = createServer((req, res) => {
    seen.push(`${req.method} ${new URL(req.url ?? "/", "http://127.0.0.1").pathname.replace(/^\/api/, "")}`);
    res.statusCode = 200;
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify(body));
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address() as AddressInfo;
  process.env.NEXT_PUBLIC_API_URL = `http://127.0.0.1:${port}/api`;
  modules = await import("./modules.service");
});

after(() => {
  server?.close();
});

beforeEach(() => {
  seen = [];
});

test("GET /modules reads the runtime switches, bare or enveloped", async () => {
  body = { features: { fee_formulas: false, multi_branch: true } };
  assert.deepEqual(await modules.modulesService.features(), { fee_formulas: false, multi_branch: true });
  body = { data: { features: { penalty_configs: false } } };
  assert.deepEqual(await modules.modulesService.features(), { penalty_configs: false });
  assert.deepEqual(seen, ["GET /modules", "GET /modules"]);
});

test("an answer without features is refused, so the last good one is kept", async () => {
  body = { message: "something else" };
  await assert.rejects(modules.modulesService.features());
});
