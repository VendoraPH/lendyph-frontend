import { TriangleAlert } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";

/**
 * A 409 on a draft write, in the server's words: the draft was registered or
 * discarded meanwhile, or its fees or balances changed. The button reads the
 * draft again (`actionLabel` names what for).
 */
export function StaleDraftAlert({
  message,
  actionLabel = "Reload draft",
  onReload,
}: {
  message: string;
  actionLabel?: string;
  onReload: () => void;
}) {
  return (
    <Alert variant="destructive">
      <TriangleAlert aria-hidden="true" />
      <AlertDescription className="flex flex-wrap items-center justify-between gap-2">
        <span role="alert">{message}</span>
        <Button type="button" variant="outline" onClick={onReload}>
          {actionLabel}
        </Button>
      </AlertDescription>
    </Alert>
  );
}
