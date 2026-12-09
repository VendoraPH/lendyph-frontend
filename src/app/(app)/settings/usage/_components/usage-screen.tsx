"use client";

import { useEffect, useState } from "react";
import { Download } from "lucide-react";
import { FillSection, PageFill, ScrollBox } from "@/components/common/page-fill";
import { TablePagination } from "@/components/common/table-pagination";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Spinner } from "@/components/ui/spinner";
import { useSubmitGuard } from "@/hooks/use-submit-guard";
import { getErrorMessage } from "@/lib/api-error";
import { todayISO } from "@/lib/format";
import { notifyError, notifySuccess } from "@/lib/notify";
import { saveBlob } from "@/lib/save-blob";
import { usageService } from "@/services/usage.service";
import type { UsageEventsResponse } from "@/types/usage";
import { USAGE_PAGE_SIZE, USAGE_PAGE_SIZES, exportFileName, isMonth, monthOf } from "../_lib/usage-view";
import { UsageEventsTable, UsageTotals } from "./usage-tables";

interface Outcome {
  key: string;
  data: UsageEventsResponse | null;
  error: string | null;
}

/**
 * Settings → Usage: the deployment's billable events for one billing month
 * (Manila), with the month's totals per event type and the CSV the CRM takes.
 * Every amount and count is the server's.
 */
export function UsageScreen() {
  const [month, setMonth] = useState(() => monthOf(todayISO()));
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState<number>(USAGE_PAGE_SIZE);
  const [attempt, setAttempt] = useState(0);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const exporting = useSubmitGuard();
  const key = isMonth(month) ? `${month}:${page}:${perPage}:${attempt}` : null;

  useEffect(() => {
    if (key === null) return;
    const controller = new AbortController();
    usageService.events({ month, page, per_page: perPage }, controller.signal).then(
      (data) => !controller.signal.aborted && setOutcome({ key, data, error: null }),
      (err: unknown) =>
        !controller.signal.aborted &&
        setOutcome({ key, data: null, error: getErrorMessage(err, "We couldn't load the usage for this month.") }),
    );
    return () => controller.abort();
  }, [key, month, page, perPage]);

  const current = outcome !== null && outcome.key === key ? outcome : null;
  const loading = key !== null && current === null;
  const data = current?.data ?? null;

  function download() {
    exporting
      .run(() => usageService.exportCsv(month))
      ?.then((file) => {
        saveBlob(file.blob, exportFileName(month, file.filename));
        notifySuccess("Usage exported", "The file's last line is its SHA-256 checksum.");
      })
      .catch((err: unknown) => notifyError(err, "The usage couldn't be exported."));
  }

  return (
    <PageFill>
      <div className="flex shrink-0 flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Usage</h1>
          <p className="text-sm text-muted-foreground">
            This site&rsquo;s billable events by billing month, Manila time, and the file Vendora&rsquo;s billing takes.
            Amounts are list amounts; your plan decides what is charged.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Label htmlFor="usage-month">Billing month</Label>
          <Input
            id="usage-month"
            type="month"
            className="w-40"
            value={month}
            onChange={(e) => {
              setMonth(e.target.value);
              setPage(1);
            }}
          />
          <Button type="button" variant="outline" onClick={download} disabled={!isMonth(month) || exporting.submitting}>
            {exporting.submitting ? <Spinner className="size-4" /> : <Download aria-hidden="true" />}
            Export CSV
          </Button>
        </div>
      </div>
      {!isMonth(month) ? (
        <p className="text-sm text-muted-foreground">Choose a billing month.</p>
      ) : current?.error ? (
        <div role="alert" className="flex flex-col items-start gap-3 text-sm">
          <p className="text-destructive">{current.error}</p>
          <Button variant="outline" onClick={() => setAttempt((n) => n + 1)}>
            Try again
          </Button>
        </div>
      ) : data === null ? (
        <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
          <Spinner className="size-4" />
          Loading…
        </p>
      ) : (
        <FillSection className="gap-4">
          <UsageTotals meta={data.meta} />
          <ScrollBox aria-busy={loading || undefined}>
            <UsageEventsTable events={data.data} monthLabel={data.meta.month_label} />
          </ScrollBox>
          <TablePagination
            page={page}
            perPage={perPage}
            total={data.meta.total}
            perPageOptions={USAGE_PAGE_SIZES}
            onPageChange={setPage}
            onPerPageChange={(next) => {
              setPerPage(next);
              setPage(1);
            }}
          />
        </FillSection>
      )}
    </PageFill>
  );
}
