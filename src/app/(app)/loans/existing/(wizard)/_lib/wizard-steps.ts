/**
 * The Existing Loans Registration wizard's steps (plan §5): the six the server
 * saves and checks on Continue (`PUT …/steps/{step}`), then Review. Which step
 * opens, which can be reached, and which step a refusal belongs to. Pure, so
 * it runs under `tsx --test`.
 */
import { firstStepWithError, type FormStepDef, type StepErrors } from "@/lib/form-stepper";
import type { RegistrationServerStep } from "@/types/existing-loan-registration";

export type WizardStepId = RegistrationServerStep | "review";

export interface WizardStepDef extends FormStepDef {
  id: WizardStepId;
}

/** The server's order (`ExistingLoanRegistration::STEPS`). */
export const SERVER_STEPS: readonly RegistrationServerStep[] = [
  "member",
  "details",
  "fees",
  "schedule",
  "payments",
  "reconciliation",
];

/** The fields each step holds, as the server keys its refusals, so a 422 opens the right step. */
export const WIZARD_STEPS: readonly WizardStepDef[] = [
  {
    id: "member",
    title: "Member",
    description: "Who the loan belongs to. The member's branch is the loan's branch.",
    fields: ["borrower_id"],
  },
  {
    id: "details",
    title: "Original Details",
    description: "The loan as it was released, from your record.",
    fields: [
      "external_loan_no",
      "loan_product_id",
      "principal_amount",
      "interest_rate",
      "term",
      "frequency",
      "date_released",
      "as_of_date",
      "purpose",
      "account_officer_id",
      "scb_amount",
      "first_payment_date",
      "co_maker_ids",
      "collateral_ids",
    ],
  },
  {
    id: "fees",
    title: "Fees",
    description: "The fees and deductions charged at release, and how each was settled.",
    fields: ["items"],
  },
  {
    id: "schedule",
    title: "Schedule",
    description: "The schedule these terms make. Adjust due dates and amounts only where your record differs.",
    fields: ["rows"],
  },
  {
    id: "payments",
    title: "Past Payments",
    description: "Payments and penalties up to the balances-as-of date, as your record shows them.",
    fields: ["payments", "penalties"],
  },
  {
    id: "reconciliation",
    title: "Reconciliation",
    description: "What Lendy works out against what your record shows, per balance.",
    fields: ["recorded"],
  },
  {
    id: "review",
    title: "Review",
    description: "Check everything once more, then save the loan.",
    fields: ["in_opening_balances"],
  },
];

export function isServerStep(id: string): id is RegistrationServerStep {
  return (SERVER_STEPS as readonly string[]).includes(id);
}

/** The step a draft opens on: the first the server hasn't saved, else Review. */
export function resumeStepId(completed: readonly string[]): WizardStepId {
  return SERVER_STEPS.find((step) => !completed.includes(step)) ?? "review";
}

/** The steps the rail treats as passed: the server's saved steps. */
export function passedStepIds(completed: readonly string[]): string[] {
  return SERVER_STEPS.filter((step) => completed.includes(step));
}

/** The replay needs the Member and Original Details steps saved (`RegistrationPlanner::REQUIRED_STEPS`). */
export function previewReady(completed: readonly string[]): boolean {
  return completed.includes("member") && completed.includes("details");
}

/**
 * The stepper's check for one step. The open step always passes here: the
 * server checks it on Continue. Any other step passes only once the server has
 * saved it, so a later step can't be reached past one that isn't, and Confirm
 * & Save opens the first step still to do.
 */
export function stepGate(stepId: string, openStepId: string, completed: readonly string[]): StepErrors | true {
  if (stepId === openStepId || stepId === "review" || completed.includes(stepId)) return true;
  const step = WIZARD_STEPS.find((s) => s.id === stepId);
  const field = step?.fields?.[0];
  if (!step || !field) return true;
  return { [field]: `Continue through the ${step.title} step first.` };
}

/**
 * The step a refusal belongs to: the step holding its first field, else the
 * step a "Fill in the … step first." message names. Null when it names none.
 */
export function stepForRefusal(errors: StepErrors): WizardStepId | null {
  const index = firstStepWithError(errors, WIZARD_STEPS);
  if (index !== -1) return WIZARD_STEPS[index].id;
  const messages = Object.values(errors).flatMap((value) => (typeof value === "string" ? [value] : (value ?? [])));
  for (const message of messages) {
    const named = WIZARD_STEPS.find((s) => message.includes(`the ${s.title} step`));
    if (named) return named.id;
  }
  return null;
}

/** The messages of a refusal whose keys belong to no step (`step`, `status`): shown on their own. */
export function looseMessages(errors: StepErrors): string[] {
  const out: string[] = [];
  for (const [key, value] of Object.entries(errors)) {
    if (WIZARD_STEPS.some((s) => (s.fields ?? []).some((f) => key === f || key.startsWith(`${f}.`)))) continue;
    for (const message of typeof value === "string" ? [value] : (value ?? [])) {
      if (message.trim() !== "" && !out.includes(message)) out.push(message);
    }
  }
  return out;
}
