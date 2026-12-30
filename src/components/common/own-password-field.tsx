"use client";

import { useEffect, useId, useRef } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

interface OwnPasswordFieldProps {
  value: string;
  /** The server's words when it refused the last password. */
  refusal: string | null;
  onChange: (value: string) => void;
}

/**
 * Asks the signed-in person for their own password before an action that needs
 * it. `useOwnPassword` holds what is typed and hands over these props.
 *
 * Import it by path: `@/components/common` is not tree-shaken.
 */
export function OwnPasswordField({ value, refusal, onChange }: OwnPasswordFieldProps) {
  const fieldId = useId();
  const refusalId = useId();
  const inputRef = useRef<HTMLInputElement>(null);

  // The field was emptied, so a refusal puts the cursor back in it.
  useEffect(() => {
    if (refusal) inputRef.current?.focus();
  }, [refusal]);

  return (
    <div className="space-y-2">
      <Label htmlFor={fieldId}>
        Your password <span className="text-destructive">*</span>
      </Label>
      <Input
        ref={inputRef}
        id={fieldId}
        type="password"
        autoComplete="current-password"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        required
        aria-invalid={refusal ? true : undefined}
        aria-describedby={refusal ? refusalId : undefined}
      />
      {refusal && (
        <p id={refusalId} role="alert" className="text-sm text-destructive">
          {refusal}
        </p>
      )}
    </div>
  );
}
