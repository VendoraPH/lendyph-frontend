import { TriangleAlert } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";

/** A 409 on a draft write: the draft was registered or discarded meanwhile. Reload shows where it stands. */
export function StaleDraftAlert({ message, onReload }: { message: string; onReload: () => void }) {
  return (
    <Alert variant="destructive">
      <TriangleAlert aria-hidden="true" />
      <AlertDescription className="flex flex-wrap items-center justify-between gap-2">
        <span role="alert">{message}</span>
        <Button type="button" variant="outline" onClick={onReload}>
          Reload draft
        </Button>
      </AlertDescription>
    </Alert>
  );
}
