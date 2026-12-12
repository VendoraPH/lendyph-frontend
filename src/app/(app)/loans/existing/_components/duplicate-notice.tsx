import { AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { DuplicateNotice as Notice } from "../_lib/duplicate";

/**
 * A likely duplicate, above Save: the server's sentence, and "Save anyway"
 * once a save was refused for it. Saving anyway is the user's call; the
 * server notes it in the loan's audit row.
 */
export function DuplicateNotice({
  notice,
  onSaveAnyway,
  busy = false,
}: {
  notice: Notice;
  /** Present once a save was refused for this reason. */
  onSaveAnyway?: () => void;
  busy?: boolean;
}) {
  return (
    <div
      role="alert"
      className="flex w-full items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm dark:border-amber-500/40 dark:bg-amber-500/10"
    >
      <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-600" aria-hidden="true" />
      <div className="min-w-0 flex-1 space-y-2">
        <p>{notice.message}</p>
        {onSaveAnyway ? (
          <Button type="button" variant="outline" size="sm" disabled={busy} onClick={onSaveAnyway}>
            {busy ? "Saving..." : "Save anyway"}
          </Button>
        ) : null}
      </div>
    </div>
  );
}
