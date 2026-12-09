"use client";

import { AlertCircle, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Spinner } from "@/components/ui/spinner";
import { currencyOrDash } from "@/lib/report-format";
import { INSURANCE_PCT_DECIMALS, sanitizeDecimalInput } from "@/lib/percent";
import type {
  InsurancePaymentType,
  InsurancePremiumValue,
} from "./insurance-premium.types";
import {
  partialAmountOnBlur,
  partialExceedsPremium,
  type ReleaseInsuranceMode,
  type ReleaseInsuranceView,
} from "../_lib/release-figures";

type Props = {
  /** Whether the deductions already hold the premium (`releaseInsuranceMode`). */
  mode: ReleaseInsuranceMode;
  value: InsurancePremiumValue;
  onChange: (next: InsurancePremiumValue) => void;
  /** The server's insurance preview for what is typed now. */
  view: ReleaseInsuranceView;
  /** The server's premium for the percentage typed now, once it has answered. */
  premiumAmount: string | null;
  onRetry: () => void;
  /** The server's refusal of the percentage (422), shown on that field. */
  percentageError: string | null;
  disabled?: boolean;
};

/**
 * The insurance the cashier types at release. The premium, the remaining
 * balance and everything after insurance are the server's release preview
 * for these inputs; a figure it has not sent yet is a dash.
 *
 * When the deductions already hold the premium (a Settings fee, or one typed
 * on the application), it is the release's only premium: the section is one
 * read-only line, with no percentage and no Full/Partial choice.
 */
export function InsurancePremiumSection(props: Props) {
  const { mode, percentageError } = props;
  if (mode.kind === "typed") return <TypedInsurance {...props} />;
  return (
    <div className="space-y-3">
      <Label className="text-sm font-semibold">Insurance Premium</Label>
      <div className="rounded-lg border bg-muted/30 p-4 space-y-2">
        {mode.kind === "in_deductions" && <p className="text-sm tabular-nums">{mode.line}</p>}
        {mode.kind === "reading" && (
          <p role="status" className="flex items-center gap-2 text-xs text-muted-foreground">
            <Spinner className="size-3.5" />
            Getting the release figures…
          </p>
        )}
        {mode.kind === "unavailable" && (
          <p className="text-xs text-muted-foreground">
            The insurance shows once the release figures are read. Use Try again above.
          </p>
        )}
        {percentageError && (
          <p role="alert" className="text-xs text-destructive">
            {percentageError}
          </p>
        )}
      </div>
    </div>
  );
}

function TypedInsurance({
  value,
  onChange,
  view,
  premiumAmount,
  onRetry,
  percentageError,
  disabled,
}: Props) {
  const insurance = view.status === "ready" ? view.preview.insurance : null;
  const noInsurance = view.status === "idle";

  const setField = <K extends keyof InsurancePremiumValue>(
    key: K,
    next: InsurancePremiumValue[K],
  ) => onChange({ ...value, [key]: next });

  const handlePercentageBlur = () => {
    const n = Number(value.percentage);
    if (!Number.isFinite(n) || n <= 0) {
      setField("percentage", "");
      return;
    }
    // Already at most two places — the field refuses a third — so this only
    // caps it at 100%; it never rounds what was typed.
    const clamped = Math.max(0, Math.min(100, n));
    setField("percentage", String(clamped));
  };

  return (
    <div className="space-y-3">
      <Label className="text-sm font-semibold">Insurance Premium</Label>

      <div className="rounded-lg border bg-muted/30 p-4 space-y-4" aria-busy={view.status === "loading"}>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <Label htmlFor="insurance-pct" className="text-xs">
              Insurance Premium Percentage
            </Label>
            <div className="relative">
              <Input
                id="insurance-pct"
                inputMode="decimal"
                placeholder="0.00"
                value={value.percentage}
                onChange={(e) =>
                  setField("percentage", sanitizeDecimalInput(e.target.value, INSURANCE_PCT_DECIMALS))
                }
                onBlur={handlePercentageBlur}
                disabled={disabled}
                aria-invalid={percentageError ? true : undefined}
                aria-describedby={percentageError ? "insurance-pct-error" : undefined}
                className="pr-8"
              />
              <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-xs text-muted-foreground">
                %
              </span>
            </div>
            {percentageError && (
              <p id="insurance-pct-error" role="alert" className="text-xs text-destructive">
                {percentageError}
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs">Insurance Premium Amount</Label>
            <div className="flex h-8 items-center rounded-md border border-input bg-muted/50 px-3 text-sm font-medium tabular-nums">
              {currencyOrDash(insurance?.premium_amount ?? premiumAmount)}
            </div>
          </div>
        </div>

        <div className="space-y-1.5">
          <Label className="text-xs">Payment</Label>
          <RadioGroup
            value={value.paymentType}
            onValueChange={(v) =>
              setField("paymentType", v as InsurancePaymentType)
            }
            className="flex gap-6"
          >
            <label className="flex cursor-pointer items-center gap-2 text-sm">
              <RadioGroupItem value="full" disabled={disabled} />
              Full
            </label>
            <label className="flex cursor-pointer items-center gap-2 text-sm">
              <RadioGroupItem value="partial" disabled={disabled} />
              Partial
            </label>
          </RadioGroup>
        </div>

        {value.paymentType === "partial" && (
          <div className="rounded-md border border-dashed bg-background p-3 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="insurance-partial" className="text-xs">
                  Partial Amount
                </Label>
                <Input
                  id="insurance-partial"
                  type="number"
                  inputMode="decimal"
                  min={0}
                  step="0.01"
                  placeholder="0.00"
                  value={value.partialAmount}
                  onChange={(e) => setField("partialAmount", e.target.value)}
                  onBlur={() =>
                    setField("partialAmount", partialAmountOnBlur(value.partialAmount, premiumAmount))
                  }
                  disabled={disabled || noInsurance}
                />
                {partialExceedsPremium(value.partialAmount, premiumAmount) && (
                  <p className="text-xs text-amber-600">
                    Partial amount exceeds the total premium. It will be capped
                    to {currencyOrDash(premiumAmount)} when you leave the field.
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs">Remaining Balance</Label>
                <div className="flex h-8 items-center rounded-md border border-input bg-muted/50 px-3 text-sm font-medium tabular-nums">
                  {currencyOrDash(insurance?.remaining_balance)}
                </div>
                <p className="text-xs text-muted-foreground">
                  Any remaining balance will be owed on the loan — interest-free,
                  collected first from the member&apos;s payments.
                </p>
              </div>
            </div>
          </div>
        )}

        {view.status === "loading" && (
          <p role="status" className="flex items-center gap-2 text-xs text-muted-foreground">
            <Spinner className="size-3.5" />
            Working out the insurance…
          </p>
        )}
        {view.status === "error" && (
          <div role="alert" className="flex flex-wrap items-center gap-2 text-sm">
            <p className="flex items-center gap-1.5 text-destructive">
              <AlertCircle className="size-4 shrink-0" aria-hidden="true" />
              {view.message}
            </p>
            <Button type="button" variant="outline" size="sm" onClick={onRetry}>
              <RefreshCw className="mr-2 size-4" />
              Retry
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
