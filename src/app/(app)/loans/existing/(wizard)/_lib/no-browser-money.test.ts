/**
 * The Existing Loans wizard shows the server's figures only (plan §5: "every
 * figure comes from POST …/preview"; product decision: the browser never
 * calculates balances, schedules or allocations). Amounts stay the typed text
 * until they go up. This reads every file of the list and the wizard and fails
 * on anything that would work a figure out: number conversion or rounding,
 * summing, or arithmetic on a money value.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

const ROOT = join(process.cwd(), "src/app/(app)/loans/existing/(wizard)");

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return files(path);
    return /\.tsx?$/.test(name) && !name.endsWith(".test.ts") ? [path] : [];
  });
}

/**
 * The code a figure could be worked out in: no comments, no text inside
 * quotes (a template's `${…}` parts stay), and a hyphen glued between two
 * words (`data-total`, `balances-as-of`) read as part of a name. Prettier
 * spaces every binary minus, so a real subtraction is never glued.
 */
function code(text: string): string {
  return text
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:"'`])\/\/.*$/gm, "$1")
    .replace(/"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'/g, '""')
    .replace(/`(?:[^`\\]|\\.)*`/g, (tpl) => `${(tpl.match(/\$\{[^}]*\}/g) ?? []).join(" ")}${"\n".repeat(tpl.split("\n").length - 1)}`)
    .replace(/(\w)-(?=\w)/g, "$1_");
}

const sources = files(ROOT).map((path) => ({ path: relative(ROOT, path), text: code(readFileSync(path, "utf8")) }));

const MONEY =
  "amount|principal|interest|penalt|total|balance|outstanding|computed|recorded|difference|fee|insurance|premium|paid|due|deduction|proceeds|overpayment|applied";

/** What would work a figure out, each with why. */
const BANNED: readonly [string, RegExp][] = [
  ["number conversion", /\b(?:parseFloat|parseInt|Number|BigInt)\s*[.(]/],
  ["rounding", /\b(?:toFixed|toPrecision)\s*\(|\bMath\.\w+/],
  ["summing a list", /\.reduce(?:Right)?\s*\(/],
  ["formatting money outside @/lib/format", /Intl\.NumberFormat/],
  ["arithmetic on a money value", new RegExp(`\\b\\w*(?:${MONEY})\\w*\\s*[-+*/%](?![-+>/*])`, "i")],
  ["arithmetic onto a money value", new RegExp(`[-+*/%]=?\\s*\\w*\\??\\.?\\w*(?:${MONEY})\\w*\\b(?!\\s*[:(])`, "i")],
];

test("the guard has the screens to read", () => {
  const names = sources.map((s) => s.path);
  for (const name of [
    "page.tsx",
    join("[id]", "page.tsx"),
    join("_components", "registration-wizard.tsx"),
    join("_components", "schedule-step.tsx"),
    join("_components", "payments-step.tsx"),
    join("_components", "reconciliation-step.tsx"),
    join("_components", "review-step.tsx"),
    join("_lib", "draft-form.ts"),
  ]) {
    assert.ok(names.includes(name), name);
  }
});

for (const [what, pattern] of BANNED) {
  test(`no wizard file does ${what}`, () => {
    const hits = sources.flatMap((s) =>
      s.text
        .split("\n")
        .map((line, i) => ({ line, at: `${s.path}:${i + 1}` }))
        .filter(({ line }) => pattern.test(line))
        .map(({ line, at }) => `${at}  ${line.trim()}`),
    );
    assert.deepEqual(hits, []);
  });
}

test("the guard catches what it is for", () => {
  const caught = (line: string) => BANNED.some(([, pattern]) => pattern.test(line));
  assert.equal(caught("const total = rows.reduce((a, r) => a + r, 0);"), true);
  assert.equal(caught("const net = principal_amount - deductions;"), true);
  assert.equal(caught("x = 2 * row.interest_due"), true);
  assert.equal(caught("Number(preview.figures.total_outstanding)"), true);
  assert.equal(caught("Math.round(value)"), true);
  assert.equal(caught("formatCurrency(preview.figures.total_outstanding)"), false);
  assert.equal(caught('label="Total Outstanding"'), false);
  assert.equal(caught(code('<TableRow data-total>')), false);
  assert.equal(caught(code('import { FeesStep } from "./fees-step";')), false);
  assert.equal(caught(code('hint="none before the balances-as-of date"')), false);
  assert.equal(caught(code("const owed = `${row.amount_due - row.amount_paid}`;")), true);
  assert.equal(caught(code("const net = principal - fees;")), true);
});
