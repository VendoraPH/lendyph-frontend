import { getErrorMessage, validationErrors } from "@/lib/api-error";
import type { ExistingLoanPreview, ExistingLoanRequest } from "@/types/existing-loan";
import { firstMessages } from "./existing-loan-form";

/** What the preview panel shows, and what decides whether Save is open. */
export type ExistingLoanPreviewView =
  /** Nothing to ask yet: a required field is blank, or the review step hasn't opened. */
  | { status: "idle" }
  /** The inputs changed and the request waits for typing to pause. */
  | { status: "debouncing" }
  /** The request for these inputs is out. */
  | { status: "loading" }
  | { status: "ready"; preview: ExistingLoanPreview }
  /**
   * `messages`: the server's words. `fieldErrors`: a 422's message per field
   * (null for any other failure), shown on the fields as a refused save is.
   */
  | { status: "error"; messages: string[]; fieldErrors: Record<string, string> | null };

/** One request, by the inputs and attempt it was for. */
export interface PreviewAsk {
  key: string;
  attempt: number;
}

/** One answered request. */
export interface ExistingLoanPreviewOutcome extends PreviewAsk {
  view: Extract<ExistingLoanPreviewView, { status: "ready" | "error" }>;
}

/** The request's identity by content, so an equal body neither re-asks nor drops its answer. Null: nothing to ask. */
export function previewKey(request: ExistingLoanRequest | null): string | null {
  return request === null ? null : JSON.stringify(request);
}

function same(a: PreviewAsk | null, key: string, attempt: number): boolean {
  return a !== null && a.key === key && a.attempt === attempt;
}

/**
 * The view for the current inputs (`key`). The answer counts only when it is
 * for these inputs and attempt, and no later request has gone out since:
 * otherwise the form is waiting (`debouncing` before the request goes out,
 * `loading` after).
 */
export function previewView(
  key: string | null,
  attempt: number,
  asked: PreviewAsk | null,
  outcome: ExistingLoanPreviewOutcome | null,
): ExistingLoanPreviewView {
  if (key === null) return { status: "idle" };
  if (!same(asked, key, attempt)) return { status: "debouncing" };
  if (!same(outcome, key, attempt) || outcome === null) return { status: "loading" };
  return outcome.view;
}

/** A failed preview in words: each field's message from a 422, else the server's or a fixed message. */
export function failedPreview(err: unknown): Extract<ExistingLoanPreviewView, { status: "error" }> {
  const errors = validationErrors(err);
  const fieldErrors = errors ? firstMessages(errors) : null;
  const messages = fieldErrors ? Object.values(fieldErrors) : [];
  return {
    status: "error",
    messages: messages.length > 0 ? messages : [getErrorMessage(err, "We couldn't build the preview. Please try again.")],
    fieldErrors: fieldErrors && Object.keys(fieldErrors).length > 0 ? fieldErrors : null,
  };
}

/** Whether Save and "Save and add another" are open, and why not in words. */
export interface SaveGate {
  enabled: boolean;
  reason: string | null;
}

/**
 * Both save buttons open only on a preview that is ready for exactly the
 * inputs on screen, so staff never save figures (or the server's fill-ins)
 * they haven't seen.
 */
export function saveGate(view: ExistingLoanPreviewView): SaveGate {
  switch (view.status) {
    case "ready":
      return { enabled: true, reason: null };
    case "debouncing":
    case "loading":
      return { enabled: false, reason: "Waiting for the preview…" };
    case "error":
      return {
        enabled: false,
        reason: view.fieldErrors ? "Fix the highlighted fields first." : "The preview couldn't be built. Retry it first.",
      };
    case "idle":
      return { enabled: false, reason: "Fill in the required fields first." };
  }
}

/**
 * The message each field shows: a refused save's, else the preview's 422 for
 * the inputs on screen. A save message cleared by typing ("") gives way.
 */
export function shownFieldErrors(
  saveErrors: Readonly<Record<string, string>>,
  view: ExistingLoanPreviewView,
): Record<string, string> {
  const out: Record<string, string> = view.status === "error" && view.fieldErrors ? { ...view.fieldErrors } : {};
  for (const [field, message] of Object.entries(saveErrors)) {
    if (message) out[field] = message;
  }
  return out;
}
