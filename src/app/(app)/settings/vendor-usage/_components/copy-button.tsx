"use client";

import { Copy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { notifySuccess, notifyWarning } from "@/lib/notify";

/** Copies `text` to the clipboard, saying so; a browser that refuses gets words, never a silent failure. */
export function copyText(text: string, copied: string) {
  const refused = () => notifyWarning("This browser didn't allow copying. Select the text and copy it instead.");
  if (!navigator.clipboard) {
    refused();
    return;
  }
  navigator.clipboard.writeText(text).then(() => notifySuccess(copied), refused);
}

interface CopyButtonProps {
  text: string;
  /** Read by screen readers and shown as the tooltip: "Copy the feed address". */
  label: string;
  copied: string;
  /** Shows "Copy" beside the icon. */
  withText?: boolean;
}

export function CopyButton({ text, label, copied, withText = false }: CopyButtonProps) {
  return (
    <Button
      type="button"
      variant="outline"
      size={withText ? "default" : "icon"}
      onClick={() => copyText(text, copied)}
      aria-label={withText ? undefined : label}
      title={label}
    >
      <Copy className="h-4 w-4" aria-hidden="true" />
      {withText && "Copy"}
    </Button>
  );
}
