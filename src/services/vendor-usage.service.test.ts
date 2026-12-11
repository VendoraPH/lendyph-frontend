/**
 * Settings → Vendora Billing Link's client, driven over REAL HTTP against a
 * stub of S4 contract B (notes/vendora-crm/s4-contracts.md §B).
 *
 * WHAT THIS PROVES: each call goes to the contract's method and path with the
 * contract's body and query; PATCH sends only the fields that change; the
 * answers are read whether bare or in Lendy's `{data}` envelope; the
 * paginators' rows, figures and `meta.counts` are read; the override refusal
 * keeps its `code`; and the CSV's file name comes from the server.
 * WHAT IT DOES NOT PROVE: that the backend behaves as written.
 */
import { test, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { httpStatusOf } from "@/lib/api-error";
import { isOverrideRequired } from "@/app/(app)/settings/menu-visibility/_lib/menu-visibility-view";
import type { VendorUsageSettings } from "@/types/vendor-usage";

const SETTINGS: VendorUsageSettings = {
  enabled: false,
  amounts_shared: false,
  allowed_ips: [],
  token: null,
  public_key_fingerprint: "0123456789abcdef",
  feed_url: "https://api.example.test/api/vendor-usage/v1",
  override_open: false,
  first_event_at: null,
};

const REF = "a".repeat(64);
const OVERRIDE = { code: "override_required", message: "Enter the administrator password to change the Vendora Billing Link." };

interface Seen {
  method: string;
  path: string;
  query: Record<string, string>;
  body: unknown;
}

let server: Server;
let seen: Seen[] = [];
/** Whether answers come in `{data: …}` (true) or bare, as contract B writes them. */
let enveloped = false;
let overrideOpen = true;
let service: typeof import("./vendor-usage.service");

function send(res: import("node:http").ServerResponse, status: number, body: unknown) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json");
  res.end(JSON.stringify(body));
}

const answer = (body: unknown) => (enveloped ? { data: body } : body);

before(async () => {
  server = createServer((req, res) => {
    let raw = "";
    req.on("data", (chunk) => (raw += chunk));
    req.on("end", () => {
      const url = new URL(req.url ?? "/", "http://127.0.0.1");
      const path = url.pathname.replace(/^\/api/, "");
      const method = req.method ?? "";
      seen.push({ method, path, query: Object.fromEntries(url.searchParams), body: raw ? JSON.parse(raw) : null });

      const write = method !== "GET";
      if (write && !overrideOpen) return send(res, 403, OVERRIDE);

      if (path === "/settings/vendor-usage" && method === "GET") return send(res, 200, answer(SETTINGS));
      if (path === "/settings/vendor-usage" && method === "PATCH") {
        return send(res, 200, answer({ ...SETTINGS, ...(JSON.parse(raw) as object) }));
      }
      if (path === "/settings/vendor-usage/token" && method === "POST") {
        return send(res, 200, answer({ token: "vu_secret", settings: { ...SETTINGS, token: { active: true, prefix: "vu_secr", issued_at: null, issued_by: null, last_used_at: null } } }));
      }
      if (path === "/settings/vendor-usage/token" && method === "DELETE") return send(res, 200, answer(SETTINGS));
      if (path === "/settings/vendor-usage/pulls") {
        return send(res, 200, {
          data: [{ id: 7, at: "2026-12-10T14:03:11+08:00", endpoint: "events", count: 142, window_from: "2026-12-01", window_to: "2026-12-31", description: "Vendora usage read" }],
          links: {},
          meta: { current_page: 2, last_page: 3, per_page: 25, total: 51 },
        });
      }
      if (path === "/settings/vendor-usage/billed-events") {
        // The flat Laravel paginator, to prove both shapes read.
        return send(res, 200, {
          data: [{ id: 1, occurred_at: "2026-12-10T14:03:11+08:00", kind: "new_release", entry: "charge", loan_id: 4, loan_display_number: "LN-000004", ref: REF, principal: "25000.00" }],
          current_page: 1,
          last_page: 1,
          per_page: 50,
          total: 1,
          counts: { new_release: { charge: 1, reversal: 0 } },
        });
      }
      if (path === "/settings/vendor-usage/export") {
        if (url.searchParams.get("month") === "2026-13") {
          return send(res, 422, { message: "The month must be YYYY-MM.", errors: { month: ["The month must be YYYY-MM."] } });
        }
        res.statusCode = 200;
        res.setHeader("Content-Type", "text/csv");
        res.setHeader("Content-Disposition", 'attachment; filename="vendora-usage-mcc.lendyph.com-2026-12.csv"');
        return res.end("ref,kind,entry,occurred_at,principal\n#signature,ed25519,mcc.lendyph.com,2026-12,0123,AAAA\n");
      }
      return send(res, 404, { message: "not stubbed" });
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address() as AddressInfo;
  process.env.NEXT_PUBLIC_API_URL = `http://127.0.0.1:${port}/api`;
  service = await import("./vendor-usage.service");
});

after(() => {
  server?.close();
});

beforeEach(() => {
  seen = [];
  enveloped = false;
  overrideOpen = true;
});

test("settings are read from GET /settings/vendor-usage, bare or in the {data} envelope", async () => {
  assert.deepEqual(await service.vendorUsageService.settings(), SETTINGS);
  enveloped = true;
  assert.deepEqual(await service.vendorUsageService.settings(), SETTINGS);
  assert.deepEqual(seen.map((s) => `${s.method} ${s.path}`), ["GET /settings/vendor-usage", "GET /settings/vendor-usage"]);
});

test("a change PATCHes only the fields that change", async () => {
  await service.vendorUsageService.update({ enabled: true });
  await service.vendorUsageService.update({ allowed_ips: ["203.0.113.4", "2001:db8::/32"] });
  assert.deepEqual(
    seen.map((s) => [s.method, s.path, s.body]),
    [
      ["PATCH", "/settings/vendor-usage", { enabled: true }],
      ["PATCH", "/settings/vendor-usage", { allowed_ips: ["203.0.113.4", "2001:db8::/32"] }],
    ],
  );
});

test("issuing POSTs with no body and returns the token with the settings; revoking DELETEs", async () => {
  enveloped = true;
  const issued = await service.vendorUsageService.issueToken();
  assert.equal(issued.token, "vu_secret");
  assert.equal(issued.settings.token?.prefix, "vu_secr");
  const after = await service.vendorUsageService.revokeToken();
  assert.equal(after.token, null);
  assert.deepEqual(seen.map((s) => [s.method, s.path, s.body]), [
    ["POST", "/settings/vendor-usage/token", null],
    ["DELETE", "/settings/vendor-usage/token", null],
  ]);
});

test("a write without the override keeps the server's override_required code", async () => {
  overrideOpen = false;
  await assert.rejects(service.vendorUsageService.update({ amounts_shared: true }), (err: unknown) => isOverrideRequired(err));
  await assert.rejects(service.vendorUsageService.issueToken(), (err: unknown) => isOverrideRequired(err));
});

test("the pull log sends page and per_page and reads the paginator's meta", async () => {
  const page = await service.vendorUsageService.pulls({ page: 2, per_page: 25 });
  assert.deepEqual(seen[0].query, { page: "2", per_page: "25" });
  assert.deepEqual([page.page, page.lastPage, page.perPage, page.total, page.rows.length], [2, 3, 25, 51, 1]);
  assert.equal(page.rows[0].endpoint, "events");
});

test("billed events send the month and read the rows and meta.counts, from either paginator shape", async () => {
  const page = await service.vendorUsageService.billedEvents({ month: "2026-12", page: 1, per_page: 50 });
  assert.deepEqual(seen[0].query, { month: "2026-12", page: "1", per_page: "50" });
  assert.deepEqual(page.counts, { new_release: { charge: 1, reversal: 0 } });
  assert.equal(page.rows[0].principal, "25000.00");
  assert.equal(page.total, 1);
});

// Reading a refused download's Blob back into words is readBlobError's own
// test (src/lib/amla/case-api.test.ts); Node's adapter answers a Buffer.
test("the export asks for the month and keeps the server's file name; a refusal stays a refusal", async () => {
  const file = await service.vendorUsageService.exportCsv("2026-12");
  assert.deepEqual(seen[0].query, { month: "2026-12" });
  assert.equal(file.filename, "vendora-usage-mcc.lendyph.com-2026-12.csv");
  await assert.rejects(service.vendorUsageService.exportCsv("2026-13"), (err: unknown) => httpStatusOf(err) === 422);
});

test("an answer of the wrong shape is refused, never read as settings", () => {
  const isSettings = (v: unknown): v is VendorUsageSettings => typeof (v as { enabled?: unknown })?.enabled === "boolean";
  assert.throws(() => service.unwrapAnswer({ data: { nope: true } }, isSettings));
  assert.throws(() => service.unwrapAnswer({ enabled: "yes" }, isSettings));
  assert.throws(() => service.readPage({ data: "x" }));
});
