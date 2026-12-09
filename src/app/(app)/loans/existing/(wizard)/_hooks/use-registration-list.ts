import { useEffect, useState } from "react";
import { getErrorMessage } from "@/lib/api-error";
import { existingLoanRegistrationService, type RegistrationListParams } from "@/services/existing-loan-registration.service";
import type { PaginatedResponse } from "@/types";
import type { RegistrationRow } from "@/types/existing-loan-registration";
import { listParams, type RegistrationTab } from "../_lib/list-query";

interface Outcome {
  key: string;
  page: PaginatedResponse<RegistrationRow> | null;
  error: string | null;
}

/**
 * One page of `GET /existing-loans/registrations` for the tab, search and page
 * shown, searched on the server. The last page stays up while the next loads.
 */
export function useRegistrationList(tab: RegistrationTab, search: string, page: number, perPage: number) {
  const [reloads, setReloads] = useState(0);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const key = JSON.stringify({ params: listParams(tab, search, page, perPage), reloads });

  useEffect(() => {
    const controller = new AbortController();
    existingLoanRegistrationService
      .list((JSON.parse(key) as { params: RegistrationListParams }).params, controller.signal)
      .then((res) => !controller.signal.aborted && setOutcome({ key, page: res, error: null }))
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        setOutcome({ key, page: null, error: getErrorMessage(err, "We couldn't load the existing loans. Please try again.") });
      });
    return () => controller.abort();
  }, [key]);

  const current = outcome?.key === key ? outcome : null;
  return {
    rows: (current?.page ?? outcome?.page)?.data ?? [],
    total: (current?.page ?? outcome?.page)?.meta.total ?? 0,
    loading: current === null,
    error: current?.error ?? null,
    reload: () => setReloads((n) => n + 1),
  };
}
