"use client";

import { TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { TokenReveal } from "../_lib/vendor-usage-view";
import { CopyButton } from "./copy-button";

interface TokenRevealDialogProps {
  reveal: TokenReveal;
  /** Forgets the token: once closed it can't be shown again. */
  onClose: () => void;
  /** What the token is, in lower case: "usage token" (the Billing Link) or "settings token". */
  noun?: string;
}

/**
 * The newly issued token (usage or settings), shown once. Closing the dialog forgets it
 * (the page keeps only its prefix, from the server), so it is copied now into
 * the CRM's connection or not at all.
 */
export function TokenRevealDialog({ reveal, onClose, noun = "usage token" }: TokenRevealDialogProps) {
  const Noun = noun.charAt(0).toUpperCase() + noun.slice(1);
  return (
    <Dialog open={reveal !== null} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{Noun} issued</DialogTitle>
          <DialogDescription>
            Paste it into this site&rsquo;s connection in Vendora&rsquo;s CRM. Any earlier token has already stopped
            working.
          </DialogDescription>
        </DialogHeader>
        {reveal && (
          <div className="space-y-3">
            <p
              role="alert"
              className="flex items-start gap-2 rounded-md border border-amber-500/40 bg-amber-500/10 p-3 text-sm"
            >
              <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              This token is shown once. Copy it now: it can&rsquo;t be shown again. If it&rsquo;s lost, issue a new one.
            </p>
            <div className="flex items-center gap-2">
              <code
                className="min-w-0 flex-1 break-all rounded-md border bg-muted/40 px-3 py-2 font-mono text-sm"
                aria-label={Noun}
              >
                {reveal.token}
              </code>
              <CopyButton text={reveal.token} label={`Copy the ${noun}`} copied={`${Noun} copied`} withText />
            </div>
          </div>
        )}
        <DialogFooter>
          <Button onClick={onClose}>Done</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
