import { test } from "node:test";
import assert from "node:assert/strict";
import { loanDocumentService, reportService } from "@/services";
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { PrintableRefusedError, documentsAvailableLabel, findPrintable } from "./catalog";

/**
 * The document carries the loan it was built from, which the print log needs.
 * A failed read opens a blank form instead, and a blank form is not that loan's
 * document, so it carries no loan and logs nothing.
 */

const org = { name: null, logoUrl: null };

test("a document built from its record carries the loan's id", async () => {
  const original = loanDocumentService.disclosure;
  loanDocumentService.disclosure = (async () => ({})) as unknown as typeof original;
  try {
    const doc = await findPrintable("disclosure_statement")!.build({ subjectId: 42, org });
    assert.equal(doc.subjectId, 42);
  } finally {
    loanDocumentService.disclosure = original;
  }
});

test("the blank form a failed read falls back to carries no loan", async () => {
  const original = loanDocumentService.promissoryNote;
  loanDocumentService.promissoryNote = (async () => {
    throw new Error("422");
  }) as unknown as typeof original;
  try {
    const doc = await findPrintable("promissory_note")!.build({ subjectId: 42, org });
    assert.equal(doc.subjectId, undefined);
  } finally {
    loanDocumentService.promissoryNote = original;
  }
});

test("the disclosure and the promissory note keep the terms their payload stated", async () => {
  const hex = "b".repeat(64);
  const disclosure = loanDocumentService.disclosure;
  const note = loanDocumentService.promissoryNote;
  loanDocumentService.disclosure = (async () => ({ terms_fingerprint: hex, terms_version: 1 })) as unknown as typeof disclosure;
  // An older API states none: the print then sends none and the server works them out.
  loanDocumentService.promissoryNote = (async () => ({})) as unknown as typeof note;
  try {
    const printed = await findPrintable("disclosure_statement")!.build({ subjectId: 42, org });
    assert.deepEqual(printed.printedTerms, { terms_fingerprint: hex, terms_version: 1 });
    assert.equal((await findPrintable("promissory_note")!.build({ subjectId: 42, org })).printedTerms, undefined);
  } finally {
    loanDocumentService.disclosure = disclosure;
    loanDocumentService.promissoryNote = note;
  }
});

test("the blank form a failed read falls back to carries no terms", async () => {
  const original = loanDocumentService.disclosure;
  loanDocumentService.disclosure = (async () => {
    throw new Error("network");
  }) as unknown as typeof original;
  try {
    const doc = await findPrintable("disclosure_statement")!.build({ subjectId: 42, org });
    assert.equal(doc.printedTerms, undefined);
  } finally {
    loanDocumentService.disclosure = original;
  }
});

function httpError(status: number, data: unknown) {
  return { isAxiosError: true, response: { status, data } };
}

test("a loan the server refuses (422) opens nothing and carries the server's message", async () => {
  const original = loanDocumentService.disclosure;
  const message = "The disclosure statement can be printed once the loan is approved.";
  loanDocumentService.disclosure = (async () => {
    throw httpError(422, { message, errors: { loan: [message] } });
  }) as unknown as typeof original;
  try {
    await assert.rejects(
      findPrintable("disclosure_statement")!.build({ subjectId: 42, org }),
      (err: unknown) => err instanceof PrintableRefusedError && err.message === message,
    );
  } finally {
    loanDocumentService.disclosure = original;
  }
});

test("a server error that isn't a refusal still falls back to the blank form", async () => {
  const original = loanDocumentService.promissoryNote;
  loanDocumentService.promissoryNote = (async () => {
    throw httpError(500, { message: "Server Error" });
  }) as unknown as typeof original;
  try {
    const doc = await findPrintable("promissory_note")!.build({ subjectId: 42, org });
    assert.equal(doc.subjectId, undefined);
  } finally {
    loanDocumentService.promissoryNote = original;
  }
});

test("every place that opens a document shows a refusal's own message", () => {
  for (const file of [
    "src/hooks/use-printables.ts",
    "src/app/(app)/printables/[printableId]/page.tsx",
    "src/lib/savings/print-document.ts",
  ]) {
    const source = readFileSync(resolve(process.cwd(), file), "utf8");
    assert.match(source, /err instanceof PrintableRefusedError\s*\?\s*err\.message/, file);
  }
});

test("the Documents page counts every card it shows, the Data Import Template included", () => {
  assert.equal(documentsAvailableLabel(15), "16 documents available");
  assert.equal(documentsAvailableLabel(0), "1 document available");
  const page = readFileSync(join(process.cwd(), "src/app/(app)/printables/page.tsx"), "utf8");
  assert.match(page, /\{documentsAvailableLabel\(catalog\.length\)\}/);
  assert.doesNotMatch(page, /\{catalog\.length\} documents available/);
});

test("a voided loan's demand letter is refused in words, never built", async () => {
  const original = reportService.statementOfAccount;
  reportService.statementOfAccount = (async () => ({
    loan: { id: 42, status: "void" },
    total_demanded: 1300,
    schedule: [{ period_number: 1, is_overdue: true }],
  })) as unknown as typeof original;
  try {
    await assert.rejects(
      findPrintable("demand_letter")!.build({ subjectId: 42, org }),
      (err: unknown) =>
        err instanceof PrintableRefusedError &&
        err.message === "This loan was voided, so nothing is owed and no demand letter can be made.",
    );
  } finally {
    reportService.statementOfAccount = original;
  }
});

test("a demand letter for a loan still owed is built from its statement", async () => {
  const original = reportService.statementOfAccount;
  reportService.statementOfAccount = (async () => ({ loan: { id: 42, status: "ongoing" } })) as unknown as typeof original;
  try {
    const doc = await findPrintable("demand_letter")!.build({ subjectId: 42, org });
    assert.equal(doc.subjectId, 42);
  } finally {
    reportService.statementOfAccount = original;
  }
});
