"use client";

import { useState, useMemo, useCallback, useEffect, useRef, Suspense, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { notifyError, notifyInfo, notifyValidation } from "@/lib/notify";
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  CalendarIcon,
  ChevronsUpDown,
  Check,
  Plus,
  RefreshCw,
  X,
} from "lucide-react";

import { RouteGuard } from "@/components/common";
import { PageFill, PageLoader, ScrollBox } from "@/components/common/page-fill";
import { FormStep, FormStepper, type FormStepperHandle } from "@/components/common/form-stepper";
import { FORM_STEP_GRID, stepErrorsOf, type StepCheckTrigger, type StepErrors } from "@/lib/form-stepper";
import { FIT_CLASSES } from "@/lib/page-fill";
import { IncompleteListNotice } from "@/components/common/incomplete-list-notice";
import { StaffPicker } from "@/components/common/staff-picker";
import {
  collateralLock,
  holdersSentence,
  isLocked as isCollateralLocked,
  lockLabel,
} from "@/lib/collateral-lock";
import { Spinner } from "@/components/ui/spinner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Separator } from "@/components/ui/separator";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { completeRows } from "@/lib/paginate";

import {
  collateralService,
  collateralTypeService,
  loanProductService,
  loanService,
} from "@/services";
import {
  SHARE_CAPITAL_UNAVAILABLE_LABEL,
  getShareCapitalBalance,
} from "@/utils/share-capital";
import {
  collateralValue,
  type CollateralValueRow,
} from "@/utils/collateral-value";
import { calendarDate, formatCurrency, formatDateObj, formatDateISO, formatDeduction, todayDate } from "@/lib/format";
import { currencyOrDash } from "@/lib/report-format";
import { COLLECTED_BEFORE_INSURANCE, proceedsFigures } from "@/lib/restructure-proceeds";
import { usePermission } from "@/hooks/use-permission";
import { useSubmitPhase } from "@/hooks/use-submit-phase";
import {
  buildLoanDeductions,
  readRestructurableBalance,
  readRestructurePreview,
  restructurableBalanceHint,
  restructurableBalanceShown,
  restructureShortfallState,
  restructureSubmitCheck,
  writeOffNotice,
  PROCESSING_FEE_LABEL,
  SERVICE_FEE_LABEL,
} from "@/lib/loan-restructure";
import { decimalInputValue, sanitizeDecimalInput } from "@/lib/percent";
import {
  interestMethodLabel,
  loanPreviewRequest,
  previewDeductionAmount,
  previewFailureText,
  shownSecurityStatus,
} from "@/app/(app)/loans/new/_lib/loan-preview";
import { useLoanPreview } from "@/app/(app)/loans/new/_hooks/use-loan-preview";
import {
  PAYMENT_FREQUENCY_LABELS,
  PAYMENT_FREQUENCY_OPTIONS,
  LOAN_STATUS_COLORS,
} from "@/constants";
import { loanDisplayStatus, loanRowStatusLabel } from "@/constants/loan-status";
import { invalidStepMessages, serverFieldErrors } from "@/app/(app)/loans/new/_lib/loan-form-steps";
import { RESTRUCTURE_STEPS, restructureMissing } from "./_lib/restructure-steps";

import type { CollateralType, Loan, LoanStatus, StaffMember } from "@/types";
import { loanMemberOptions } from "@/app/(app)/loans/new/_lib/member-picker";
import { MemberSearchPicker } from "@/components/common/member-search-picker";
import { rememberMembers, type MemberOption } from "@/hooks/use-member-search";
import type { LoanProduct } from "@/types/loan";
import {
  ratePeriodWord,
  readRateFrequency,
  readTermUnit,
  termUnitNoun,
} from "@/lib/loan-terms";
import { loanNumberLabel } from "@/lib/loan-number";

// ── Local types ──────────────────────────────────────────────────────────────

/**
 * A collateral on the form. `carried` marks one the source loan holds:
 * `LoanService::restructure()` copies every one of those onto the new loan
 * at the source loan's pivot value, so the form can neither drop nor
 * re-attach it. `shown_value` is the server figure the row shows (the source
 * loan's pivot value, or the server's valuation for one added here); null
 * shows a dash. It is never sent: the server sets each pledge's value.
 */
interface SelectedCollateral {
  collateral: CollateralValueRow;
  shown_value: number | null;
  carried: boolean;
}

/**
 * A loan as the restructure page reads it: `outstanding_principal` is the
 * server's unpaid principal (decision 1), declared here until the shared
 * `Loan` type carries it.
 */
type LoanWithPrincipalBalance = Loan & { outstanding_principal?: number | string | null };

// ── Active statuses eligible for restructure ─────────────────────────────────

/**
 * The statuses `POST /loans/{loan}/restructure` will actually accept.
 *
 * The API's own gate is `LoanService::assertRestructureInvariants()`:
 *
 *     if (! in_array($sourceLoan->status, ['released', 'ongoing'], true)) {
 *         throw ValidationException::withMessages([
 *             'status' => ['Only released or ongoing loans can be restructured.'],
 *         ]);
 *     }
 *
 * This list used to be `["current", "past_due", "released", "ongoing"]`. Two of
 * those are not members of the `loans.status` enum and no row can ever hold
 * them, so they widened this filter by exactly nothing — they were noise that
 * read as intent, and the parallel constant in `loans/_components/utils.ts` had
 * already been cleaned for the same reason.
 *
 * Note the annotation is documentation here, not a guard: the frontend
 * `LoanStatus` union still carries `current` and `past_due` as legacy members
 * (see `src/types/loan.ts`), so `["current", ...]` would still compile. Removing
 * them from that union is what would make this a build error, and it belongs
 * with the type, not here.
 *
 * NOT wired to `ACTIVE_STATUSES` in `loans/_components/utils.ts` even though the
 * two sets are identical today. That constant mirrors `Loan::ACTIVE_STATUSES`,
 * which the API expands `status=active` from; this one mirrors a literal array
 * written out separately in the restructure guard. They are two different rules
 * that happen to agree, and coupling them would silently move this filter the
 * day the active set changes.
 */
const ELIGIBLE_STATUSES: LoanStatus[] = ["released", "ongoing"];

// ── Main component ────────────────────────────────────────────────────────────

function RestructureLoanInner() {
  const router = useRouter();
  const { can } = usePermission();
  // Attaching a collateral is `POST /loans/{loan}/collaterals`, which needs
  // both of these. A role that can only restructure still gets the source
  // loan's collaterals (the server carries them over) but cannot add others.
  const canAddCollateral = can("loans:update") && can("collaterals:update");
  // Lists this form reads under other modules' permissions, which
  // `loans:restructure` does not imply. Without one, that list is not asked
  // for and stays empty, as it would with nothing in it.
  const canListMembers = can("borrowers:view");
  const canListCollaterals = can("collaterals:view");
  const canReadShareCapital = can("share_capital:view");
  // Taking a principal below the restructurable balance writes the shortfall
  // off, which needs Loans: Write off.
  const canWriteOff = can("loans:write_off");

  // ── Seed data ──
  // The members this form has picked or the source loan names, so their names
  // show whatever the pickers' searches have moved on to.
  const [knownMembers, setKnownMembers] = useState<Record<number, MemberOption>>({});
  const [products, setProducts] = useState<LoanProduct[]>([]);
  const [loadingData, setLoadingData] = useState(true);

  // ── Source loan selection ──
  const [borrowerId, setBorrowerId] = useState<number | null>(null);
  const [borrowerLoans, setBorrowerLoans] = useState<Loan[]>([]);
  const [loadingLoans, setLoadingLoans] = useState(false);
  const [sourceLoanId, setSourceLoanId] = useState<number | null>(null);
  const [loanOpen, setLoanOpen] = useState(false);
  const [loadingLoanDetail, setLoadingLoanDetail] = useState(false);
  /** Source loan's restructurable balance, from its summary: the principal's prefill and hint. */
  const [sourceOutstanding, setSourceOutstanding] = useState<number | null>(null);

  // ── Form state ──
  const [coMakerIds, setCoMakerIds] = useState<(number | null)[]>([null]);
  const [accountOfficer, setAccountOfficer] = useState<StaffMember | null>(null);
  const [purpose, setPurpose] = useState("");
  const [productId, setProductId] = useState<string | null>(null);
  const [principalAmount, setPrincipalAmount] = useState<string>("");
  const [termValue, setTermValue] = useState<string>("");
  const [paymentFrequency, setPaymentFrequency] = useState<string | null>(null);
  const [interestRate, setInterestRate] = useState<string>("");
  const [scbAmount, setScbAmount] = useState<string>("");
  const [restructureDate, setRestructureDate] = useState<Date | undefined>(todayDate);
  const [restructureDateOpen, setRestructureDateOpen] = useState(false);
  const [processingFeeRate, setProcessingFeeRate] = useState<string>("");
  const [serviceFeeRate, setServiceFeeRate] = useState<string>("");
  const [editingFeeRate, setEditingFeeRate] = useState<"processing" | "service" | null>(null);
  const [otherDeductions, setOtherDeductions] = useState<{ name: string; amount: string }[]>([]);
  const [remarks, setRemarks] = useState("");
  const [policyException, setPolicyException] = useState(false);
  const [policyExceptionDetails, setPolicyExceptionDetails] = useState("");

  // ── Collaterals ──
  const [availableCollaterals, setAvailableCollaterals] = useState<CollateralValueRow[]>([]);
  const [collateralTypes, setCollateralTypes] = useState<CollateralType[]>([]);
  const [selectedCollaterals, setSelectedCollaterals] = useState<SelectedCollateral[]>([]);
  const [collateralPickerOpen, setCollateralPickerOpen] = useState(false);

  // One save at a time, and none after the restructure was created: the
  // button stays "saving" until the new loan's page opens.
  const submitLock = useSubmitPhase();
  const submitting = submitLock.phase !== "idle";
  const [formVisible, setFormVisible] = useState(false);
  // Set only when the selected member's loan list drain gave up
  // with pages outstanding, so the "which loan to restructure" picker is
  // knowingly missing loans. Null means complete.
  const [loanShortfall, setLoanShortfall] = useState<{
    shown: number;
    total: number | null;
  } | null>(null);

  // ── Load seed data on mount ──
  useEffect(() => {
    // Set by the cleanup, so Strict Mode's discarded first mount (or a real
    // unmount) neither writes state nor toasts.
    let cancelled = false;
    async function fetchData() {
      const [productsRes] = await Promise.allSettled([
        loanProductService.listAll().then(completeRows),
      ]);
      if (cancelled) return;

      if (productsRes.status === "fulfilled") {
        setProducts(productsRes.value);
      } else {
        toast.error("We couldn't load loan products. Please try again.");
      }

      setLoadingData(false);
    }
    fetchData();
    return () => {
      cancelled = true;
    };
  }, []);

  // ── Load borrower's eligible loans when borrower changes ──
  useEffect(() => {
    if (!borrowerId) {
      setBorrowerLoans([]);
      setSourceLoanId(null);
      setFormVisible(false);
      return;
    }
    setLoadingLoans(true);
    // Drained across pages. `per_page: 200` was
    // clamped to 100 by LoanController without a word, so a member past their
    // hundredth loan simply had no restructurable loans on this screen — which
    // reads as "there is nothing to restructure", not as a bug. The filter runs
    // client-side because `?status=` cannot express "eligible for restructure";
    // that set is a guard in LoanService, not a query the API exposes.
    loanService
      .listAll({ borrower_id: borrowerId })
      .then(({ rows, truncated, total }) => {
        setBorrowerLoans(rows.filter((l) => ELIGIBLE_STATUSES.includes(l.status)));
        setLoanShortfall(truncated ? { shown: rows.length, total } : null);
      })
      .catch(() => {
        setBorrowerLoans([]);
        setLoanShortfall(null);
      })
      .finally(() => setLoadingLoans(false));
  }, [borrowerId]);

  // ── Pre-fill form when source loan is selected ──
  useEffect(() => {
    if (!sourceLoanId) {
      setSourceOutstanding(null);
      setFormVisible(false);
      return;
    }
    setLoadingLoanDetail(true);
    Promise.allSettled([
      loanService.detail(sourceLoanId),
      loanService.summary(sourceLoanId),
    ]).then(([loanRes, summaryRes]) => {
      if (loanRes.status !== "fulfilled") {
        toast.error("We couldn't load the loan details. Please try again.");
        setLoadingLoanDetail(false);
        return;
      }
      const loan = loanRes.value;
      const summary = summaryRes.status === "fulfilled"
        ? (summaryRes.value as unknown as Record<string, unknown>)
        : null;

      // Pre-fill co-makers. The loan names them, so they show unsearched.
      setKnownMembers((known) => rememberMembers(known, loanMemberOptions(loan)));
      const cmIds = Array.isArray(loan.co_makers)
        ? loan.co_makers.map((c) => c.borrower_id).filter((id): id is number => typeof id === "number")
        : [];
      setCoMakerIds(cmIds.length > 0 ? cmIds : [null]);

      // Pre-fill AO + purpose
      setAccountOfficer(loan.account_officer ?? null);
      setPurpose(loan.purpose ?? "");

      // Pre-fill product
      const pid = loan.loan_product?.id ?? loan.loan_product_id ?? null;
      setProductId(pid ? String(pid) : null);

      // Principal = the server's restructurable balance: the outstanding
      // balance without the insurance premium owed, which the restructure
      // carries to the new loan instead. Without it, no prefill; the
      // preview states any shortfall and the server still checks the principal.
      const restructurable = readRestructurableBalance(
        summary,
        loan as unknown as Record<string, unknown>,
      );
      setSourceOutstanding(restructurable);
      // To the centavo: rounding to whole pesos left a few centavos of
      // "shortfall" to explain and write off, or overshot the balance the API
      // caps the principal at.
      setPrincipalAmount(restructurable !== null ? String(Math.round(restructurable * 100) / 100) : "");

      // Terms. Interest type is not prefilled — it is snapshotted from the loan
      // product by the API, so the form derives it from the product instead.
      setTermValue(String(loan.term ?? loan.term_months ?? ""));
      setPaymentFrequency(String(loan.frequency ?? loan.payment_frequency ?? "monthly"));
      setInterestRate(decimalInputValue(loan.interest_rate));
      setScbAmount(loan.scb_amount != null ? String(loan.scb_amount) : "");

      // Restructure date defaults to today
      setRestructureDate(todayDate());

      // Recalculate deductions from the selected product
      const prod = products.find((p) => p.id === Number(pid));
      if (prod) {
        const ap = prod as unknown as Record<string, unknown>;
        const procPct = ap.max_processing_fee ?? ap.processing_fee ?? prod.processing_fee;
        const svcPct = ap.max_service_fee ?? ap.service_fee ?? prod.service_fee;
        setProcessingFeeRate(decimalInputValue(procPct));
        setServiceFeeRate(decimalInputValue(svcPct));
      } else {
        setProcessingFeeRate("");
        setServiceFeeRate("");
      }
      setOtherDeductions([]);

      // Reasons and exceptions are specific to this restructure — never inherited.
      setRemarks("");
      setPolicyException(false);
      setPolicyExceptionDetails("");

      setFormVisible(true);
      setLoadingLoanDetail(false);
    });
  }, [sourceLoanId, products]);

  // ── Collateral types: load once ──
  useEffect(() => {
    if (!canListCollaterals) return;
    let cancelled = false;
    collateralTypeService
      .listAll()
      .then(completeRows)
      .then((rows) => {
        if (!cancelled) setCollateralTypes(rows);
      })
      .catch(() => {
        // Without types a share-capital collateral is valued at its recorded
        // amount instead of the member's balance, so this is not optional.
        if (!cancelled) {
          toast.error("We couldn't load the collateral types, so collateral values may be wrong. Please reload before attaching collateral.");
        }
      });
    return () => {
      cancelled = true;
    };
  }, [canListCollaterals]);

  // ── Available collaterals: rebuild when borrower changes ──
  useEffect(() => {
    if (!borrowerId || !canListCollaterals) {
      setAvailableCollaterals([]);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        // One request today. `active_loans` on each row answers the lock
        // question across the whole active book — no loan list, no per-loan
        // fan-out. Drained so a paginated `/collaterals` cannot hand the picker
        // page 1 as the member's whole set.
        const collRows = completeRows(
          await collateralService.listAll({ borrower_id: borrowerId }),
        );
        const typeById = new Map(collateralTypes.map((t) => [t.id, t]));
        const needsSc = collRows.some(
          (c) => typeById.get(c.collateral_type_id)?.source === "share_capital",
        );
        const scBalance = needsSc ? await getShareCapitalBalance(borrowerId, canReadShareCapital) : null;
        const enriched: CollateralValueRow[] = collRows.map((c) => {
          const t = typeById.get(c.collateral_type_id);
          return {
            ...c,
            type: t,
            // The loan being restructured holds its own collateral; that is not
            // a conflict, it is the security carrying over to the replacement.
            lock: collateralLock(c, { exceptLoanId: sourceLoanId }),
            // `value_unknown` when the server's share capital balance could not
            // be read. The picker refuses those rows rather than carrying an
            // appraisal nobody computed onto the replacement loan.
            ...collateralValue(c, t, scBalance),
          };
        });
        if (!cancelled) setAvailableCollaterals(enriched);
      } catch {
        if (!cancelled) {
          setAvailableCollaterals([]);
          toast.error("We couldn't load this member's collaterals. Please try again.");
        }
      }
    })();
    return () => { cancelled = true; };
  }, [borrowerId, collateralTypes, sourceLoanId, canListCollaterals, canReadShareCapital]);

  // ── Pre-fill collaterals from source loan ──
  useEffect(() => {
    if (!sourceLoanId || collateralTypes.length === 0 || availableCollaterals.length === 0) return;
    let cancelled = false;
    (async () => {
      try {
        const links = await collateralService.listForLoan(sourceLoanId);
        if (cancelled) return;
        const byId = new Map(availableCollaterals.map((c) => [c.id, c]));
        // Rows are CollateralResource objects — collateral id is `id`, the
        // value the source loan holds it at is under `pivot`, set by the
        // server. Without a pivot the row shows a dash, not the collateral's
        // current value: that is a different figure.
        const prefilled = links
          .map((link): SelectedCollateral | null => {
            const c = byId.get(link.id);
            return c
              ? {
                  collateral: c,
                  shown_value: link.pivot?.snapshot_value ?? null,
                  carried: true,
                }
              : null;
          })
          .filter((v): v is SelectedCollateral => v !== null);
        if (!cancelled) setSelectedCollaterals(prefilled);
      } catch {
        // Non-blocking
      }
    })();
    return () => { cancelled = true; };
  }, [sourceLoanId, collateralTypes, availableCollaterals]);

  // ── Derived values ──
  const selectedBorrower = borrowerId !== null ? knownMembers[borrowerId] ?? null : null;

  const selectedProduct = useMemo(
    () => (productId ? products.find((p) => p.id === Number(productId)) ?? null : null),
    [productId, products],
  );

  const selectedSourceLoan = useMemo(
    () => borrowerLoans.find((l) => l.id === sourceLoanId) ?? null,
    [borrowerLoans, sourceLoanId],
  );

  // Base UI resolves <SelectValue> labels from `items`, not from the mounted
  // <SelectItem> children — without it the trigger shows the raw value ("1").
  const productItems = useMemo(
    () => products.map((p) => ({ value: String(p.id), label: p.name })),
    [products],
  );

  // Interest type is display-only: the API snapshots `interest_method` from the
  // loan product and ignores anything the request sends, so the form shows the
  // product's actual method instead of letting the user pick one that is dropped.
  const interestTypeLabel = selectedProduct
    ? interestMethodLabel(selectedProduct.interest_method)
    : null;

  // `term` is a length in the product's unit — months unless it says days.
  const termUnit = readTermUnit(selectedProduct?.term_unit);
  // …and the rate is quoted per the product's rate frequency.
  const rateFrequency = readRateFrequency(selectedProduct?.interest_rate_frequency);
  const principal = parseFloat(principalAmount) || 0;
  const term = parseInt(termValue) || 0;
  const rate = parseFloat(interestRate) || 0;
  const scb = parseFloat(scbAmount) || 0;
  const processingFeePercent = parseFloat(processingFeeRate) || 0;
  const serviceFeePercent = parseFloat(serviceFeeRate) || 0;

  // Deductions travel with the payload so the new loan matches this preview
  // instead of falling back to the loan product's configured fees. Every fee
  // waived is `[]`, which the server takes as none.
  const deductions = useMemo(
    () => buildLoanDeductions({ processingFeePercent, serviceFeePercent, otherDeductions }),
    [processingFeePercent, serviceFeePercent, otherDeductions],
  );
  const processingFeeInput = deductions.find(
    (d) => d.type === "percentage" && d.name === PROCESSING_FEE_LABEL,
  );
  const serviceFeeInput = deductions.find(
    (d) => d.type === "percentage" && d.name === SERVICE_FEE_LABEL,
  );

  // The collateral total and security status, the maturity date, the
  // deductions and net proceeds, and the amortization schedule are the
  // server's (`POST /loans/preview`, the loan form's preview), built by the
  // code the real loan uses. While a preview is on its way, or after one
  // failed, no figures are shown.
  const { view: preview, retry: retryPreview } = useLoanPreview(
    formVisible
      ? loanPreviewRequest({
          borrowerId,
          sourceLoanId,
          productId,
          principalAmount,
          interestRate,
          termValue,
          paymentFrequency,
          releaseDate: restructureDate,
          scbAmount,
          collaterals: selectedCollaterals,
          deductions,
        })
      : null,
  );
  const previewCollateral = preview.status === "ready" ? preview.preview.collateral : null;
  const amortization = preview.status === "ready" ? preview.preview.amortization : null;
  const previewMaturity = preview.status === "ready" ? preview.preview.maturity_date : null;
  const previewDeductions = preview.status === "ready" ? preview.preview.deductions : null;
  // The preview's restructure block (the request names the source loan once a
  // principal is entered): the shortfall, and what is collected and paid out.
  const previewRestructure = preview.status === "ready" ? (preview.preview.restructure ?? null) : null;

  // Restructuring for less than the restructurable balance writes the
  // difference off, so the API requires remarks explaining it, and the
  // Loans: Write off permission. The shortfall and both requirements are the
  // server's, from the same preview (it names the source loan once a
  // principal is entered); nothing is subtracted here. Unknown while the
  // preview loads or after it failed: no figure, and the server still checks
  // on save.
  const restructure = readRestructurePreview(previewRestructure);
  const shortfallState = restructureShortfallState(principal, restructure, canWriteOff);
  const remarksRequired = shortfallState.remarksRequired;
  // The amount hint's one balance: the preview's, the summary's until then.
  const hintBalance = restructurableBalanceShown(restructure, sourceOutstanding);
  const previewError =
    preview.status === "error"
      ? previewFailureText(preview, selectedCollaterals, (row) => !row.carried)
      : null;

  const productFrequencies = useMemo<string[]>(() => {
    if (!selectedProduct) return [];
    const ap = selectedProduct as unknown as Record<string, unknown>;
    const raw = ap.frequencies ?? ap.frequency ?? selectedProduct.payment_frequency;
    if (Array.isArray(raw)) return raw as string[];
    return raw ? [String(raw)] : [];
  }, [selectedProduct]);

  // Picker rows for collateral dialog
  const pickerRows = useMemo(() => {
    const selectedIds = new Set(selectedCollaterals.map((c) => c.collateral.id));
    const carriedIds = new Set(
      selectedCollaterals.filter((c) => c.carried).map((c) => c.collateral.id),
    );
    return availableCollaterals.map((c) => ({
      collateral: c,
      isSelected: selectedIds.has(c.id),
      isCarried: carriedIds.has(c.id),
      isLocked: isCollateralLocked(c.lock),
      // The server won't value it for this role (the preview answers 422),
      // so it cannot be picked.
      isValueUnknown: c.value_unknown,
    }));
  }, [availableCollaterals, selectedCollaterals]);

  // ── Validation ──
  const principalError = useMemo(() => {
    if (!principalAmount) return null;
    if (principal <= 0) return "Amount must be greater than 0";
    if (selectedProduct) {
      if (principal < selectedProduct.min_amount) return `Minimum is ${formatCurrency(selectedProduct.min_amount)}`;
      if (principal > selectedProduct.max_amount) return `Maximum is ${formatCurrency(selectedProduct.max_amount)}`;
    }
    return null;
  }, [principalAmount, principal, selectedProduct]);

  const termError = useMemo(() => {
    if (!termValue) return null;
    if (term <= 0) return "Term must be greater than 0";
    if (selectedProduct) {
      if (term < selectedProduct.min_term) return `Minimum is ${selectedProduct.min_term} ${termUnitNoun(termUnit)}`;
      if (selectedProduct.max_term && term > selectedProduct.max_term) return `Maximum is ${selectedProduct.max_term} ${termUnitNoun(termUnit)}`;
    }
    return null;
  }, [termValue, term, termUnit, selectedProduct]);

  // ── Handlers ──
  const handleBorrowerChange = useCallback((picked: MemberOption | null) => {
    if (picked) setKnownMembers((known) => rememberMembers(known, [picked]));
    setBorrowerId(picked?.id ?? null);
    setSourceLoanId(null);
    setSelectedCollaterals([]);
    setFormVisible(false);
  }, []);

  const handleProductChange = useCallback(
    (value: string | null) => {
      setProductId(value);
      const prod = products.find((p) => p.id === Number(value));
      if (prod) {
        const ap = prod as unknown as Record<string, unknown>;
        const rawRate = ap.min_interest_rate ?? ap.interest_rate ?? prod.interest_rate;
        setInterestRate(decimalInputValue(rawRate));
        const rawFreqs = ap.frequencies ?? ap.frequency ?? prod.payment_frequency;
        const freqArr = Array.isArray(rawFreqs) ? rawFreqs as string[] : rawFreqs ? [String(rawFreqs)] : ["monthly"];
        setPaymentFrequency(String(freqArr[0] ?? "monthly"));
        const procPct = ap.max_processing_fee ?? ap.processing_fee ?? prod.processing_fee;
        const svcPct = ap.max_service_fee ?? ap.service_fee ?? prod.service_fee;
        setProcessingFeeRate(decimalInputValue(procPct));
        setServiceFeeRate(decimalInputValue(svcPct));
        if (prod.scb_required) setScbAmount(String(prod.min_scb ?? ""));
        else setScbAmount("");
      }
    },
    [products],
  );

  // ── Steps ──
  // The shortfall rules are the server's: wait for its figures, then require
  // what it says a principal below the restructurable balance needs.
  const check = restructureSubmitCheck({
    previewStatus: preview.status,
    principal,
    restructure,
    remarks,
    canWriteOff,
    summaryBalance: sourceOutstanding,
  });
  // Every field the user still needs to fix, by field. Next checks the open
  // step and lists its fields; Submit lists them all in one pop-up, as before
  // (`onInvalid` below), and the stepper opens the first step holding one.
  // The source loan counts once its details have loaded and the form shows.
  const missingFields = restructureMissing({
    hasMember: borrowerId !== null,
    hasSourceLoan: sourceLoanId !== null && formVisible,
    hasProduct: productId !== null,
    principalOk: principal > 0 && !principalError,
    termOk: term > 0 && !termError,
    hasFrequency: paymentFrequency !== null,
    rateOk: rate > 0,
    hasRestructureDate: restructureDate !== undefined,
    remarksMissing: check.missing.includes("Remarks"),
  });
  const stepperRef = useRef<FormStepperHandle>(null);
  function validateStep(stepId: string): StepErrors | true {
    const step = RESTRUCTURE_STEPS.find((s) => s.id === stepId);
    return step ? stepErrorsOf(missingFields, step) : true;
  }
  // Next shows the open step's missing fields. Submit (the stepper checks
  // every step and opens the first that fails) shows every missing field.
  function onInvalid(errors: StepErrors, _stepId: string, trigger: StepCheckTrigger) {
    notifyValidation(invalidStepMessages(trigger, errors, missingFields));
  }

  const handleSubmit = async () => {
    if (!submitLock.canStart()) return;
    if (check.wait) {
      notifyInfo(check.wait);
      return;
    }
    const missing = Object.values(missingFields);
    if (missing.length > 0) {
      notifyValidation(missing);
      return;
    }
    if (check.writeOff) {
      toast.error(check.writeOff);
      return;
    }
    if (!restructureDate || !sourceLoanId || !borrowerId || paymentFrequency === null) return;
    submitLock.move("start");
    try {
      // Contract: POST /loans/{loan}/restructure. The frequency field is
      // `frequency` (not `payment_frequency`), and `interest_method` is not
      // accepted — the API snapshots it from the loan product. Keep
      // RESTRUCTURE_SENT_FIELDS (./_lib/restructure-steps) in step with these keys.
      const payload: Record<string, unknown> = {
        borrower_id: borrowerId,
        co_maker_ids: coMakerIds.filter((id): id is number => id !== null),
        loan_product_id: Number(productId),
        principal_amount: principal,
        // Terms the user actually approved in the amortization preview. Omitting
        // these made the API fall back to the loan product's defaults.
        term,
        frequency: paymentFrequency,
        interest_rate: rate,
        start_date: formatDateISO(restructureDate),
        deductions,
        ...(scb > 0 && { scb_amount: scb }),
        account_officer_id: accountOfficer?.id ?? null,
        ...(purpose.trim() && { purpose: purpose.trim() }),
        ...(remarks.trim() && { remarks: remarks.trim() }),
        ...(policyException && {
          policy_exception: true,
          policy_exception_details: policyExceptionDetails.trim() || undefined,
        }),
      };

      const newLoan = await loanService.restructure(sourceLoanId, payload);
      // The restructure exists from here on: what follows never frees the form.
      submitLock.move("success");

      // The source loan's collaterals are already on the new loan: the API
      // copies them as it creates it. Only the ones added on this form are
      // attached, skipping any the new loan already holds, because `attach()`
      // answers 422 for a collateral the loan has.
      const added = selectedCollaterals.filter((s) => !s.carried);
      if (added.length > 0 && newLoan.id) {
        try {
          const held = await collateralService
            .listForLoan(newLoan.id)
            .catch(() => []);
          const alreadyHeld = new Set(held.map((l) => l.id));
          await Promise.all(
            added
              .filter((s) => !alreadyHeld.has(s.collateral.id))
              .map((s) =>
                collateralService.attachToLoan(newLoan.id, s.collateral.id),
              ),
          );
        } catch {
          toast.warning("Restructure created but some collaterals failed to attach.");
        }
      }

      // Forward it for approval. Submitting a restructure application needs only
      // `loans:restructure`, the same permission as this page, so everyone
      // who gets here can. Exactly one outcome is reported.
      const forwarded = await loanService.submit(newLoan.id).then(() => true, () => false);
      if (forwarded) {
        toast.success("Restructure application submitted", {
          description: "Forwarded for approval.",
        });
      } else {
        toast.warning("Restructure created but could not be forwarded for approval. Submit it manually from the loan detail page.");
      }
      router.push(`/loans/${newLoan.id}`);
    } catch (err: unknown) {
      notifyError(err, "We couldn't restructure this loan. Please try again.");
      // A 422 opens the first step holding one of its fields.
      stepperRef.current?.showErrors(serverFieldErrors(err));
    } finally {
      // Frees the form only when the restructure wasn't created.
      submitLock.move("settled");
    }
  };

  // ── Loading state ──
  function onFormSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void handleSubmit();
  }

  if (loadingData) {
    return <PageLoader />;
  }

  // ── Render ────────────────────────────────────────────────────────────────

  return (
    <>
      <PageFill className="pb-10 fit:pb-0">

        {/* Header */}
        <div className="flex items-center gap-4">
          <Button variant="ghost" size="icon-sm" aria-label="Go back" onClick={() => router.back()}>
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          </Button>
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Restructure Loan</h1>
            <p className="text-sm text-muted-foreground">
              Select a member and an active loan to restructure. All fields are pre-filled from the existing loan.
            </p>
          </div>
        </div>

        {/* One step per card. At fit the open step scrolls under the rail;
            Cancel, Back, Next and Submit stay at the foot. */}
        <form noValidate onSubmit={onFormSubmit} className={FIT_CLASSES.section}>
        <FormStepper
          ref={stepperRef}
          steps={RESTRUCTURE_STEPS}
          mode="create"
          validateStep={validateStep}
          onInvalid={onInvalid}
          submitLabel="Submit Restructure Application"
          submitting={submitting}
          // No Next while the picked source loan is still loading.
          nextDisabled={loadingLoanDetail}
          actions={
            formVisible ? (
              <Button variant="outline" onClick={() => router.back()}>
                Cancel
              </Button>
            ) : undefined
          }
        >
        {/* ── Step 1: Source Loan, then the member & co-makers it carries ── */}
        <FormStep id="source">
          {loanShortfall && (
            <IncompleteListNotice
              shown={loanShortfall.shown}
              total={loanShortfall.total}
              noun="loans"
              consequence="Some of this member's loans are missing from the source-loan picker below, so a restructurable loan may not be listed."
            />
          )}

          <div className="grid gap-4 md:grid-cols-2">
              {/* Borrower combobox */}
              <div className="space-y-1.5" data-field="borrower_id">
                <Label>Member</Label>
                <MemberSearchPicker
                  aria-label="Member"
                  value={selectedBorrower}
                  onChange={handleBorrowerChange}
                  canSearch={canListMembers}
                  showCode
                  placeholder={canListMembers ? "Select member…" : "Your role can't view members"}
                />
              </div>

              {/* Active loan combobox */}
              <div className="space-y-1.5" data-field="source_loan_id">
                <Label id="source-loan-label">Active Loan to Restructure</Label>
                {loadingLoans ? (
                  <div className="flex h-8 items-center gap-2 rounded-lg border border-input px-2.5 text-sm text-muted-foreground">
                    <Spinner className="size-4" /> Loading loans…
                  </div>
                ) : (
                  <Popover open={loanOpen} onOpenChange={setLoanOpen}>
                    <PopoverTrigger
                      render={
                        <Button
                          id="source-loan"
                          variant="outline"
                          role="combobox"
                          aria-labelledby="source-loan-label source-loan"
                          disabled={!borrowerId}
                          className="w-full justify-between font-normal"
                        />
                      }
                    >
                      {selectedSourceLoan
                        ? `${loanNumberLabel(selectedSourceLoan)} — Principal Balance ${currencyOrDash((selectedSourceLoan as LoanWithPrincipalBalance).outstanding_principal)}`
                        : borrowerId
                        ? borrowerLoans.length === 0
                          ? "No eligible loans"
                          : "Select loan…"
                        : "Select a member first"}
                      <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                    </PopoverTrigger>
                    <PopoverContent className="w-[--radix-popover-trigger-width] p-0" align="start">
                      <Command>
                        <CommandInput placeholder="Search loan…" />
                        <CommandList>
                          <CommandEmpty>No eligible loans found.</CommandEmpty>
                          <CommandGroup>
                            {borrowerLoans.map((l) => (
                              <CommandItem
                                key={l.id}
                                value={`${loanNumberLabel(l)} ${l.principal_amount}`}
                                onSelect={() => {
                                  setSourceLoanId(l.id === sourceLoanId ? null : l.id);
                                  setLoanOpen(false);
                                }}
                              >
                                <Check
                                  className={cn("mr-2 h-4 w-4", sourceLoanId === l.id ? "opacity-100" : "opacity-0")}
                                />
                                <div className="flex flex-col">
                                  <span className="font-mono text-sm">
                                    {loanNumberLabel(l)}
                                  </span>
                                  <span className="text-xs text-muted-foreground">
                                    {formatCurrency(l.principal_amount)} ·{" "}
                                    <Badge
                                      variant="outline"
                                      className={cn("text-[10px] py-0 px-1", LOAN_STATUS_COLORS[loanDisplayStatus(l)])}
                                    >
                                      {loanRowStatusLabel(l)}
                                    </Badge>
                                  </span>
                                </div>
                              </CommandItem>
                            ))}
                          </CommandGroup>
                        </CommandList>
                      </Command>
                    </PopoverContent>
                  </Popover>
                )}
              </div>
          </div>

          {/* Loading loan detail spinner */}
          {loadingLoanDetail && (
            <div className="flex items-center justify-center py-8">
              <Spinner className="size-6 text-brand-orange" />
              <span className="ml-2 text-sm text-muted-foreground">Loading loan details…</span>
            </div>
          )}

          {/* ── The form (shown after the loan is selected + loaded) ── */}
          {formVisible && (
              <section className="space-y-3" aria-labelledby="restructure-member-title">
                <h3 id="restructure-member-title" className="text-sm font-semibold">Member & Co-Maker</h3>
                {/* The co-maker list grows and scrolls with the step. */}
                <div className={FORM_STEP_GRID.grid}>
                  {/* Borrower (locked) */}
                  <div className="space-y-1.5">
                    <Label>Member</Label>
                    <div className="flex h-8 items-center rounded-lg border border-input bg-muted/40 px-2.5 text-sm">
                      {selectedBorrower?.full_name ?? "—"}
                      <Badge variant="outline" className="ml-2 text-xs">
                        {selectedBorrower?.borrower_code}
                      </Badge>
                    </div>
                  </div>

                  {/* Co-makers */}
                  <div className="space-y-2" data-field="co_maker_ids">
                    <Label>Co-Maker(s)</Label>
                    {coMakerIds.map((cmId, idx) => (
                      <div key={idx} className="flex gap-2">
                        <MemberSearchPicker
                          aria-label={`Co-maker ${idx + 1}`}
                          className="flex-1"
                          value={cmId ? knownMembers[cmId] ?? null : null}
                          onChange={(picked) => {
                            if (picked) setKnownMembers((known) => rememberMembers(known, [picked]));
                            setCoMakerIds((prev) => prev.map((v, i) => (i === idx ? (picked?.id ?? null) : v)));
                          }}
                          canSearch={canListMembers}
                          showCode
                          exclude={[borrowerId, ...coMakerIds.filter((_, i) => i !== idx)]}
                          placeholder={canListMembers ? "Select co-maker (optional)" : "Your role can't view members"}
                        />
                        {coMakerIds.length > 1 && (
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            onClick={() =>
                              setCoMakerIds((prev) => {
                                const next = prev.filter((_, i) => i !== idx);
                                return next.length === 0 ? [null] : next;
                              })
                            }
                          >
                            <X className="h-4 w-4" />
                          </Button>
                        )}
                      </div>
                    ))}
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setCoMakerIds((prev) => [...prev, null])}
                    >
                      <Plus className="mr-1.5 h-4 w-4" />
                      Add Co-Maker
                    </Button>
                  </div>

                  {/* Account Officer */}
                  <div className="space-y-1.5" data-field="account_officer_id">
                    <Label htmlFor="account-officer">Account Officer <span className="text-muted-foreground">(optional)</span></Label>
                    <StaffPicker
                      id="account-officer"
                      value={accountOfficer}
                      onChange={setAccountOfficer}
                      clearable
                    />
                  </div>

                  {/* Purpose */}
                  <div className="space-y-1.5 col-span-full 2xl:col-span-1">
                    <Label>Purpose <span className="text-muted-foreground">(optional)</span></Label>
                    <Textarea
                      name="purpose"
                      placeholder="Loan purpose…"
                      value={purpose}
                      onChange={(e) => setPurpose(e.target.value)}
                      rows={2}
                    />
                  </div>
                </div>
              </section>
          )}
        </FormStep>

        {/* ── Step 2: Loan Product & Terms, with the restructure date ── */}
        <FormStep id="terms">
          {formVisible && (
            <>
                  <div className={FORM_STEP_GRID.grid}>
                    {/* Product */}
                    <div className="space-y-1.5" data-field="loan_product_id">
                      <Label htmlFor="loan-product">Loan Product</Label>
                      <Select
                        value={productId ?? null}
                        onValueChange={(v) => handleProductChange(v)}
                        items={productItems}
                      >
                        <SelectTrigger id="loan-product" className="w-full">
                          <SelectValue placeholder="Select product…" />
                        </SelectTrigger>
                        <SelectContent>
                          {products.map((p) => (
                            <SelectItem key={p.id} value={String(p.id)} disabled={!p.is_active}>
                              {p.name}
                              {!p.is_active && (
                                <span className="text-muted-foreground"> (Inactive)</span>
                              )}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    {/* Loan Amount */}
                    <div className="space-y-1.5">
                      <Label htmlFor="principal-amount">
                        Loan Amount
                        <span className="ml-1 text-xs leading-none text-muted-foreground">(restructurable balance)</span>
                      </Label>
                      <Input
                        id="principal-amount"
                        name="principal_amount"
                        type="number"
                        min="0"
                        step="0.01"
                        placeholder="0.00"
                        value={principalAmount}
                        onChange={(e) => setPrincipalAmount(e.target.value)}
                        aria-describedby={hintBalance !== null ? "principal-hint" : undefined}
                      />
                      {hintBalance !== null && (
                        <p
                          id="principal-hint"
                          className={cn(
                            "text-xs",
                            remarksRequired
                              ? "text-amber-600 dark:text-amber-500"
                              : "text-muted-foreground",
                          )}
                        >
                          {restructurableBalanceHint(shortfallState.showsShortfall, restructure.shortfall, hintBalance)}
                        </p>
                      )}
                    </div>

                    {/* Term */}
                    <div className="space-y-1.5">
                      <Label htmlFor="loan-term">Term ({termUnit})</Label>
                      <Input
                        id="loan-term"
                        name="term"
                        type="number"
                        min="1"
                        placeholder="e.g. 12"
                        value={termValue}
                        onChange={(e) => setTermValue(e.target.value)}
                      />
                    </div>

                    {/* Payment Frequency */}
                    <div className="space-y-1.5" data-field="frequency">
                      <Label htmlFor="payment-frequency">Payment Frequency</Label>
                      <Select
                        value={paymentFrequency ?? null}
                        onValueChange={(v) => setPaymentFrequency(v ?? null)}
                      >
                        <SelectTrigger id="payment-frequency" className="w-full">
                          <SelectValue placeholder="Select frequency…">
                            {(value: string | null) =>
                              value ? PAYMENT_FREQUENCY_LABELS[value] ?? value : "Select frequency…"
                            }
                          </SelectValue>
                        </SelectTrigger>
                        <SelectContent>
                          {PAYMENT_FREQUENCY_OPTIONS.filter(
                            (o) => productFrequencies.length === 0 || productFrequencies.includes(o.value),
                          ).map((o) => (
                            <SelectItem key={o.value} value={o.value}>
                              {o.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    {/* Interest Rate */}
                    <div className="space-y-1.5">
                      <Label htmlFor="interest-rate">Interest Rate (% per {ratePeriodWord(rateFrequency)})</Label>
                      <Input
                        id="interest-rate"
                        name="interest_rate"
                        inputMode="decimal"
                        placeholder="e.g. 2"
                        value={interestRate}
                        onChange={(e) => setInterestRate(sanitizeDecimalInput(e.target.value))}
                      />
                    </div>

                    {/* Interest Type — read-only: the API snapshots it from the product */}
                    <div className="space-y-1.5">
                      <Label htmlFor="interest-type">Interest Type</Label>
                      {/* <output> is labelable, so the read-only value keeps its label */}
                      <output
                        id="interest-type"
                        className="flex h-8 items-center rounded-lg border border-input bg-muted/40 px-2.5 text-sm"
                      >
                        {interestTypeLabel ?? (
                          <span className="text-muted-foreground">Select a product first</span>
                        )}
                      </output>
                      <p className="text-xs text-muted-foreground">Set by loan product</p>
                    </div>

                    {/* SCB Amount */}
                    {selectedProduct?.scb_required && (
                      <div className={cn("space-y-1.5", FORM_STEP_GRID.wide)}>
                        <Label htmlFor="scb-amount">
                          Share Capital Build-Up
                          {selectedProduct.min_scb != null && selectedProduct.max_scb != null && (
                            <span className="ml-1 text-xs leading-none text-muted-foreground">
                              ({formatCurrency(selectedProduct.min_scb)} – {formatCurrency(selectedProduct.max_scb)})
                            </span>
                          )}
                        </Label>
                        <Input
                          id="scb-amount"
                          name="scb_amount"
                          type="number"
                          min={selectedProduct.min_scb ?? 0}
                          max={selectedProduct.max_scb ?? undefined}
                          step="0.01"
                          placeholder="0.00"
                          value={scbAmount}
                          onChange={(e) => setScbAmount(e.target.value)}
                        />
                      </div>
                    )}
                  </div>

              {/* Restructure Date */}
              <section className="space-y-3" aria-labelledby="restructure-date-title">
                <h3 id="restructure-date-title" className="text-sm font-semibold">Restructure Date</h3>
                <div className={FORM_STEP_GRID.grid}>
                  <div className="space-y-1.5" data-field="start_date">
                    <Label>Date Restructured (new release date)</Label>
                    <Popover open={restructureDateOpen} onOpenChange={setRestructureDateOpen}>
                      <PopoverTrigger
                        render={<Button variant="outline" className="w-full justify-start font-normal" />}
                      >
                        <CalendarIcon className="mr-2 h-4 w-4" />
                        {restructureDate ? formatDateObj(restructureDate) : "Pick a date"}
                      </PopoverTrigger>
                      <PopoverContent className="w-auto p-0" align="start">
                        <Calendar
                          mode="single"
                          selected={restructureDate}
                          onSelect={(date) => {
                            setRestructureDate(date);
                            setRestructureDateOpen(false);
                          }}
                        />
                      </PopoverContent>
                    </Popover>
                  </div>
                  {restructureDate && term > 0 && (
                    <div className="space-y-1.5">
                      <Label>Projected Maturity Date</Label>
                      <div className="flex h-8 items-center rounded-lg border border-input bg-muted/40 px-2.5 text-sm text-muted-foreground">
                        {previewMaturity
                          ? formatDateObj(calendarDate(previewMaturity))
                          : "—"}
                      </div>
                    </div>
                  )}
                </div>
              </section>
            </>
          )}
        </FormStep>

        {/* ── Step 3: Collaterals ── */}
        <FormStep id="collaterals">
          {formVisible && (
              <div className="space-y-4" data-field="collaterals">
                <div className="flex flex-row items-start justify-between gap-4">
                  <div className="space-y-1">
                    {(previewCollateral === null || shownSecurityStatus(previewCollateral) !== null) && (
                      <Badge variant="outline" className="text-xs">
                        {previewCollateral ? shownSecurityStatus(previewCollateral) : "—"}
                      </Badge>
                    )}
                    {/* The source loan's security carries over to the replacement
                        rather than being released — say so, because the picker
                        below now shows those same collaterals as held and an
                        operator could otherwise read that as a conflict. */}
                    <p className="text-sm text-muted-foreground">
                      The source loan&rsquo;s collaterals carry over to the
                      replacement loan. Restructuring does not release them.
                    </p>
                    {!canAddCollateral && (
                      <p className="text-sm text-muted-foreground">
                        Adding other collateral needs permission to edit loans
                        and collaterals.
                      </p>
                    )}
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setCollateralPickerOpen(true)}
                    disabled={!borrowerId || !canAddCollateral}
                  >
                    <Plus className="mr-1.5 h-4 w-4" />
                    Manage
                  </Button>
                </div>
                {/* The attached list grows and scrolls with the step. */}
                <div>
                  {selectedCollaterals.length === 0 ? (
                    <p className="text-sm text-muted-foreground">No collaterals attached.</p>
                  ) : (
                    <div className="space-y-2">
                      {selectedCollaterals.map(({ collateral, shown_value, carried }) => (
                        <div
                          key={collateral.id}
                          className="flex items-center justify-between rounded-md border px-3 py-2 text-sm"
                        >
                          <span>{collateral.detail_value ?? collateral.type?.name ?? "Collateral"}</span>
                          <div className="flex items-center gap-2">
                            <span className="font-medium">
                              {shown_value === null ? "—" : formatCurrency(shown_value)}
                            </span>
                            {/* A carried collateral cannot be dropped here: the
                                API copies it onto the new loan regardless. */}
                            {carried ? (
                              <Badge variant="outline" className="text-[10px]">
                                Carries over
                              </Badge>
                            ) : (
                              <Button
                                variant="ghost"
                                size="icon-sm"
                                aria-label="Remove collateral"
                                onClick={() =>
                                  setSelectedCollaterals((prev) =>
                                    prev.filter((c) => c.collateral.id !== collateral.id),
                                  )
                                }
                              >
                                <X className="h-4 w-4" />
                              </Button>
                            )}
                          </div>
                        </div>
                      ))}
                      <div className="flex justify-end pt-1 text-sm font-medium">
                        Total: {currencyOrDash(previewCollateral?.total_value)}
                      </div>
                    </div>
                  )}
                </div>

              {/* Collateral Picker Dialog */}
              <Dialog open={collateralPickerOpen} onOpenChange={setCollateralPickerOpen}>
                <DialogContent className="max-w-lg">
                  <DialogHeader>
                    <DialogTitle>Select Collaterals</DialogTitle>
                  </DialogHeader>
                  <div className="space-y-2 max-h-80 overflow-y-auto">
                    {pickerRows.length === 0 ? (
                      <p className="text-sm text-muted-foreground py-4 text-center">
                        No collaterals found for this member.
                      </p>
                    ) : (
                      pickerRows.map(({ collateral, isSelected, isCarried, isLocked, isValueUnknown }) => (
                        <button
                          key={collateral.id}
                          disabled={
                            isCarried ||
                            (isLocked && !isSelected) ||
                            (isValueUnknown && !isSelected)
                          }
                          onClick={() => {
                            if (isSelected) {
                              setSelectedCollaterals((prev) =>
                                prev.filter((c) => c.collateral.id !== collateral.id),
                              );
                            } else {
                              setSelectedCollaterals((prev) => [
                                ...prev,
                                {
                                  collateral,
                                  shown_value: collateral.effective_value ?? collateral.amount,
                                  carried: false,
                                },
                              ]);
                            }
                          }}
                          className={cn(
                            "flex w-full items-center justify-between rounded-md border px-3 py-2 text-sm transition-colors",
                            isSelected
                              ? "border-brand-orange bg-brand-orange/5"
                              : "hover:bg-muted/50",
                            isCarried && "cursor-not-allowed",
                            isLocked && !isSelected && "opacity-50 cursor-not-allowed",
                            isValueUnknown && !isSelected && "opacity-50 cursor-not-allowed",
                          )}
                        >
                          <div className="flex items-center gap-2">
                            <div
                              className={cn(
                                "h-4 w-4 rounded border flex items-center justify-center",
                                isSelected && "bg-brand-orange border-brand-orange",
                              )}
                            >
                              {isSelected && <Check className="h-3 w-3 text-white" />}
                            </div>
                            <span>{collateral.detail_value ?? collateral.type?.name ?? "Collateral"}</span>
                            {/* Shown even when selected. A collateral carried over
                                from the source loan can ALSO be held by a third
                                active loan, and releasing the new loan is then
                                refused (CollateralPledgeGuard) — so the conflict
                                has to be visible now, not at release. */}
                            {isLocked && (
                              <Badge
                                variant="outline"
                                className="text-[10px]"
                                title={holdersSentence(collateral.lock) ?? undefined}
                              >
                                {lockLabel(collateral.lock) ?? "Locked"}
                              </Badge>
                            )}
                          </div>
                          <span
                            className={
                              isValueUnknown
                                ? "text-amber-700 dark:text-amber-500"
                                : "text-muted-foreground"
                            }
                          >
                            {isValueUnknown
                              ? SHARE_CAPITAL_UNAVAILABLE_LABEL
                              : formatCurrency(collateral.effective_value ?? collateral.amount)}
                          </span>
                        </button>
                      ))
                    )}
                  </div>
                </DialogContent>
              </Dialog>
              </div>
          )}
        </FormStep>

        {/* ── Step 4: Deductions ── */}
        <FormStep id="deductions">
          {formVisible && (
              // A restructure pays nothing out, so the step shows what is
              // collected from the member and what is paid out.
              <div className="space-y-4" data-field="deductions">
                  <div className={FORM_STEP_GRID.grid}>
                    {/* Processing Fee */}
                    <div className="space-y-1.5">
                      <Label>Processing Fee (%)</Label>
                      <div className="flex gap-2">
                        <Input
                          inputMode="decimal"
                          value={editingFeeRate === "processing" ? processingFeeRate : processingFeeRate}
                          onChange={(e) => {
                            setEditingFeeRate("processing");
                            setProcessingFeeRate(sanitizeDecimalInput(e.target.value));
                          }}
                          onBlur={() => setEditingFeeRate(null)}
                          // Enter does nothing here, as before, never Next.
                          onKeyDown={(e) => { if (e.key === "Enter") e.preventDefault(); }}
                          className="w-24"
                        />
                        <div className="flex h-8 flex-1 items-center rounded-lg border border-input bg-muted/40 px-2.5 text-sm text-muted-foreground">
                          {currencyOrDash(
                            previewDeductionAmount(previewDeductions?.items, deductions, processingFeeInput),
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Service Fee */}
                    <div className="space-y-1.5">
                      <Label>Service Fee (%)</Label>
                      <div className="flex gap-2">
                        <Input
                          inputMode="decimal"
                          value={serviceFeeRate}
                          onChange={(e) => {
                            setEditingFeeRate("service");
                            setServiceFeeRate(sanitizeDecimalInput(e.target.value));
                          }}
                          onBlur={() => setEditingFeeRate(null)}
                          onKeyDown={(e) => { if (e.key === "Enter") e.preventDefault(); }}
                          className="w-24"
                        />
                        <div className="flex h-8 flex-1 items-center rounded-lg border border-input bg-muted/40 px-2.5 text-sm text-muted-foreground">
                          {currencyOrDash(
                            previewDeductionAmount(previewDeductions?.items, deductions, serviceFeeInput),
                          )}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Other deductions */}
                  <div className="space-y-2">
                    <Label>Other Deductions</Label>
                    {otherDeductions.map((d, idx) => (
                      <div key={idx} className="flex gap-2">
                        <Input
                          placeholder="Label"
                          value={d.name}
                          onChange={(e) =>
                            setOtherDeductions((prev) =>
                              prev.map((x, i) => (i === idx ? { ...x, name: e.target.value } : x)),
                            )
                          }
                          className="flex-1"
                        />
                        <Input
                          type="number"
                          min="0"
                          step="0.01"
                          placeholder="0.00"
                          value={d.amount}
                          onChange={(e) =>
                            setOtherDeductions((prev) =>
                              prev.map((x, i) => (i === idx ? { ...x, amount: e.target.value } : x)),
                            )
                          }
                          className="w-32"
                        />
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          onClick={() =>
                            setOtherDeductions((prev) => prev.filter((_, i) => i !== idx))
                          }
                        >
                          <X className="h-4 w-4" />
                        </Button>
                      </div>
                    ))}
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setOtherDeductions((prev) => [...prev, { name: "", amount: "" }])}
                    >
                      <Plus className="mr-1.5 h-4 w-4" />
                      Add Deduction
                    </Button>
                  </div>

                  <Separator />

                  {/* Configured fees the release would add for this loan, from the server */}
                  {previewDeductions && previewDeductions.configured_fees.length > 0 && (
                    <div className="space-y-1 text-sm">
                      {previewDeductions.configured_fees.map((f) => (
                        <div key={f.fee_id} className="flex justify-between">
                          <span className="text-muted-foreground">{f.name}</span>
                          <span>{formatCurrency(f.amount)}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Totals — the server's; a dash until it has sent them */}
                  <div
                    className="space-y-1 text-sm"
                    aria-live="polite"
                    aria-busy={preview.status === "loading"}
                  >
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Loan Amount</span>
                      <span>{formatCurrency(principal)}</span>
                    </div>
                    <div className="flex justify-between text-red-600 dark:text-red-400">
                      <span>Total Deductions</span>
                      <span>
                        {previewDeductions?.total_deductions == null
                          ? "—"
                          : formatDeduction(previewDeductions.total_deductions)}
                      </span>
                    </div>
                    <Separator />
                    {proceedsFigures(true, {
                      totalDeductions: previewDeductions?.total_deductions ?? null,
                      netProceeds: null,
                      restructure: previewRestructure,
                    }, { collectedLabel: COLLECTED_BEFORE_INSURANCE }).map((figure) => (
                      <div key={figure.label} className="flex justify-between font-semibold">
                        <span>{figure.label}</span>
                        <span>{currencyOrDash(figure.amount)}</span>
                      </div>
                    ))}
                  </div>
                  {previewDeductions?.error && (
                    <p role="alert" className="flex items-center gap-1.5 text-sm text-destructive">
                      <AlertCircle className="size-4 shrink-0" aria-hidden="true" />
                      {previewDeductions.error}
                    </p>
                  )}
                  {preview.status === "error" && (
                    <div role="alert" className="flex flex-wrap items-center gap-2 text-sm">
                      <p className="flex items-center gap-1.5 text-destructive">
                        <AlertCircle className="size-4 shrink-0" aria-hidden="true" />
                        We couldn&rsquo;t load the preview.
                      </p>
                      <span className="text-xs text-muted-foreground">{previewError}</span>
                      <Button type="button" variant="outline" size="sm" onClick={retryPreview}>
                        <RefreshCw className="mr-2 size-4" />
                        Retry
                      </Button>
                    </div>
                  )}
              </div>
          )}
        </FormStep>

        {/* ── Step 5: Remarks & Policy Exception, then the server's schedule ── */}
        <FormStep id="remarks" className="fit:flex fit:h-full fit:flex-col">
          {formVisible && (
            // The remarks beside the schedule from xl, so the step fits. At
            // fit the schedule takes the step's remaining height.
            <div className="grid items-start gap-6 xl:grid-cols-2 fit:min-h-0 fit:flex-1 fit:grid-rows-[auto_minmax(0,1fr)] xl:fit:grid-rows-[minmax(0,1fr)]">
              <div className="space-y-4 xl:fit:max-h-full xl:fit:overflow-y-auto xl:fit:p-px">
                  {shortfallState.showsShortfall && (
                    <div className="flex items-start gap-3 rounded-lg border border-amber-300 bg-amber-50/50 p-3 text-sm dark:border-amber-700 dark:bg-amber-900/10">
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                      <p>
                        The new principal is {currencyOrDash(restructure.shortfall)}{" "}
                        below this loan&rsquo;s restructurable balance of{" "}
                        {currencyOrDash(hintBalance)}. The difference is written off, so a
                        reason is required.
                      </p>
                    </div>
                  )}
                  {shortfallState.blockedByWriteOff && (
                    <div
                      role="alert"
                      className="flex items-start gap-3 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm"
                    >
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-destructive" aria-hidden="true" />
                      <p>{writeOffNotice(restructure, sourceOutstanding)}</p>
                    </div>
                  )}

                  <div className="space-y-1.5">
                    <Label htmlFor="remarks">
                      Remarks{" "}
                      {remarksRequired ? (
                        <span className="text-destructive">*</span>
                      ) : (
                        <span className="text-muted-foreground">(optional)</span>
                      )}
                    </Label>
                    <Textarea
                      id="remarks"
                      name="remarks"
                      placeholder={
                        remarksRequired
                          ? "Explain why the restructured principal is below the outstanding balance…"
                          : "Notes about this restructure…"
                      }
                      value={remarks}
                      onChange={(e) => setRemarks(e.target.value)}
                      rows={3}
                      required={remarksRequired}
                      aria-invalid={remarksRequired && !remarks.trim()}
                    />
                  </div>

                  <Separator />

                  <div className="flex items-start gap-3" data-field="policy_exception">
                    <Checkbox
                      id="policy-exception"
                      checked={policyException}
                      onCheckedChange={(checked) => {
                        setPolicyException(checked === true);
                        if (!checked) setPolicyExceptionDetails("");
                      }}
                    />
                    <div>
                      <Label htmlFor="policy-exception" className="cursor-pointer font-medium">
                        Policy Exception
                      </Label>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        Check this if the restructure requires policy exception approval (full BOD
                        review)
                      </p>
                    </div>
                  </div>

                  {policyException && (
                    <div className="space-y-1.5 rounded-lg border border-amber-300 bg-amber-50/50 p-4 dark:border-amber-700 dark:bg-amber-900/10">
                      <Label htmlFor="policy-exception-details">Policy Exception Details</Label>
                      <Textarea
                        id="policy-exception-details"
                        name="policy_exception_details"
                        placeholder="Describe why this restructure requires a policy exception…"
                        value={policyExceptionDetails}
                        onChange={(e) => setPolicyExceptionDetails(e.target.value)}
                        rows={3}
                      />
                    </div>
                  )}
              </div>

              {/* Amortization Preview — the server's schedule for these terms;
                  it scrolls inside its own box, as before. */}
              {amortization && amortization.rows.length > 0 && (
                <section className="flex flex-col gap-3 fit:h-full fit:min-h-0" aria-labelledby="restructure-schedule-title">
                  <h3 id="restructure-schedule-title" className="text-sm font-semibold">
                      Amortization Preview
                      <span className="ml-2 text-sm font-normal text-muted-foreground">
                        ({amortization.rows.length} periods)
                      </span>
                  </h3>
                    <ScrollBox always className="max-h-64 rounded-md border fit:max-h-none">
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead className="w-12">#</TableHead>
                            <TableHead>Due Date</TableHead>
                            <TableHead className="text-right">Principal</TableHead>
                            <TableHead className="text-right">Interest</TableHead>
                            {scb > 0 && <TableHead className="text-right">SCB</TableHead>}
                            <TableHead className="text-right">Total</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {amortization.rows.map((row) => (
                            <TableRow key={row.period_number}>
                              <TableCell className="text-muted-foreground">{row.period_number}</TableCell>
                              <TableCell>{formatDateObj(calendarDate(row.due_date))}</TableCell>
                              <TableCell className="text-right">{formatCurrency(row.principal_due)}</TableCell>
                              <TableCell className="text-right">{formatCurrency(row.interest_due)}</TableCell>
                              {scb > 0 && <TableCell className="text-right">{formatCurrency(row.share_capital_build_up)}</TableCell>}
                              <TableCell className="text-right font-medium">{formatCurrency(row.total_payment)}</TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                        <TableFooter>
                          <TableRow>
                            {/* Two cells, not one spanning both: a pinned cell
                                spanning columns can sit off its columns. */}
                            <TableCell className="font-semibold">Total</TableCell>
                            <TableCell />
                            <TableCell className="text-right font-semibold">{formatCurrency(amortization.totals.principal_due)}</TableCell>
                            <TableCell className="text-right font-semibold">{formatCurrency(amortization.totals.interest_due)}</TableCell>
                            {scb > 0 && <TableCell className="text-right font-semibold">{formatCurrency(amortization.totals.share_capital_build_up)}</TableCell>}
                            <TableCell className="text-right font-semibold">{formatCurrency(amortization.totals.total_payment)}</TableCell>
                          </TableRow>
                        </TableFooter>
                      </Table>
                    </ScrollBox>
                </section>
              )}
            </div>
          )}
        </FormStep>
        </FormStepper>
        </form>

      </PageFill>
    </>
  );
}

export default function RestructureLoanPage() {
  return (
    <Suspense fallback={<PageLoader />}>
      <RouteGuard permission="loans:restructure" pageName="Restructure Loan">
        {/* The loan being restructured is read under `loans:view`. */}
        <RouteGuard permission="loans:view" pageName="Restructure Loan">
          <RestructureLoanInner />
        </RouteGuard>
      </RouteGuard>
    </Suspense>
  );
}
