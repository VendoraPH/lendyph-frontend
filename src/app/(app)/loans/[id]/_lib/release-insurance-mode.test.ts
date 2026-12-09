/**
 * One insurance premium per release (ClickUp 14zfbg0fydy).
 *
 * A release could charge two premiums: a Settings "Insurance Premium" fee
 * already in the deductions, plus the Release dialog's own percentage. The
 * server now says when the deductions hold the premium
 * (`insurance_in_deductions`), and that one is the release's only premium.
 *
 * WHAT THIS PROVES: the section's mode from the release preview (one read-only
 * line, the typed form, or nothing known yet); the line's words for a Settings
 * fee and for a premium typed on the application, with the server's amount;
 * that nothing typed is asked about or sent while the deductions hold the
 * premium; the fee list's note; and that the release's 422 on the percentage
 * reaches the field in the server's words.
 * WHAT IT DOES NOT PROVE: the figures, which are the server's, or the dialog's
 * markup (no DOM in this suite; the lead's browser check covers it).
 */
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import type { InsurancePremiumValue } from "../_components/insurance-premium.types";
import {
  deductionsInsuranceNote,
  insuranceInDeductionsLine,
  insurancePercentageRefusal,
  releaseInsuranceMode,
  releaseInsuranceQueryFor,
  releaseRequest,
  type ReleasePreviewRead,
} from "./release-figures";
import type { LoanReleasePreview } from "@/types/loan";

const FEE_PREMIUM = { name: "Insurance Premium", amount: "750.00", fee_id: 9 };
const TYPED_PREMIUM = { name: "Insurance Premium", amount: "750.00", fee_id: null };

const loaded = (insurance_in_deductions: LoanReleasePreview["insurance_in_deductions"]): ReleasePreviewRead => ({
  status: "loaded",
  preview: { insurance_in_deductions },
});

const TYPED: InsurancePremiumValue = { percentage: "2", paymentType: "full", partialAmount: "" };

describe("releaseInsuranceMode", () => {
  test("a premium in the deductions makes the section one read-only line", () => {
    assert.deepEqual(releaseInsuranceMode(loaded(FEE_PREMIUM)), {
      kind: "in_deductions",
      line: "₱750.00 · Insurance Premium, from Fees settings, collected in full at release",
    });
  });

  test("no premium in the deductions keeps the typed form, as before", () => {
    assert.deepEqual(releaseInsuranceMode(loaded(null)), { kind: "typed" });
    assert.deepEqual(releaseInsuranceMode(loaded(undefined)), { kind: "typed" });
  });

  test("before the preview is in, or when it was refused, neither is assumed", () => {
    assert.deepEqual(releaseInsuranceMode({ status: "loading" }), { kind: "reading" });
    assert.deepEqual(releaseInsuranceMode({ status: "failed" }), { kind: "unavailable" });
  });
});

describe("insuranceInDeductionsLine", () => {
  test("a premium typed on the application says so", () => {
    assert.equal(
      insuranceInDeductionsLine(TYPED_PREMIUM),
      "₱750.00 · Insurance Premium, from the application, collected in full at release",
    );
  });

  test("the server's name and amount are shown as sent, through the ₱ formatter", () => {
    assert.equal(
      insuranceInDeductionsLine({ name: "Group Life Cover", amount: "1500.5", fee_id: 3 }),
      "₱1,500.50 · Group Life Cover, from Fees settings, collected in full at release",
    );
  });
});

describe("releaseInsuranceQueryFor", () => {
  test("with the premium in the deductions, nothing typed is asked about or sent", () => {
    const mode = releaseInsuranceMode(loaded(FEE_PREMIUM));
    const query = releaseInsuranceQueryFor(mode, TYPED);
    assert.equal(query, null);
    const answer = {
      deductions: [],
      total_deductions: "750.00",
      net_proceeds: "14250.00",
      fee_fingerprint: "abc",
      insurance: null,
      total_deductions_after_insurance: "750.00",
      net_proceeds_after_insurance: "14250.00",
      exceeds_net_proceeds: false,
    } satisfies LoanReleasePreview;
    const sent = releaseRequest(query, answer, "cash", "");
    assert.equal("insurance_premium_percentage" in sent, false);
    assert.equal("insurance_payment_type" in sent, false);
    assert.equal("insurance_premium_amount" in sent, false);
  });

  test("with no premium in the deductions, the typed insurance goes as before", () => {
    assert.deepEqual(releaseInsuranceQueryFor({ kind: "typed" }, TYPED), {
      insurance_premium_percentage: 2,
      insurance_payment_type: "full",
    });
  });

  test("while the preview is being read or was refused, nothing is asked", () => {
    assert.equal(releaseInsuranceQueryFor({ kind: "reading" }, TYPED), null);
    assert.equal(releaseInsuranceQueryFor({ kind: "unavailable" }, TYPED), null);
  });
});

describe("deductionsInsuranceNote", () => {
  test("never says insurance is below when the premium is in the list", () => {
    assert.equal(
      deductionsInsuranceNote(loaded(FEE_PREMIUM)),
      "The insurance premium is one of these fees, collected in full at release.",
    );
  });

  test("keeps the old note when insurance is typed below", () => {
    assert.equal(deductionsInsuranceNote(loaded(null)), "Insurance is shown separately below.");
  });

  test("says nothing about insurance until the preview is in", () => {
    assert.equal(deductionsInsuranceNote({ status: "loading" }), null);
    assert.equal(deductionsInsuranceNote({ status: "failed" }), null);
  });
});

describe("insurancePercentageRefusal", () => {
  const refusal = (status: number, errors: Record<string, unknown>) => ({
    response: { status, data: { message: "The given data was invalid.", errors } },
  });

  test("the server's sentence on insurance_premium_percentage goes on the field", () => {
    const sentence = "This loan's deductions already include an insurance premium.";
    assert.equal(
      insurancePercentageRefusal(refusal(422, { insurance_premium_percentage: [sentence] })),
      sentence,
    );
  });

  test("any other refusal or answer isn't the field's", () => {
    assert.equal(insurancePercentageRefusal(refusal(422, { reference_number: ["Required."] })), null);
    assert.equal(insurancePercentageRefusal(refusal(409, { insurance_premium_percentage: ["x"] })), null);
    assert.equal(insurancePercentageRefusal(new Error("Network Error")), null);
  });
});
