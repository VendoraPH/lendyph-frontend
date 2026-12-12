import { api } from "@/lib/api-client";
import { API_ENDPOINTS } from "@/config/api-endpoints";
import { idempotencyHeaders } from "@/lib/idempotency-key";
import type { ExistingLoanCreated, ExistingLoanPreview, ExistingLoanRequest } from "@/types/existing-loan";

export const existingLoanService = {
  /**
   * `POST /existing-loans/preview`: validates the entry and rebuilds its
   * schedule with the Data Import's engine, filling in a blank maturity date
   * and total interest from the terms. Writes nothing. `signal` lets a
   * superseded preview be cancelled.
   */
  preview: (data: ExistingLoanRequest, signal?: AbortSignal) =>
    api.post<ExistingLoanPreview>(API_ENDPOINTS.EXISTING_LOANS.PREVIEW, data, { signal }),

  /**
   * `POST /existing-loans`: saves the loan as Ongoing, with no approval chain,
   * no release and nothing posted to the books. A duplicate Loan No. is a 422
   * on `external_loan_no`; a save that races another is a 409. `idempotencyKey`
   * is the save attempt's key: the same key answers the first save again.
   */
  create: (data: ExistingLoanRequest, idempotencyKey: string | null = null) =>
    api.post<ExistingLoanCreated>(API_ENDPOINTS.EXISTING_LOANS.CREATE, data, idempotencyHeaders(idempotencyKey)),

  /**
   * `GET /existing-loans/next-number`: the Loan No. the next registration would
   * get. Read-only; it reserves nothing, so the saved loan may get a later one.
   * The answer is returned as the server sent it; `readNextNumber` reads it.
   */
  nextNumber: (signal?: AbortSignal) =>
    api.rawGet<unknown>(API_ENDPOINTS.EXISTING_LOANS.NEXT_NUMBER, { signal }),
};
