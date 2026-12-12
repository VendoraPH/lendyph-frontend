/**
 * Settings → Vendora Link's Settings Link client and the runtime switches'
 * read, over REAL HTTP against a stub of the Vendora Settings Link contract
 * (notes/vendora-crm/settings-contracts.md §2 and §6).
 *
 * WHAT THIS PROVES: each call goes to the contract's method and path with its
 * body; answers are read bare or in Lendy's `{data}` envelope; a token is
 * returned only by issueToken; the override refusal keeps its `code`; 404
 * (the switch off) reaches the page as a 404. WHAT IT DOES NOT PROVE: that the
 * backend behaves as written.
 */
import { test, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { createServer, type Server, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { httpStatusOf } from "@/lib/api-error";
import { isOverrideRequired } from "@/app/(app)/settings/menu-visibility/_lib/menu-visibility-view";
import type { VendorSettingsLink } from "@/types/vendor-settings";

const LINK: VendorSettingsLink = {
  enabled: true,
  allowed_ips: ["203.0.113.4"],
  token: { hint: "vs_…abcd", created_at: "2026-12-12T02:00:00Z", created_by: { name: "Lendy Super Admin" }, last_used_at: null },
  recent_changes: [{ at: "2026-12-12T02:30:00Z", description: "Changed through Vendora CRM by Arvin Edubas: Linda menu hidden" }],
};
const TOKEN = `vs_${"A1b2".repeat(10)}xyz`;
const OVERRIDE = { code: "override_required", message: "Enter the administrator password." };

let server: Server;
let seen: { method: string; path: string; body: unknown }[] = [];
let enveloped = false;
let overrideOpen = true;
let switchOn = true;
let modulesBody: unknown = { features: { fee_formulas: false, multi_branch: true } };
let settings: typeof import("./vendor-settings.service");
let modules: typeof import("./modules.service");

function send(res: ServerResponse, status: number, body?: unknown) {
  res.statusCode = status;
  if (body === undefined) return res.end();
  res.setHeader("Content-Type", "application/json");
  res.end(JSON.stringify(body));
}

const answer = (body: unknown) => (enveloped ? { data: body } : body);

before(async () => {
  server = createServer((req, res) => {
    let raw = "";
    req.on("data", (chunk) => (raw += chunk));
    req.on("end", () => {
      const path = new URL(req.url ?? "/", "http://127.0.0.1").pathname.replace(/^\/api/, "");
      const method = req.method ?? "";
      seen.push({ method, path, body: raw ? JSON.parse(raw) : null });
      if (path === "/modules" && method === "GET") return send(res, 200, modulesBody);
      if (!switchOn) return send(res, 404, { message: "Not Found" });
      if (method !== "GET" && !overrideOpen) return send(res, 403, OVERRIDE);
      if (path === "/settings/vendor-settings" && method === "GET") return send(res, 200, answer(LINK));
      if (path === "/settings/vendor-settings" && method === "PUT") {
        const body = JSON.parse(raw) as { allowed_ips: string[] };
        if (body.allowed_ips.includes("nope")) {
          return send(res, 422, { message: "Check the addresses.", errors: { "allowed_ips.0": ["Enter an IPv4 or IPv6 address."] } });
        }
        return send(res, 200, answer({ ...LINK, ...(body as object) }));
      }
      if (path === "/settings/vendor-settings/token" && method === "POST") return send(res, 201, answer({ token: TOKEN, hint: "vs_…zxyz" }));
      if (path === "/settings/vendor-settings/token" && method === "DELETE") return send(res, 204);
      return send(res, 404, { message: "not stubbed" });
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address() as AddressInfo;
  process.env.NEXT_PUBLIC_API_URL = `http://127.0.0.1:${port}/api`;
  settings = await import("./vendor-settings.service");
  modules = await import("./modules.service");
});

after(() => {
  server?.close();
});

beforeEach(() => {
  seen = [];
  enveloped = false;
  overrideOpen = true;
  switchOn = true;
  modulesBody = { features: { fee_formulas: false, multi_branch: true } };
});

test("the link is read from GET /settings/vendor-settings, bare or in the {data} envelope", async () => {
  assert.deepEqual(await settings.vendorSettingsService.settings(), LINK);
  enveloped = true;
  assert.deepEqual(await settings.vendorSettingsService.settings(), LINK);
  assert.deepEqual(seen.map((s) => `${s.method} ${s.path}`), ["GET /settings/vendor-settings", "GET /settings/vendor-settings"]);
});

test("a change PUTs the switch and the addresses together", async () => {
  const answered = await settings.vendorSettingsService.update({ enabled: false, allowed_ips: ["2001:db8::/32"] });
  assert.equal(answered.enabled, false);
  assert.deepEqual(seen.map((s) => [s.method, s.path, s.body]), [
    ["PUT", "/settings/vendor-settings", { enabled: false, allowed_ips: ["2001:db8::/32"] }],
  ]);
});

test("the server's words on the addresses come back as a 422", async () => {
  await assert.rejects(settings.vendorSettingsService.update({ enabled: true, allowed_ips: ["nope"] }), (err) => httpStatusOf(err) === 422);
});

test("issuing answers the token once; revoking answers 204", async () => {
  enveloped = true;
  assert.deepEqual(await settings.vendorSettingsService.issueToken(), { token: TOKEN, hint: "vs_…zxyz" });
  assert.equal(await settings.vendorSettingsService.revokeToken(), undefined);
  assert.deepEqual(seen.map((s) => `${s.method} ${s.path}`), ["POST /settings/vendor-settings/token", "DELETE /settings/vendor-settings/token"]);
});

test("a write without the override is refused with override_required, so the password dialog opens", async () => {
  overrideOpen = false;
  await assert.rejects(settings.vendorSettingsService.issueToken(), (err) => isOverrideRequired(err));
  await assert.rejects(settings.vendorSettingsService.revokeToken(), (err) => isOverrideRequired(err));
});

test("with the site's switch off every route answers 404, which hides the section", async () => {
  switchOn = false;
  await assert.rejects(settings.vendorSettingsService.settings(), (err) => httpStatusOf(err) === 404);
});

test("GET /modules reads the runtime switches, bare or enveloped", async () => {
  assert.deepEqual(await modules.modulesService.features(), { fee_formulas: false, multi_branch: true });
  modulesBody = { data: { features: { penalty_configs: false } } };
  assert.deepEqual(await modules.modulesService.features(), { penalty_configs: false });
  modulesBody = { message: "something else" };
  await assert.rejects(modules.modulesService.features());
});
