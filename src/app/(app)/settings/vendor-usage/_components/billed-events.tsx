"use client";

import { useEffect, useState } from "react";
import { Download } from "lucide-react";
import { FillSection, ScrollBox } from "@/components/common/page-fill";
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
import { vendorUsageService } from "@/services/vendor-usage.service";
import type { VendorUsageBilledEventsPage } from "@/types/vendor-usage";
import { downloadLabel, exportFileName, isMonth, monthEnded, monthOf, monthWords } from "../_lib/vendor-usage-view";
import { BilledEventCounts, BilledEventsTable } from "./billed-events-table";

const PAGE_SIZES = [50, 100] as const;

interface Outcome {
  key: string;
  data: VendorUsageBilledEventsPage | null;
  error: string | null;
}

/**
 * Billed events for one month (Manila): the counts by kind and entry, the
 * events with this site's loan numbers, and the month's signed CSV.
 */
export function BilledEvents() {
  const [month, setMonth] = useState(() => monthOf(todayISO()));
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState<number>(PAGE_SIZES[0]);
  const [attempt, setAttempt] = useState(0);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const exporting = useSubmitGuard();
  const key = isMonth(month) ? `${month}:${page}:${perPage}:${attempt}` : null;

  useEffect(() => {
    if (key === null) return;
    const controller = new AbortController();
    vendorUsageService.billedEvents({ month, page, per_page: perPage }, controller.signal).then(
      (data) => !controller.signal.aborted && setOutcome({ key, data, error: null }),
      (err: unknown) =>
        !controller.signal.aborted &&
        setOutcome({ key, data: null, error: getErrorMessage(err, "We couldn't load the billed events for this month.") }),
    );
    return () => controller.abort();
  }, [key, month, page, perPage]);

  const current = outcome !== null && outcome.key === key ? outcome : null;
  const data = current?.data ?? null;
  const monthLabel = monthWords(month);
  const downloadable = monthEnded(month, todayISO());

  function download() {
    const asked = month;
    exporting
      .run(() => vendorUsageService.exportCsv(asked))
      ?.then((file) => {
        saveBlob(file.blob, exportFileName(asked, file.filename));
        notifySuccess("Usage downloaded", "The file's last line is its signature, which Vendora's CRM checks.");
      })
      .catch((err: unknown) => notifyError(err, "The usage file couldn't be downloaded."));
  }

  return (
    <FillSection className="gap-4">
      <div className="flex shrink-0 flex-wrap items-center gap-2">
        <Label htmlFor="vu-month">Month</Label>
        <Input
          id="vu-month"
          type="month"
          className="w-44"
          value={month}
          onChange={(e) => {
            setMonth(e.target.value);
            setPage(1);
          }}
        />
        <Button type="button" variant="outline" onClick={download} disabled={!downloadable || exporting.submitting}>
          {exporting.submitting ? <Spinner className="size-4" /> : <Download className="h-4 w-4" aria-hidden="true" />}
          {isMonth(month) ? downloadLabel(month) : "Download usage"}
        </Button>
        {isMonth(month) && !downloadable && (
          <span className="text-sm text-muted-foreground">{monthLabel} can be downloaded once the month has ended.</span>
        )}
      </div>
      {!isMonth(month) ? (
        <p className="text-sm text-muted-foreground">Choose a month.</p>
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
        <>
          <BilledEventCounts counts={data.counts} monthLabel={monthLabel} />
          <ScrollBox>
            <BilledEventsTable events={data.rows} monthLabel={monthLabel} />
          </ScrollBox>
          <TablePagination
            page={page}
            perPage={perPage}
            total={data.total}
            perPageOptions={PAGE_SIZES}
            onPageChange={setPage}
            onPerPageChange={(next) => {
              setPerPage(next);
              setPage(1);
            }}
          />
        </>
      )}
    </FillSection>
  );
}
