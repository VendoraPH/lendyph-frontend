import { api } from "@/lib/api-client";
import { API_ENDPOINTS } from "@/config/api-endpoints";
import { idempotencyHeaders } from "@/lib/idempotency-key";
import type { PaginatedResponse } from "@/types";
import type {
  RegistrationAdjustment,
  RegistrationAdjustmentRequest,
  RegistrationConfirmed,
  RegistrationDraft,
  RegistrationPreview,
  RegistrationRow,
  RegistrationServerStep,
  RegistrationStatus,
  RegistrationStepSaved,
} from "@/types/existing-loan-registration";

const ENDPOINTS = API_ENDPOINTS.EXISTING_LOAN_REGISTRATIONS;

export interface RegistrationListParams {
  status?: RegistrationStatus;
  search?: string;
  page?: number;
  per_page?: number;
}

/**
 * The Existing Loans Registration wizard (backend PR #446). Every answer's
 * figures are the server's; refusals come back in words, keyed by field.
 */
export const existingLoanRegistrationService = {
  /** `GET /` with its paginator envelope: drafts and registered loans in the caller's branches, newest first. */
  list: (params: RegistrationListParams, signal?: AbortSignal) =>
    api.getRaw<PaginatedResponse<RegistrationRow>>(ENDPOINTS.LIST, { params, signal }),

  /** `POST /`: an empty draft (`existing_loans:create`). */
  start: () => api.rawPost<{ message: string; data: RegistrationDraft }>(ENDPOINTS.START),

  /** `GET /{id}`: the draft as saved. */
  show: (id: number | string) => api.get<RegistrationDraft>(ENDPOINTS.DETAIL(id)),

  /** `DELETE /{id}`: discards a draft; a registered one is a 422 in words. */
  discard: (id: number | string) => api.rawDelete<{ message: string }>(ENDPOINTS.DETAIL(id)),

  /** `PUT /{id}/steps/{step}`: saves and checks one step. Any save clears the confirmed balances. */
  saveStep: (id: number | string, step: RegistrationServerStep, body: unknown) =>
    api.rawPut<RegistrationStepSaved>(ENDPOINTS.STEP(id, step), body),

  /** `POST /{id}/preview`: the replay through the real engine, always rolled back. */
  preview: (id: number | string, signal?: AbortSignal) =>
    api.post<RegistrationPreview>(ENDPOINTS.PREVIEW(id), undefined, { signal }),

  /** `POST /{id}/adjustments` (`existing_loans:reconcile`): replaces the component's earlier one. */
  addAdjustment: (id: number | string, body: RegistrationAdjustmentRequest) =>
    api.rawPost<{ message: string; data: RegistrationAdjustment }>(ENDPOINTS.ADJUSTMENTS(id), body),

  /** `DELETE /{id}/adjustments/{adjustment}`. */
  removeAdjustment: (id: number | string, adjustmentId: number) =>
    api.rawDelete<{ message: string }>(ENDPOINTS.ADJUSTMENT(id, adjustmentId)),

  /**
   * `POST /{id}/confirm` with this attempt's `Idempotency-Key`: the same key
   * answers the first save again. 409 when the balances changed or the draft
   * was registered under another key; 422 when not reconciled.
   */
  confirm: (id: number | string, body: { in_opening_balances?: boolean; confirm_duplicate?: true }, key: string | null) =>
    api.rawPost<RegistrationConfirmed>(ENDPOINTS.CONFIRM(id), body, idempotencyHeaders(key)),
};
