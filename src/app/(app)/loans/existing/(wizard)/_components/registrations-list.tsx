"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { History, Plus, Search } from "lucide-react";
import { toast } from "sonner";
import { ConfirmDeleteDialog } from "@/components/common/confirm-delete-dialog";
import { Illustration } from "@/components/common/illustration";
import { FillSection, ScrollBox } from "@/components/common/page-fill";
import { TablePagination } from "@/components/common/table-pagination";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { usePermission } from "@/hooks";
import { useMenuVisibility } from "@/hooks/use-menu-visibility";
import { SEARCH_DEBOUNCE_MS } from "@/hooks/use-search-page";
import { getErrorMessage } from "@/lib/api-error";
import { formatDate } from "@/lib/format";
import { notifySuccess } from "@/lib/notify";
import { existingLoanRegistrationService } from "@/services/existing-loan-registration.service";
import type { RegistrationRow } from "@/types/existing-loan-registration";
import { ADD_EXISTING_LOAN_HREF, ADD_EXISTING_LOAN_TITLE, addExistingLoanShown } from "../../_lib/access";
import { useRegistrationList } from "../_hooks/use-registration-list";
import { isStaleDraft } from "../_lib/refusals";
import {
  EXISTING_LOANS_HREF,
  REGISTRATION_PAGE_SIZE,
  REGISTRATION_PAGE_SIZES,
  REGISTRATION_TABS,
  readTab,
  registrationHref,
  rowActions,
  rowLoanNumber,
  rowOutstanding,
  rowStatusLabel,
  type RegistrationTab,
} from "../_lib/list-query";
import { day, peso } from "./figures";

/**
 * Loans → Existing Loans: drafts and registered loans in the caller's
 * branches, searched and paged on the server (25 rows). A draft continues in
 * the wizard or is discarded; a registered loan opens its page. Figures are the
 * server's: Total Outstanding is the registered loan's now.
 */
export function RegistrationsList() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { can } = usePermission();
  const { isHidden } = useMenuVisibility();
  const canCreate = can("existing_loans:create");
  const [tab, setTab] = useState<RegistrationTab>(() => readTab(searchParams.get("tab")));
  const [typed, setTyped] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(REGISTRATION_PAGE_SIZE);
  const [starting, setStarting] = useState(false);
  const [discarding, setDiscarding] = useState<{ row: RegistrationRow; busy: boolean } | null>(null);
  const list = useRegistrationList(tab, search, page, perPage);

  useEffect(() => {
    const timer = setTimeout(() => {
      setSearch(typed);
      setPage(1);
    }, SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [typed]);

  function changeTab(next: RegistrationTab) {
    setTab(next);
    setPage(1);
    router.replace(next === "all" ? EXISTING_LOANS_HREF : `${EXISTING_LOANS_HREF}?tab=${next}`, { scroll: false });
  }

  function start() {
    if (starting) return;
    setStarting(true);
    existingLoanRegistrationService
      .start()
      .then((res) => router.push(registrationHref(res.data.id)))
      .catch((err: unknown) => {
        toast.error(getErrorMessage(err, "We couldn't start a draft. Please try again."));
        setStarting(false);
      });
  }

  function discard() {
    if (!discarding || discarding.busy) return;
    setDiscarding({ ...discarding, busy: true });
    existingLoanRegistrationService
      .discard(discarding.row.id)
      .then((res) => {
        notifySuccess(res.message);
        setDiscarding(null);
        list.reload();
      })
      .catch((err: unknown) => {
        toast.error(getErrorMessage(err, "We couldn't discard the draft."));
        setDiscarding(null);
        // Registered or discarded meanwhile (409): the row shows where it stands now.
        if (isStaleDraft(err)) list.reload();
      });
  }

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold tracking-tight">Existing Loans</h1>
          <p className="text-sm text-muted-foreground">
            Loans that started before Lendy, registered with their history. A registered loan is Ongoing at once, with no
            approval chain and no money released.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {addExistingLoanShown(can, isHidden) ? (
            <Button variant="outline" nativeButton={false} render={<Link href={ADD_EXISTING_LOAN_HREF} />}>
              <History aria-hidden="true" />
              {ADD_EXISTING_LOAN_TITLE}
            </Button>
          ) : null}
          {canCreate ? (
            <Button className="bg-brand-orange text-brand-orange-foreground hover:bg-brand-orange-dark" onClick={start} disabled={starting}>
              {starting ? <Spinner className="size-4" /> : <Plus aria-hidden="true" />}
              Register an existing loan
            </Button>
          ) : null}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Tabs value={tab} onValueChange={(v) => changeTab(readTab(String(v)))}>
          <TabsList>
            {REGISTRATION_TABS.map((t) => (
              <TabsTrigger key={t.value} value={t.value}>
                {t.label}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
          <Input
            type="search"
            aria-label="Search by Loan No."
            placeholder="Search by Loan No."
            className="pl-8"
            maxLength={100}
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
          />
        </div>
      </div>

      <Card className="fit:flex-1 fit:min-h-0 flex flex-col">
        <CardContent className="flex flex-col gap-3 fit:flex-1 fit:min-h-0">
          <FillSection className="gap-3">
            <RegistrationsTable
              rows={list.rows}
              loading={list.loading}
              error={list.error}
              onRetry={list.reload}
              canCreate={canCreate}
              searching={search.trim() !== ""}
              onDiscard={(row) => setDiscarding({ row, busy: false })}
            />
            <TablePagination
              page={page}
              perPage={perPage}
              total={list.total}
              perPageOptions={REGISTRATION_PAGE_SIZES}
              onPageChange={setPage}
              onPerPageChange={(n) => {
                setPerPage(n);
                setPage(1);
              }}
            />
          </FillSection>
        </CardContent>
      </Card>

      <ConfirmDeleteDialog
        open={discarding !== null}
        title="Discard this draft?"
        description={
          discarding
            ? `The draft${discarding.row.loan_number ? ` for Loan No. ${discarding.row.loan_number}` : ""} is discarded. No loan was registered from it.`
            : null
        }
        busy={discarding?.busy ?? false}
        confirmLabel="Discard draft"
        onCancel={() => setDiscarding(null)}
        onConfirm={discard}
      />
    </>
  );
}

function RegistrationsTable({
  rows,
  loading,
  error,
  onRetry,
  canCreate,
  searching,
  onDiscard,
}: {
  rows: readonly RegistrationRow[];
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  canCreate: boolean;
  searching: boolean;
  onDiscard: (row: RegistrationRow) => void;
}) {
  if (error) {
    return (
      <div role="alert" className="flex flex-col items-center gap-3 py-12 text-center text-sm">
        <p className="text-destructive">{error}</p>
        <Button variant="outline" onClick={onRetry}>
          Try again
        </Button>
      </div>
    );
  }
  if (rows.length === 0) {
    return loading ? (
      <div role="status" className="flex items-center justify-center gap-2 py-12 text-sm text-muted-foreground">
        <Spinner className="size-4" />
        Loading…
      </div>
    ) : (
      <div className="flex flex-col items-center gap-3 py-10 text-center">
        <Illustration name={searching ? "noResults" : "emptyLoans"} className="h-32 w-auto" />
        <p className="text-sm text-muted-foreground">
          {searching ? "No existing loan matches this Loan No." : "No existing loans here yet."}
        </p>
      </div>
    );
  }
  return (
    <ScrollBox aria-busy={loading || undefined}>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Loan No.</TableHead>
            <TableHead>Member</TableHead>
            <TableHead>Original Release Date</TableHead>
            <TableHead className="text-right">Original Loan Amount</TableHead>
            <TableHead className="text-right">Total Outstanding</TableHead>
            <TableHead>Status</TableHead>
            <TableHead>Registered on</TableHead>
            <TableHead className="text-right">Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row) => {
            const actions = rowActions(row, canCreate);
            return (
              <TableRow key={row.id}>
                <TableCell className="font-medium">{rowLoanNumber(row)}</TableCell>
                <TableCell>
                  {row.member ? (
                    <div className="min-w-0">
                      <p className="truncate">{row.member.name}</p>
                      {row.member.borrower_code ? <p className="text-xs text-muted-foreground">{row.member.borrower_code}</p> : null}
                    </div>
                  ) : (
                    "—"
                  )}
                </TableCell>
                <TableCell>{day(row.original_release_date)}</TableCell>
                <TableCell className="text-right tabular-nums">{peso(row.original_loan_amount)}</TableCell>
                <TableCell className="text-right tabular-nums">{peso(rowOutstanding(row))}</TableCell>
                <TableCell>
                  <Badge variant={row.status === "draft" ? "outline" : "secondary"}>{rowStatusLabel(row)}</Badge>
                </TableCell>
                <TableCell>{row.registered_at ? formatDate(row.registered_at) : "—"}</TableCell>
                <TableCell className="text-right">
                  <div className="flex justify-end gap-2">
                    {actions.openLoan && row.loan ? (
                      <Button variant="outline" nativeButton={false} render={<Link href={`/loans/${row.loan.id}`} />}>
                        Open loan
                      </Button>
                    ) : null}
                    {actions.continueDraft ? (
                      <Button variant="outline" nativeButton={false} render={<Link href={registrationHref(row.id)} />}>
                        Continue draft
                      </Button>
                    ) : null}
                    {actions.discard ? (
                      <Button variant="ghost" className="text-destructive" onClick={() => onDiscard(row)}>
                        Discard
                      </Button>
                    ) : null}
                  </div>
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </ScrollBox>
  );
}
