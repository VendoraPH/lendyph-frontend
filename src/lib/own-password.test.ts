/**
 * The person's own password when a payment is voided, pinned at the wire.
 *
 * WHAT THIS PROVES: the password travels in the request's body with the reason,
 * never in the address; a refused password and too many wrong ones come back in
 * the server's own words for the field; every other failure is thrown on to the
 * screen; the three void screens all send it. WHAT IT DOES NOT PROVE: whether
 * the password is right; that is the backend's.
 */
import { test, before, after, beforeEach, describe } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createServer, type Server } from "node:http";
import { AddressInfo } from "node:net";
import { join } from "node:path";
import { ownPasswordRefusal, passwordAnswer } from "./own-password";

interface Seen {
  method: string;
  url: string;
  body: unknown;
}

const WRONG = { message: "The password is incorrect.", errors: { password: ["The password is incorrect."] } };
const WAIT = { message: "Too many wrong passwords. Wait 42 seconds, then try again.", retry_after: 42 };

let server: Server;
const seen: Seen[] = [];
let reply: { status: number; body: unknown } = { status: 200, body: { data: {} } };
let repaymentService: typeof import("@/services/repayment.service").repaymentService;

before(async () => {
  server = createServer((req, res) => {
    let raw = "";
    req.on("data", (chunk) => (raw += chunk));
    req.on("end", () => {
      seen.push({ method: req.method ?? "", url: req.url ?? "", body: raw === "" ? null : JSON.parse(raw) });
      res.statusCode = reply.status;
      res.setHeader("Content-Type", "application/json");
      res.end(JSON.stringify(reply.body));
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address() as AddressInfo;
  process.env.NEXT_PUBLIC_API_URL = `http://127.0.0.1:${port}/api`;
  ({ repaymentService } = await import("@/services/repayment.service"));
});

after(() => {
  server?.close();
});

beforeEach(() => {
  seen.length = 0;
  reply = { status: 200, body: { data: {} } };
});

const send = () => repaymentService.void(12, { void_reason: "Wrong amount", password: "demo-pass-1" });

describe("voiding a payment", () => {
  test("sends the password in the body beside the reason, never in the address", async () => {
    assert.equal(await passwordAnswer(send()), null);
    assert.deepEqual(seen, [
      {
        method: "PATCH",
        url: "/api/repayments/12/void",
        body: { void_reason: "Wrong amount", password: "demo-pass-1" },
      },
    ]);
  });

  test("a wrong password comes back in the server's words", async () => {
    reply = { status: 422, body: WRONG };
    assert.equal(await passwordAnswer(send()), "The password is incorrect.");
  });

  test("too many wrong passwords come back with the wait, and nothing is sent again", async () => {
    reply = { status: 429, body: WAIT };
    assert.equal(await passwordAnswer(send()), "Too many wrong passwords. Wait 42 seconds, then try again.");
    assert.equal(seen.length, 1);
  });

  for (const [what, status, body] of [
    ["a payment that can't be voided", 422, { message: "This payment is already voided." }],
    ["a missing reason", 422, { message: "Give a reason.", errors: { void_reason: ["Give a reason."] } }],
    ["no permission", 403, { message: "This action is unauthorized." }],
    ["a server failure", 500, { message: "Server Error" }],
  ] as const) {
    test(`${what} is thrown on, not shown as a password refusal`, async () => {
      reply = { status, body };
      await assert.rejects(passwordAnswer(send()), (err) => ownPasswordRefusal(err) === null);
    });
  }
});

test("a refusal that isn't in plain words still says the password was refused", () => {
  const err = { isAxiosError: true, response: { status: 422, data: { errors: { password: ["validation.current_password"] } } } };
  assert.equal(ownPasswordRefusal(err), "The password is incorrect.");
});

describe("the three void screens", () => {
  const source = (file: string) => readFileSync(join(process.cwd(), "src", file), "utf8");
  const history = source("app/(app)/payments/history/page.tsx");
  const receipt = source("app/(app)/payments/[id]/page.tsx");
  const loan = source("app/(app)/loans/[id]/page.tsx");

  test("each sends the password with the reason", () => {
    assert.match(history, /repaymentService\.void\(id, \{ void_reason: reason, password \}\)/);
    assert.match(receipt, /repaymentService\.void\(receipt\.id, \{ void_reason: voidReason\.trim\(\), password \}\)/);
    assert.match(loan, /repaymentService\.void\(repaymentId, \{ void_reason: reason, password \}\)/);
  });

  test("each shows the one shared field, and none keeps a field of its own", () => {
    assert.match(history, /<OwnPasswordField \{\.\.\.ownPassword\.field\} \/>/);
    assert.match(receipt, /<OwnPasswordField \{\.\.\.ownPassword\.field\} \/>/);
    assert.match(loan, /\{\.\.\.voidPaymentDialog\([\s\S]{0,200}?\n\s*askPassword\n/);
    for (const page of [history, receipt, loan]) assert.doesNotMatch(page, /type="password"|Admin Password/);
  });

  test("closing the window forgets the password", () => {
    assert.match(history, /if \(!v\) \{\s*setReason\(""\);\s*ownPassword\.clear\(\);/);
    assert.match(receipt, /setShowVoidConfirm\(false\);\s*setVoidReason\(""\);\s*ownPassword\.clear\(\);\s*\}\}/);
  });

  // The field can be typed in while the void is on its way.
  test("a finished void leaves no typed password for the next one", () => {
    const dialog = source("components/common/reason-dialog.tsx");
    assert.match(history, /if \(!close\) return;\s*setReason\(""\);\s*ownPassword\.clear\(\);\s*onOpenChange\(false\);/);
    assert.match(receipt, /if \(!voided\) return;[\s\S]{0,120}?ownPassword\.clear\(\);\s*fetchReceipt\(\);/);
    assert.match(dialog, /if \(done\) \{\s*succeeded\.current = true;\s*ownPassword\.clear\(\);\s*onOpenChange\(false\);/);
  });

  test("the payment history window no longer speaks of an admin", () => {
    assert.doesNotMatch(history, /admin authorization/i);
  });
});
