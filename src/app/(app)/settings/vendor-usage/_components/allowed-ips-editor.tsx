"use client";

import { useId, useState } from "react";
import { Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { VendorUsageChanges } from "@/types/vendor-usage";
import {
  MAX_ALLOWED_IPS,
  allowedIpErrors,
  allowedIpsChanged,
  allowedIpsPayload,
} from "../_lib/vendor-usage-view";

interface AllowedIpsEditorProps {
  saved: readonly string[];
  busy: boolean;
  onSave: (changes: VendorUsageChanges, said: string, onRefused: (err: unknown) => boolean, after: () => void) => void;
}

type Errors = { list: string | null; rows: Record<number, string> };
const NO_ERRORS: Errors = { list: null, rows: {} };

const rowsFrom = (saved: readonly string[]) => (saved.length > 0 ? [...saved] : [""]);

/**
 * The addresses the feed answers, up to 20 IPv4 or IPv6 addresses or CIDR
 * ranges. Empty means any address. The server checks each one and its words
 * show under the row it names.
 */
export function AllowedIpsEditor({ saved, busy, onSave }: AllowedIpsEditorProps) {
  const baseId = useId();
  const [base, setBase] = useState(saved);
  const [rows, setRows] = useState<string[]>(() => rowsFrom(saved));
  const [errors, setErrors] = useState<Errors>(NO_ERRORS);
  // The server's list changed (a save, a reload): start again from it.
  if (base !== saved) {
    setBase(saved);
    setRows(rowsFrom(saved));
    setErrors(NO_ERRORS);
  }

  const changed = allowedIpsChanged(saved, rows);
  const full = rows.length >= MAX_ALLOWED_IPS;

  function edit(index: number, value: string) {
    setRows((current) => current.map((row, i) => (i === index ? value : row)));
    setErrors(NO_ERRORS);
  }

  function remove(index: number) {
    setRows((current) => (current.length === 1 ? [""] : current.filter((_, i) => i !== index)));
    setErrors(NO_ERRORS);
  }

  function save() {
    const sent = rows;
    const payload = allowedIpsPayload(sent);
    onSave(
      { allowed_ips: payload },
      payload.length > 0 ? "Allowed addresses saved" : "Any address may read the feed now",
      (err) => {
        const placed = allowedIpErrors(err, sent);
        if (!placed) return false;
        setErrors(placed);
        return true;
      },
      () => setErrors(NO_ERRORS),
    );
  }

  const listErrorId = `${baseId}-list-error`;

  return (
    <section aria-labelledby={`${baseId}-title`} className="space-y-3 rounded-lg border p-4">
      <div>
        <h2 id={`${baseId}-title`} className="text-base font-semibold">
          Allowed addresses
        </h2>
        <p className="text-sm text-muted-foreground">
          Only these addresses may read the feed: IPv4 or IPv6 addresses, or ranges such as 203.0.113.0/24, at most{" "}
          {MAX_ALLOWED_IPS}. Leave it empty to let any address read it with the token.
        </p>
      </div>
      <ul className="space-y-2" aria-describedby={errors.list ? listErrorId : undefined}>
        {rows.map((row, index) => {
          const fieldId = `${baseId}-ip-${index}`;
          const error = errors.rows[index];
          return (
            <li key={index} className="space-y-1">
              <div className="flex items-center gap-2">
                <Input
                  id={fieldId}
                  value={row}
                  onChange={(e) => edit(index, e.target.value)}
                  placeholder="203.0.113.4 or 2001:db8::/32"
                  aria-label={`Allowed address ${index + 1}`}
                  aria-invalid={error ? true : undefined}
                  aria-describedby={error ? `${fieldId}-error` : undefined}
                  autoComplete="off"
                  spellCheck={false}
                  className="max-w-sm font-mono"
                  disabled={busy}
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={() => remove(index)}
                  aria-label={`Remove allowed address ${index + 1}`}
                  disabled={busy}
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </Button>
              </div>
              {error && (
                <p id={`${fieldId}-error`} role="alert" className="text-sm text-destructive">
                  {error}
                </p>
              )}
            </li>
          );
        })}
      </ul>
      {errors.list && (
        <p id={listErrorId} role="alert" className="text-sm text-destructive">
          {errors.list}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" variant="outline" onClick={() => setRows((r) => [...r, ""])} disabled={busy || full}>
          <Plus className="h-4 w-4" aria-hidden="true" />
          Add address
        </Button>
        <Button type="button" onClick={save} disabled={busy || !changed}>
          Save addresses
        </Button>
        {full && <span className="text-sm text-muted-foreground">{MAX_ALLOWED_IPS} addresses is the most allowed.</span>}
      </div>
    </section>
  );
}
