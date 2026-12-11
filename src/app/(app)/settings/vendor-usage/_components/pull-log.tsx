"use client";

import { useEffect, useState } from "react";
import { FillSection, ScrollBox } from "@/components/common/page-fill";
import { TablePagination } from "@/components/common/table-pagination";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { getErrorMessage } from "@/lib/api-error";
import { formatDateTime } from "@/lib/format";
import { vendorUsageService } from "@/services/vendor-usage.service";
import type { VendorUsagePage, VendorUsagePull } from "@/types/vendor-usage";
import { endpointLabel, windowText } from "../_lib/vendor-usage-view";

const PAGE_SIZES = [25, 50, 100] as const;

interface Outcome {
  key: string;
  data: VendorUsagePage<VendorUsagePull> | null;
  error: string | null;
}

/** Every read of the feed, newest first, from the site's audit trail. Times read in Philippine time. */
export function PullLog() {
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState<number>(PAGE_SIZES[0]);
  const [attempt, setAttempt] = useState(0);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const key = `${page}:${perPage}:${attempt}`;

  useEffect(() => {
    const controller = new AbortController();
    vendorUsageService.pulls({ page, per_page: perPage }, controller.signal).then(
      (data) => !controller.signal.aborted && setOutcome({ key, data, error: null }),
      (err: unknown) =>
        !controller.signal.aborted &&
        setOutcome({ key, data: null, error: getErrorMessage(err, "We couldn't load the pull log.") }),
    );
    return () => controller.abort();
  }, [key, page, perPage]);

  const current = outcome?.key === key ? outcome : null;
  const shown = current?.data ?? outcome?.data ?? null;

  if (current?.error) {
    return (
      <div role="alert" className="flex flex-col items-start gap-3 text-sm">
        <p className="text-destructive">{current.error}</p>
        <Button variant="outline" onClick={() => setAttempt((n) => n + 1)}>
          Try again
        </Button>
      </div>
    );
  }
  if (!shown) {
    return (
      <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
        <Spinner className="size-4" />
        Loading…
      </p>
    );
  }

  return (
    <FillSection className="gap-4">
      <ScrollBox aria-busy={current === null || undefined}>
        {shown.rows.length === 0 ? (
          <p className="py-10 text-center text-sm text-muted-foreground">Vendora&rsquo;s billing hasn&rsquo;t read the feed yet.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Date and time</TableHead>
                <TableHead>What was read</TableHead>
                <TableHead className="text-right">Events</TableHead>
                <TableHead>Window</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {shown.rows.map((pull) => (
                <TableRow key={pull.id}>
                  <TableCell className="whitespace-nowrap">{formatDateTime(pull.at)}</TableCell>
                  <TableCell title={pull.description}>{endpointLabel(pull.endpoint)}</TableCell>
                  <TableCell className="text-right tabular-nums">{pull.count ?? "—"}</TableCell>
                  <TableCell className="whitespace-nowrap">{windowText(pull.window_from, pull.window_to)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </ScrollBox>
      <TablePagination
        page={page}
        perPage={perPage}
        total={shown.total}
        perPageOptions={PAGE_SIZES}
        onPageChange={setPage}
        onPerPageChange={(next) => {
          setPerPage(next);
          setPage(1);
        }}
      />
    </FillSection>
  );
}
