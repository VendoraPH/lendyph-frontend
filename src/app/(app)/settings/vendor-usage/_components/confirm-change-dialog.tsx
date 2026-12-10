"use client";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

/** A change waiting for its confirmation. */
export interface PendingChange {
  title: string;
  body: string;
  action: string;
  destructive?: boolean;
  confirm: () => void;
}

interface ConfirmChangeDialogProps {
  change: PendingChange | null;
  onCancel: () => void;
}

/**
 * Asks before a change to the link. Confirming closes it and sends the change,
 * so the administrator password dialog can follow when the server asks for it.
 */
export function ConfirmChangeDialog({ change, onCancel }: ConfirmChangeDialogProps) {
  return (
    <AlertDialog open={change !== null} onOpenChange={(next) => !next && onCancel()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{change?.title}</AlertDialogTitle>
          <AlertDialogDescription>{change?.body}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction
            variant={change?.destructive ? "destructive" : "default"}
            onClick={() => {
              const confirm = change?.confirm;
              onCancel();
              confirm?.();
            }}
          >
            {change?.action}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
