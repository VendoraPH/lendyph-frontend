"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { toast } from "sonner";
import { notifyError } from "@/lib/notify";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Spinner } from "@/components/ui/spinner";
import { MemberSearchPicker } from "@/components/common/member-search-picker";
import { collateralLock, holdersSentence, isLocked } from "@/lib/collateral-lock";
import { Loader2, Shield } from "lucide-react";
import { completeRows } from "@/lib/paginate";
import { usePermission } from "@/hooks";
import { useSubmitPhase } from "@/hooks/use-submit-phase";
import { toMemberOption, type MemberOption } from "@/hooks/use-member-search";
import { borrowerService } from "@/services/borrower.service";
import {
  collateralService,
  collateralTypeService,
} from "@/services";
import {
  SHARE_CAPITAL_UNAVAILABLE_LABEL,
  getShareCapitalBalance,
  hasShareCapitalBalance,
  shareCapitalUnavailableReason,
  type ShareCapitalBalance,
} from "@/utils/share-capital";
import { formatCurrency } from "@/utils/format";
import type { Collateral, CollateralType } from "@/types";
import { knownMemberId, memberPlaceholderOption } from "../_lib/member-option";
import { FIT_CLASSES, scrollBoxClass } from "@/lib/page-fill";
import { cn } from "@/lib/utils";

interface Props {
  initial?: Collateral;
  mode: "create" | "edit";
}

export function CollateralForm({ initial, mode }: Props) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const presetBorrowerId = searchParams.get("borrower_id");
  // Members, types and the share-capital ledger each need a permission that
  // `collaterals:create` / `collaterals:update` do not imply. Without one, that
  // read is skipped and the form shows what it shows when the read comes back
  // empty or refused.
  const { can } = usePermission();
  const canListMembers = can("borrowers:view");
  const canListTypes = can("collaterals:view");
  const canReadShareCapital = can("share_capital:view");

  const [types, setTypes] = useState<CollateralType[]>([]);
  const [loading, setLoading] = useState(true);
  // One save at a time, and none after a save succeeded: the button stays
  // "saving" until the list opens.
  const submitLock = useSubmitPhase();
  const submitting = submitLock.phase !== "idle";

  // Picking a member holds their name, so it shows whatever the search has
  // moved on to. One the form opens with has an id only until `detail` answers.
  const [member, setMember] = useState<MemberOption | null>(() => {
    const id = knownMemberId(initial, presetBorrowerId);
    return id ? memberPlaceholderOption(id) : null;
  });
  const borrowerId = member?.id ?? null;
  const [typeId, setTypeId] = useState<number | null>(
    initial?.collateral_type_id ?? null,
  );
  const [detailValue, setDetailValue] = useState(initial?.detail_value ?? "");
  const [amount, setAmount] = useState<string>(
    initial ? String(initial.amount ?? 0) : "",
  );
  // Null until a share-capital type is picked with a member selected. Any
  // non-"ok" status means this form must not book a value.
  const [scBalance, setScBalance] = useState<ShareCapitalBalance | null>(null);
  const [scBalanceLoading, setScBalanceLoading] = useState(false);
  useEffect(() => {
    let cancelled = false;
    Promise.resolve(canListTypes ? collateralTypeService.listAll().then(completeRows) : [])
      .then((tRes) => {
        if (cancelled) return;
        setTypes(tRes.filter((t) => t.is_visible));
      })
      .catch(() => {
        if (!cancelled) toast.error("We couldn't load the form data. Please try again.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [canListTypes]);

  // The name of the member the form opened with. Only that one: a member picked
  // here already has theirs. If it can't be read the id stays as the label.
  const openingMemberId = useRef(knownMemberId(initial, presetBorrowerId));
  useEffect(() => {
    const id = openingMemberId.current;
    if (!id || !canListMembers) return;
    let cancelled = false;
    borrowerService
      .detail(id)
      .then((found) => {
        if (cancelled) return;
        setMember((current) => (current?.id === id ? toMemberOption(found) : current));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [canListMembers]);

  /**
   * Lock state of the record being edited, straight off `GET /collaterals/{id}`.
   *
   * Editing an amount here rewrites the appraised value of security a live loan
   * is relying on. The attached loan keeps its own `snapshot_value`, so the
   * change does not retroactively move that loan's security status — but it does
   * change what every later attach and every valuation screen reads, and the
   * operator should know a live loan is involved before they touch it. Create
   * mode has no record yet, so there is nothing to report.
   */
  const initialLock = useMemo(
    () => (mode === "edit" && initial ? collateralLock(initial) : null),
    [mode, initial],
  );

  const selectedType = useMemo(
    () => types.find((t) => t.id === typeId) ?? null,
    [types, typeId],
  );

  const isShareCapital = selectedType?.source === "share_capital";

  /**
   * The share capital balance, or null when there is no figure to state.
   *
   * There is deliberately no `?? 0` here. A share-capital collateral's amount
   * IS this balance, so booking 0 against an unreadable ledger writes a
   * permanent appraisal of "worth nothing" for a member who may well hold a
   * six-figure balance — and it used to, because a failed request and a genuine
   * zero were the same value.
   */
  const scBalanceKnown =
    scBalance !== null && hasShareCapitalBalance(scBalance) ? scBalance : null;
  const scBalanceProblem =
    scBalance !== null && !hasShareCapitalBalance(scBalance) ? scBalance : null;

  // When share-capital type is selected and borrower is known, fetch the balance.
  useEffect(() => {
    if (!isShareCapital || !borrowerId) {
      setScBalance(null);
      return;
    }
    let cancelled = false;
    setScBalanceLoading(true);
    getShareCapitalBalance(borrowerId, canReadShareCapital).then((result) => {
      if (cancelled) return;
      setScBalance(result);
      // The amount field is only filled from a balance we trust. Left empty
      // otherwise, so `canSubmit` blocks on it rather than the form quietly
      // proposing a number nobody computed.
      setAmount(hasShareCapitalBalance(result) ? String(result.balance) : "");
      setScBalanceLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [isShareCapital, borrowerId, canReadShareCapital]);

  const numericAmount = Number(amount);
  const canSubmit =
    borrowerId !== null &&
    typeId !== null &&
    detailValue.trim().length > 0 &&
    !Number.isNaN(numericAmount) &&
    numericAmount > 0 &&
    // A share-capital collateral cannot be registered against a balance the
    // server did not give us. Refusing to save is the point: the alternative
    // is a stored appraisal nobody computed, which nothing downstream can tell
    // apart from a real one.
    !(isShareCapital && (scBalanceLoading || scBalanceKnown === null));

  // Normalize a detail value (cert no., title no., plate, etc.) for duplicate
  // comparison: trim + collapse whitespace + uppercase. Different cashiers
  // tend to enter the same reference with random spacing or case.
  const normalizeDetail = (s: string) =>
    s.trim().replace(/\s+/g, " ").toUpperCase();

  const handleSubmit = async () => {
    if (!submitLock.canStart()) return;
    if (!canSubmit || !borrowerId || !typeId) return;
    submitLock.move("start");
    try {
      // Duplicate guard — prevent registering the same (member, type, detail)
      // pair twice. Skips the current record when editing. It needs the
      // member's WHOLE set: a duplicate on a page it never read would pass.
      const existing = completeRows(
        await collateralService.listAll({ borrower_id: borrowerId }),
      );
      const target = normalizeDetail(detailValue);
      const dup = existing.find(
        (c) =>
          c.collateral_type_id === typeId &&
          normalizeDetail(c.detail_value) === target &&
          (mode !== "edit" || c.id !== initial?.id),
      );
      if (dup) {
        const memberName = member?.full_name ?? "this member";
        const typeName = selectedType?.name ?? "this type";
        toast.error(
          `${memberName} already has a ${typeName} registered with this ${selectedType?.detail_field_label?.toLowerCase() ?? "reference"}.`,
        );
        return;
      }

      const payload = {
        borrower_id: borrowerId,
        collateral_type_id: typeId,
        detail_value: detailValue.trim(),
        amount: numericAmount,
      };
      if (mode === "create") {
        await collateralService.create(payload);
        submitLock.move("success");
        toast.success("Collateral registered");
      } else if (initial) {
        await collateralService.update(initial.id, payload);
        submitLock.move("success");
        toast.success("Collateral updated");
      }
      router.push("/collaterals");
    } catch (err) {
      notifyError(err, "We couldn't save this collateral. Please try again.");
    } finally {
      // Frees the form only when the save didn't succeed.
      submitLock.move("settled");
    }
  };

  if (loading) {
    return (
      <Card>
        <CardContent className="flex items-center justify-center py-16">
          <div className="flex flex-col items-center gap-3 text-muted-foreground">
            <Spinner className="size-6" />
            <p className="text-sm">Loading form…</p>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className={FIT_CLASSES.section}>
      <CardHeader className="border-b border-border/60">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-brand-orange/10 text-brand-orange">
            <Shield className="h-5 w-5" />
          </div>
          <div className="flex-1 space-y-1">
            <CardTitle className="text-base">
              {mode === "create" ? "Collateral details" : "Edit collateral"}
            </CardTitle>
            <CardDescription>
              Fields marked <span className="text-destructive">*</span> are
              required.
            </CardDescription>
          </div>
        </div>
      </CardHeader>

      <CardContent className={cn("space-y-6 pt-6", scrollBoxClass())}>
        {initialLock && isLocked(initialLock) && (
          <div
            role="status"
            className="flex items-start gap-3 rounded-lg border border-amber-500/40 bg-amber-500/10 p-4"
          >
            <Shield
              className="mt-0.5 size-5 shrink-0 text-amber-600"
              aria-hidden="true"
            />
            <div className="text-sm">
              <p className="font-medium text-amber-900 dark:text-amber-200">
                {initialLock.state === "unknown"
                  ? "This collateral's lock state could not be confirmed"
                  : "This collateral is securing an active loan"}
              </p>
              <p className="mt-0.5 text-muted-foreground">
                {holdersSentence(initialLock)} Editing its appraised value here
                does not change what that loan was booked at, but it does change
                what every later valuation reads.
              </p>
            </div>
          </div>
        )}

        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
          {/* ── Section: Member ─────────────────────────────────────── */}
          <div className="space-y-2">
            <Label htmlFor="collateral-member">
              Member <span className="text-destructive">*</span>
            </Label>
            <MemberSearchPicker
              id="collateral-member"
              value={member}
              onChange={setMember}
              canSearch={canListMembers}
              placeholder="Search member…"
            />
          </div>

          {/* ── Section: Type ───────────────────────────────────────── */}
          <div className="space-y-2">
            <Label htmlFor="collateral-type">
              Collateral Type <span className="text-destructive">*</span>
            </Label>
            <Select
              value={typeId ? String(typeId) : ""}
              onValueChange={(v) => setTypeId(Number(v))}
            >
              <SelectTrigger id="collateral-type" className="w-full">
                {/* Base UI's <Select.Value> renders the raw selected `value`
                    (the id) by default — pass a children render fn so we
                    display the human-readable type name instead of "3". */}
                <SelectValue placeholder="Select a type">
                  {(value) => {
                    if (!value) return "Select a type";
                    const t = types.find((x) => String(x.id) === String(value));
                    return t?.name ?? String(value);
                  }}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                {types.map((t) => (
                  <SelectItem key={t.id} value={String(t.id)}>
                    {t.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {!selectedType && (
              <p className="text-xs text-muted-foreground">
                Choose a type to see the relevant fields.
              </p>
            )}
          </div>
        </div>

        {/* ── Section: Type-specific details ──────────────────────── */}
        {selectedType && (
          <div className="grid gap-4 rounded-lg border border-dashed border-border/70 bg-muted/20 p-4 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
            <p className="col-span-full text-xs font-medium uppercase tracking-wide text-muted-foreground">
              {selectedType.name} details
            </p>

            {/* Detail value */}
            <div className="space-y-2">
              <Label htmlFor="collateral-detail">
                {selectedType.detail_field_label}{" "}
                <span className="text-destructive">*</span>
              </Label>
              <Input
                id="collateral-detail"
                value={detailValue}
                onChange={(e) => setDetailValue(e.target.value)}
                placeholder={`Enter ${selectedType.detail_field_label.toLowerCase()}`}
              />
            </div>

            {/* Amount — manual or share-capital-derived */}
            <div className="space-y-2">
              <Label htmlFor="collateral-amount">
                {selectedType.amount_field_label}{" "}
                {!isShareCapital && (
                  <span className="text-destructive">*</span>
                )}
              </Label>
              {isShareCapital ? (
                <div className="rounded-lg border bg-background px-3 py-2.5">
                  {!borrowerId ? (
                    <p className="text-sm text-muted-foreground">
                      Pick a member to see their share capital balance.
                    </p>
                  ) : scBalanceLoading ? (
                    <div className="flex items-center gap-2 text-sm text-muted-foreground">
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      Loading balance…
                    </div>
                  ) : scBalanceProblem ? (
                    <div className="space-y-0.5" role="alert">
                      <p className="text-xl font-semibold tabular-nums text-amber-700 dark:text-amber-500">
                        {SHARE_CAPITAL_UNAVAILABLE_LABEL}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {shareCapitalUnavailableReason(scBalanceProblem)} This
                        collateral cannot be saved until it can be read.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-0.5">
                      <p className="text-xs text-muted-foreground">
                        Total share balance (auto-derived)
                      </p>
                      <p className="text-xl font-semibold text-brand-orange tabular-nums">
                        {formatCurrency(scBalanceKnown?.balance ?? 0)}
                      </p>
                    </div>
                  )}
                </div>
              ) : (
                <Input
                  id="collateral-amount"
                  type="number"
                  inputMode="decimal"
                  min={0}
                  step="0.01"
                  className="tabular-nums"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="0.00"
                />
              )}
            </div>
          </div>
        )}
      </CardContent>

      <CardFooter data-fab-clear className="shrink-0 justify-end gap-2 border-t border-border/60 bg-muted/20 px-6 py-4">
        <Button
          variant="outline"
          nativeButton={false}
          render={<Link href="/collaterals" />}
        >
          Cancel
        </Button>
        <Button
          type="button"
          onClick={handleSubmit}
          disabled={!canSubmit || submitting}
          className="min-w-[160px]"
        >
          {submitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
          {mode === "create" ? "Register Collateral" : "Save Changes"}
        </Button>
      </CardFooter>
    </Card>
  );
}
