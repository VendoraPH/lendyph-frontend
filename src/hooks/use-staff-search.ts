import { useCallback, useEffect, useRef, useState } from "react";
import { staffService } from "@/services/staff.service";
import {
  STAFF_SEARCH_DEBOUNCE_MS,
  isStaffListForbidden,
  normaliseStaffQuery,
  staffEmptyMessage,
  staffListParams,
  staffSearchStatus,
  viewStaffSearch,
  type StaffPage,
  type StaffPickerPurpose,
} from "@/lib/staff-search";
import type { StaffMember } from "@/types";

export interface StaffSearch {
  /** The search box, as typed. */
  query: string;
  /** Debounced: the server is asked once typing pauses. */
  setQuery: (query: string) => void;
  /** Straight back to the first page, for when the popup closes. */
  reset: () => void;
  rows: StaffMember[];
  /** Typing has not settled, or its request is still out. */
  pending: boolean;
  /** A 403: this user may not list staff. Nothing more is requested. */
  forbidden: boolean;
  /** The line under the list; see `staffSearchStatus`. */
  status: string;
  emptyMessage: string | null;
}

/**
 * Search-as-you-type over `GET /staff` for the Account Officer pickers: the
 * first page on mount, then one page per settled query.
 *
 * - A response to a query the user has typed past is dropped (the effect's
 *   `cancelled` flag), so a slow answer never replaces a newer one.
 * - The first page is kept, so closing the popup, which clears the box, does
 *   not ask for it again.
 * - A failure waits for the next keystroke instead of retrying on its own, and
 *   a 403 stops the search for good.
 * - `purpose` picks the query (`for=savings` on the savings form); `allowed`
 *   false asks nothing and reads as forbidden, for a user the client already
 *   knows lacks the purpose's permission. `borrowerId` names the member for
 *   the Existing Loans purpose; the caller remounts the picker when it
 *   changes, so the kept first page is that member's.
 */
export function useStaffSearch(
  purpose: StaffPickerPurpose = "loans",
  allowed = true,
  borrowerId: number | null = null,
): StaffSearch {
  const [query, setQueryState] = useState("");
  const [asked, setAsked] = useState<string | null>("");
  const [failedQuery, setFailedQuery] = useState<string | null>(null);
  const [page, setPage] = useState<StaffPage | null>(null);
  const [firstPage, setFirstPage] = useState<StaffPage | null>(null);
  const [forbidden, setForbidden] = useState(false);
  const debounce = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => {
    const timer = debounce;
    return () => clearTimeout(timer.current);
  }, []);

  // Debounced here rather than in an effect on `query`, so only a keystroke
  // starts the timer. An effect would also fire once on mount, and re-ask a
  // first page that had just failed.
  const setQuery = useCallback((next: string) => {
    setQueryState(next);
    clearTimeout(debounce.current);
    debounce.current = setTimeout(
      () => setAsked(normaliseStaffQuery(next)),
      STAFF_SEARCH_DEBOUNCE_MS,
    );
  }, []);

  const reset = useCallback(() => {
    clearTimeout(debounce.current);
    setQueryState("");
    setAsked("");
  }, []);

  useEffect(() => {
    if (asked === null || forbidden || !allowed) return;
    if (asked === "" && firstPage) return;
    let cancelled = false;
    staffService
      .list(staffListParams(purpose, asked, borrowerId))
      .then((res) => {
        if (cancelled) return;
        const rows = res.data ?? [];
        const answered = { query: asked, rows, total: res.meta?.total ?? rows.length };
        setPage(answered);
        if (asked === "") setFirstPage(answered);
        setFailedQuery(null);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (isStaffListForbidden(err)) {
          setForbidden(true);
          return;
        }
        setFailedQuery(asked);
        setAsked(null);
      });
    return () => {
      cancelled = true;
    };
  }, [asked, firstPage, forbidden, allowed, purpose, borrowerId]);

  const locked = forbidden || !allowed;
  const { rows, view } = viewStaffSearch({ query, asked, failedQuery, page, firstPage, forbidden: locked });

  return {
    query,
    setQuery,
    reset,
    rows,
    pending: view.pending,
    forbidden: locked,
    status: staffSearchStatus(view),
    emptyMessage: staffEmptyMessage(view),
  };
}
