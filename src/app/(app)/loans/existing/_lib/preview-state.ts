import { getErrorMessage, validationErrors } from "@/lib/api-error";
import type { ExistingLoanPreview, ExistingLoanRequest } from "@/types/existing-loan";

/** What the preview panel shows. */
export type ExistingLoanPreviewView =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "ready"; preview: ExistingLoanPreview }
  /** `messages`: the server's 422 messages in words, else one message for the failure. */
  | { status: "error"; messages: string[] };

/** One answered request, tied to the inputs and attempt it answered. */
export interface ExistingLoanPreviewOutcome {
  key: string;
  attempt: number;
  view: Extract<ExistingLoanPreviewView, { status: "ready" | "error" }>;
}

/** The request's identity by content, so an equal body neither re-asks nor drops its answer. Null: nothing to ask. */
export function previewKey(request: ExistingLoanRequest | null): string | null {
  return request === null ? null : JSON.stringify(request);
}

/** The view for the current inputs: idle with nothing to ask, loading until their own answer arrives. */
export function previewView(
  key: string | null,
  attempt: number,
  outcome: ExistingLoanPreviewOutcome | null,
): ExistingLoanPreviewView {
  if (key === null) return { status: "idle" };
  if (outcome === null || outcome.key !== key || outcome.attempt !== attempt) return { status: "loading" };
  return outcome.view;
}

/** A failed preview in words: each field's message from a 422, else the server's or a fixed message. */
export function failedPreview(err: unknown): Extract<ExistingLoanPreviewView, { status: "error" }> {
  const errors = validationErrors(err);
  const messages = errors ? Object.values(errors).flat() : [];
  return {
    status: "error",
    messages: messages.length > 0 ? messages : [getErrorMessage(err, "We couldn't build the preview. Please try again.")],
  };
}
