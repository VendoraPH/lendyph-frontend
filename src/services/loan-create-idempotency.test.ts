/**
 * New Loan's create carries an idempotency key (ClickUp 14zfbg0fydb).
 *
 * A second click, or a retry after a lost answer, could create a second,
 * identical loan. The submit-phase lock (#735) stops the clicks; the key stops
 * the retry: the server answers a replayed key with the first loan's 201 and
 * `Idempotent-Replayed: true`.
 *
 * WHAT THIS PROVES: `loanService.create` sends the attempt's key in the
 * `Idempotency-Key` header, and none without one; a replayed 201 reads as
 * success with the first loan; and the key's life across one submit attempt,
 * through `createSubmitGuard` as the New Loan page uses it: a network error or
 * a 5xx keeps it for the retry, while any answer from the server (2xx or 4xx)
 * ends it.
 * WHAT IT DOES NOT PROVE: the server's dedupe, which the backend's tests
 * cover, or the page's markup (no DOM in this suite).
 */
import { test, before, after, beforeEach, describe } from "node:test";
import assert from "node:assert/strict";
import { createServer, type Server } from "node:http";
import { AddressInfo } from "node:net";
import { createSubmitGuard } from "@/hooks/use-submit-guard";
import { isUuidV4 } from "@/lib/idempotency-key";

type Reply = [status: number, body: unknown, headers?: Record<string, string>] | "drop";

let server: Server;
let replies: Reply[] = [];
const keys: (string | null)[] = [];
let loanService: typeof import("./loan.service").loanService;

before(async () => {
  server = createServer((req, res) => {
    req.resume();
    req.on("end", () => {
      const header = req.headers["idempotency-key"];
      keys.push(typeof header === "string" ? header : null);
      const reply = replies.shift() ?? [404, { message: "not stubbed" }];
      if (reply === "drop") {
        req.socket.destroy();
        return;
      }
      const [status, body, headers] = reply;
      res.statusCode = status;
      res.setHeader("Content-Type", "application/json");
      for (const [name, value] of Object.entries(headers ?? {})) res.setHeader(name, value);
      res.end(JSON.stringify(body));
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address() as AddressInfo;
  process.env.NEXT_PUBLIC_API_URL = `http://127.0.0.1:${port}/api`;
  ({ loanService } = await import("./loan.service"));
});

after(() => {
  server?.close();
});

beforeEach(() => {
  replies = [];
  keys.length = 0;
});

const PAYLOAD = {
  borrower_id: 1,
  co_maker_ids: [],
  loan_product_id: 2,
  principal_amount: 15000,
  term: 6,
  frequency: "monthly",
  interest_rate: 3,
  start_date: "2026-12-09",
  account_officer_id: null,
} as unknown as Parameters<typeof loanService.create>[0];

const CREATED: Reply = [201, { success: true, data: { id: 41, application_number: "LA-000041" } }];

/** A guard minting predictable keys, so each attempt's key can be told apart. */
function guard() {
  let n = 0;
  return createSubmitGuard(undefined, () => `00000000-0000-4000-8000-00000000000${++n}`);
}

const createWith = (attempts: ReturnType<typeof guard>) =>
  attempts.run((key) => loanService.create(PAYLOAD, key)) as Promise<{ id: number }>;

describe("loanService.create", () => {
  test("sends the attempt's key in the Idempotency-Key header", async () => {
    replies = [CREATED];
    const key = "3f1c2a8e-4b7d-4e2a-9c1f-5d6e7f8a9b0c";
    const loan = await loanService.create(PAYLOAD, key);
    assert.equal(loan.id, 41);
    assert.deepEqual(keys, [key]);
    assert.ok(isUuidV4(key));
  });

  test("sends no header without a key (an edit, or no CSPRNG)", async () => {
    replies = [CREATED];
    await loanService.create(PAYLOAD);
    assert.deepEqual(keys, [null]);
  });

  test("a replayed answer is the first loan, read as success", async () => {
    replies = [[201, { success: true, data: { id: 41 } }, { "Idempotent-Replayed": "true" }]];
    const loan = await loanService.create(PAYLOAD, "3f1c2a8e-4b7d-4e2a-9c1f-5d6e7f8a9b0c");
    assert.equal(loan.id, 41);
  });
});

describe("one key per submit attempt", () => {
  test("a retry after a dropped connection sends the same key", async () => {
    const attempts = guard();
    replies = ["drop", CREATED];
    await assert.rejects(createWith(attempts));
    const loan = await createWith(attempts);
    assert.equal(loan.id, 41);
    assert.equal(keys.length, 2);
    assert.equal(keys[0], keys[1]);
  });

  test("a retry after a 5xx sends the same key", async () => {
    const attempts = guard();
    replies = [[503, { message: "Service unavailable" }], CREATED];
    await assert.rejects(createWith(attempts));
    await createWith(attempts);
    assert.equal(keys[0], keys[1]);
  });

  test("a 4xx ends the key: the corrected form is a new attempt", async () => {
    const attempts = guard();
    replies = [[422, { message: "Invalid.", errors: { term: ["Too long."] } }], CREATED];
    await assert.rejects(createWith(attempts));
    await createWith(attempts);
    assert.notEqual(keys[0], keys[1]);
  });

  test("a 2xx ends the key: the next loan is a new attempt", async () => {
    const attempts = guard();
    replies = [CREATED, CREATED];
    await createWith(attempts);
    await createWith(attempts);
    assert.notEqual(keys[0], keys[1]);
  });

  test("a second submit while one runs sends nothing", async () => {
    const attempts = guard();
    replies = [CREATED];
    const first = createWith(attempts);
    assert.equal(attempts.run((key) => loanService.create(PAYLOAD, key)), null);
    await first;
    assert.equal(keys.length, 1);
  });
});
