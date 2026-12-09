"use client";

import { useState, useMemo, useEffect, useRef, Suspense, type FormEvent } from "react";
import { RouteGuard } from "@/components/common";
import { PageFill, PageLoader, ScrollBox } from "@/components/common/page-fill";
import { FIT_CLASSES } from "@/lib/page-fill";
import { FormStep, FormStepper, type FormStepperHandle } from "@/components/common/form-stepper";
import { FORM_STEP_GRID, stepErrorsOf, type StepCheckTrigger, type StepErrors } from "@/lib/form-stepper";
import { canStartSubmit, nextSubmitPhase, type SubmitPhase, type SubmitPhaseEvent } from "@/lib/submit-phase";
import { useSubmitGuard } from "@/hooks/use-submit-guard";
import { MissingAccessNotice } from "./_components/missing-access-notice";
import { missingAccessPlacement, missingLoanFormAccess } from "./_lib/missing-access";
import { StaffPicker } from "@/components/common/staff-picker";
import {
  collateralLock,
  holdersSentence,
  isLocked as isCollateralLocked,
  lockLabel,
} from "@/lib/collateral-lock";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { notifyValidation } from "@/lib/notify";
import { AlertCircle, ArrowLeft, CalendarIcon, Info, Plus, RefreshCw, X, FileText, ShieldCheck, Trash2 } from "lucide-react";
import { Spinner } from "@/components/ui/spinner";
import {
  collateralService,
  collateralTypeService,
  documentService,
  loanProductService,
  loanService,
} from "@/services";
import { api } from "@/lib/api-client";
import { getErrorMessage, httpStatusOf } from "@/lib/api-error";
import { completeRows } from "@/lib/paginate";
import { usePermission } from "@/hooks";
import {
  SHARE_CAPITAL_UNAVAILABLE_LABEL,
  getShareCapitalBalance,
} from "@/utils/share-capital";
import {
  collateralValue,
  type CollateralValueRow,
} from "@/utils/collateral-value";
import type {
  CollateralType,
  Loan,
  LoanApprovalEditState,
  StaffMember,
} from "@/types";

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
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { cn } from "@/lib/utils";
import { calendarDate, formatCurrency, formatDateISO, formatDateObj, formatRate, todayDate } from "@/lib/format";
import { currencyOrDash } from "@/lib/report-format";
import {
  decimalInputValue,
  PESO_DECIMALS,
  sanitizeDecimalInput,
} from "@/lib/percent";
import { ratePeriodWord, readTermUnit, termUnitNoun } from "@/lib/loan-terms";
import { editedAccountOfficer } from "@/lib/loan-account-officer";
import {
  applicationDeductions,
  feePercent,
  productDeductionFields,
  storedDeductionFields,
  storedDeductionInputs,
} from "@/lib/loan-application-deductions";
import {
  PROCESSING_FEE_LABEL,
  SERVICE_FEE_LABEL,
  readRestructurePreview,
  restructurableBalanceHint,
  restructureShortfallState,
  type LoanDeduction,
} from "@/lib/loan-restructure";

import type { LoanProduct } from "@/types/loan";
import {
  PAYMENT_FREQUENCY_OPTIONS,
  PAYMENT_FREQUENCY_LABELS,
} from "@/constants";
import { parseEditLoanId } from "./_lib/edit-loan-id";
import {
  approvalEditHeaderNote,
  approvalEditPayload,
  approvalEditSavedMessage,
  isApprovalEdit,
  loanFormSave,
  loanTermsBasis,
  saveApprovalEdit,
} from "./_lib/approval-edit-save";
import { approvalCardHref, readApprovalEditState } from "@/app/(app)/loans/[id]/_lib/approval-edit";
import { EDIT_LOAN_TITLE } from "@/lib/page-titles";
import {
  attachedCollateralRows,
  canChangeCollaterals,
  collateralSaveBlock,
  editCollateralLoad,
  statedAttachedCollaterals,
  tracksEditCollaterals,
  type EditCollateralResult,
  type SelectedCollateral,
} from "./_lib/edit-collaterals";
import { loanMemberOptions, memberPicker } from "./_lib/member-picker";
import { MemberSearchPicker } from "@/components/common/member-search-picker";
import { rememberMembers, type MemberOption } from "@/hooks/use-member-search";
import {
  formInterestMethod,
  interestMethodLabel,
  loanPreviewRequest,
  previewDeductionAmount,
  previewFailureText,
  shownCollateralTotal,
  shownSecurityStatus,
  showsShortBy,
} from "./_lib/loan-preview";
import { SHARE_CAPITAL_VALUE_HIDDEN } from "@/app/(app)/loans/[id]/_lib/collateral-display";
import { useLoanPreview } from "./_hooks/use-loan-preview";

/**
 * A fee's label with its rate in smaller type. Each part keeps the label's own
 * line height (Tailwind's `text-xs` would set 16 px), so the label is as tall
 * as the date labels and the fee boxes line up with the date boxes.
 */
const FEE_LABEL_CLASS = "flex items-center gap-0.5 *:leading-none";
import { saveLoanEdit } from "./_lib/save-loan-edit";
import {
  amountInputValue,
  principalRangeError,
  REMARKS_SAVED_HINT,
  remarksRefusal,
  remarksRequired,
  restructureEditFields,
  restructureEditSourceId,
  scbRuleError,
} from "./_lib/restructure-edit";
import { COLLECTED_BEFORE_INSURANCE, proceedsFigures } from "@/lib/restructure-proceeds";
import { formatProductRangeMessage } from "./_lib/product-range-message";
import { invalidStepMessages, loanFormMissing, loanFormSteps, serverFieldErrors } from "./_lib/loan-form-steps";

// ── Helpers ──

/**
 * A 403 from a list this form only reads for reference. The edit mode below is
 * open to `loans:update`, which `loan_processor` holds without
 * `collaterals:view`. Those reads are skipped for a user without the
 * permission, so a 403 here means it was withdrawn since sign-in. Expected,
 * and nothing a retry fixes, so it is not announced; any other failure is.
 */
function isRoleWithoutAccess(err: unknown): boolean {
  return httpStatusOf(err) === 403;
}

// ── Main Page Component ──
//
// This page handles both **create** and **edit** for a loan application.
// Edit mode is triggered by `?edit={loanId}` — the Edit Loan Application
// button on `/loans/[id]` links here instead of opening an inline dialog
// so the Loan Processor gets the full form (product, term, frequency,
// interest type, policy exception, etc.) after a send-back, matching the
// New Loan experience exactly.

function NewLoanApplicationInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const editLoanId = parseEditLoanId(searchParams.get("edit"));
  const isEditMode = editLoanId !== null;
  // The Chairman/Chairwoman's edit at their approval step (`?approval=1`):
  // saved through PATCH /loans/{id}/approval-edit, which may also change the
  // term and frequency. The member, product and policy exception stay fixed.
  const inApproval = isApprovalEdit(editLoanId, searchParams.get("approval"));
  // Lists this form reads under other modules' permissions, which neither
  // `loans:create` nor `loans:update` implies. Without one, that list is not
  // asked for and stays empty, as it would with nothing in it.
  const { can } = usePermission();
  const canListMembers = can("borrowers:view");
  // The approval edit sends co-makers only for a role that can pick members,
  // so without that their rows are shown as they are, with nothing to add or
  // remove.
  const coMakersLocked = inApproval && !canListMembers;
  const canListProducts = can("loans:view");
  const canListCollaterals = can("collaterals:view");
  // Changing a loan's collaterals. Edit mode states them on the loan update,
  // which the server refuses outright without this.
  const canUpdateCollaterals = can("collaterals:update");
  const canReadShareCapital = can("share_capital:view");
  // The restructure preview, which states a restructure's restructurable
  // balance, is open to loans:restructure only.
  const canRestructure = can("loans:restructure");
  const canWriteOff = can("loans:write_off");
  const missingAccess = useMemo(
    () =>
      missingLoanFormAccess(
        {
          members: canListMembers,
          products: canListProducts,
          collaterals: canListCollaterals,
          shareCapital: canReadShareCapital,
        },
        { editing: isEditMode },
      ),
    [canListMembers, canListProducts, canListCollaterals, canReadShareCapital, isEditMode],
  );
  // The approval edit keeps nothing above its form (it fits at 1024x640): the
  // member gap reads beside the co-maker pickers instead.
  const accessPlacement = missingAccessPlacement(missingAccess, inApproval);
  // ── API Data ──
  // The members this form has picked or the loan being edited names, so their
  // names show whatever the pickers' searches have moved on to.
  const [knownMembers, setKnownMembers] = useState<Record<number, MemberOption>>({});
  const [products, setProducts] = useState<LoanProduct[]>([]);
  const [loadingData, setLoadingData] = useState(true);
  // One save at a time, and none after a save succeeded (14zfbg0fydb). The
  // ref answers a second click before the next render; the state shows it.
  const [submitPhase, setSubmitPhase] = useState<SubmitPhase>("idle");
  const submitPhaseRef = useRef<SubmitPhase>("idle");
  const moveSubmitPhase = (event: SubmitPhaseEvent) => {
    submitPhaseRef.current = nextSubmitPhase(submitPhaseRef.current, event);
    setSubmitPhase(submitPhaseRef.current);
  };
  // The create's idempotency key, one per attempt: a retry after a lost answer
  // or a 5xx sends the same key, so the server hands back the loan it already
  // made; any answer from the server ends the key.
  const createAttempts = useSubmitGuard();
  const [existingLoan, setExistingLoan] = useState<Loan | null>(null);
  // The approval edit's state as the form opened: the step and the version
  // the save sends back.
  const [approvalEdit, setApprovalEdit] = useState<LoanApprovalEditState | null>(null);
  // A restructure's remarks. The server asks for them (422 on `remarks`) when
  // the edit moves its principal below the outstanding balance; its message is
  // kept here and the field turns required.
  const [restructureRemarks, setRestructureRemarks] = useState("");
  const [remarksRequiredMessage, setRemarksRequiredMessage] = useState<string | null>(null);

  // ── Borrower & Co-Maker State ──
  const [borrowerId, setBorrowerId] = useState<number | null>(null);
  const [coMakerIds, setCoMakerIds] = useState<(number | null)[]>([null]);
  const [accountOfficer, setAccountOfficer] = useState<StaffMember | null>(null);
  const [purpose, setPurpose] = useState("");

  // ── Loan Product & Terms State ──
  const [productId, setProductId] = useState<string | null>(null);
  const [principalAmount, setPrincipalAmount] = useState<string>("");
  const [termValue, setTermValue] = useState<string>("");
  const [paymentFrequency, setPaymentFrequency] = useState<string | null>(null);
  const [interestRate, setInterestRate] = useState<string>("");
  // Share Capital Build-Up amount (only required when the selected
  // product has scb_required === true; must fall within product min/max)
  const [scbAmount, setScbAmount] = useState<string>("");

  // ── Collaterals State ──
  // Collaterals already persisted to mock storage and registered against
  // the chosen borrower. Re-fetched whenever the borrower changes.
  const [availableCollaterals, setAvailableCollaterals] = useState<
    CollateralValueRow[]
  >([]);
  const [collateralTypes, setCollateralTypes] = useState<CollateralType[]>([]);
  // Collaterals the user has chosen to attach to THIS loan, each with the
  // server figure the row shows. The server sets the value the loan holds
  // each at when it attaches it; the form never sends one.
  const [selectedCollaterals, setSelectedCollaterals] = useState<
    SelectedCollateral[]
  >([]);
  const [collateralPickerOpen, setCollateralPickerOpen] = useState(false);

  // ── Policy Exception State ──
  const [policyException, setPolicyException] = useState(false);
  const [policyExceptionDetails, setPolicyExceptionDetails] = useState("");
  const [policyExceptionLetter, setPolicyExceptionLetter] = useState<File | null>(null);

  // ── Combobox Open State ──

  // ── Dates State ──
  const [releaseDate, setReleaseDate] = useState<Date | undefined>(todayDate);
  const [releaseDateOpen, setReleaseDateOpen] = useState(false);

  // ── Deductions State ──
  // Fee rates are editable percentages constrained to the selected product's
  // min/max range. The peso amounts are the server's (`POST /loans/preview`).
  const [processingFeeRate, setProcessingFeeRate] = useState<string>("");
  const [serviceFeeRate, setServiceFeeRate] = useState<string>("");
  const [editingFeeRate, setEditingFeeRate] = useState<"processing" | "service" | null>(null);
  const [otherDeductions, setOtherDeductions] = useState<{ name: string; amount: string }[]>([]);
  // Deductions the form shows but does not edit — the product's notarial fee,
  // or one stored on the loan being edited — sent back unchanged.
  const [carriedDeductions, setCarriedDeductions] = useState<LoanDeduction[]>([]);

  // ── Fetch products — and the loan when editing ──
  useEffect(() => {
    // Set by the cleanup, so Strict Mode's discarded first mount (or a real
    // unmount) neither writes state nor toasts.
    let cancelled = false;
    async function fetchData() {
      setLoadingData(true);

      const [productsResult, loanResult, approvalResult] =
        await Promise.allSettled([
          canListProducts ? loanProductService.listAll().then(completeRows) : [],
          editLoanId ? loanService.detail(editLoanId) : Promise.resolve(null),
          inApproval && editLoanId ? loanService.approvalEditState(editLoanId) : Promise.resolve(null),
        ]);
      if (cancelled) return;

      // The approval edit opens only on the server's yes, and returns to the
      // approval card in words otherwise.
      if (inApproval && editLoanId) {
        const state = approvalResult.status === "fulfilled" ? readApprovalEditState(approvalResult.value) : null;
        if (!state?.can_edit) {
          toast.error(state?.reason ?? "You can't edit this loan at its approval step right now.");
          router.push(approvalCardHref(editLoanId));
          return;
        }
        setApprovalEdit(state);
      }

      if (productsResult.status === "fulfilled") {
        setProducts(productsResult.value);
      } else {
        toast.error("We couldn't load loan products. Please try again.");
      }

      // Hydrate form state from the loan being edited. Runs after products
      // are loaded so the product-change handler (if used) has them, but
      // we set fields directly to avoid clobbering fee ranges the user may
      // have already tuned on this specific loan.
      if (editLoanId) {
        if (loanResult.status === "fulfilled" && loanResult.value) {
          const loan = loanResult.value;
          setExistingLoan(loan);
          const borrowerIdVal = loan.borrower?.id ?? loan.borrower_id ?? null;
          if (borrowerIdVal) setBorrowerId(Number(borrowerIdVal));
          setKnownMembers((known) => rememberMembers(known, loanMemberOptions(loan)));
          const coMakerIdList: number[] = Array.isArray(loan.co_makers)
            ? loan.co_makers.map((c) => c.borrower_id).filter((id): id is number => typeof id === "number")
            : [];
          setCoMakerIds(coMakerIdList.length > 0 ? coMakerIdList : [null]);
          if (loan.account_officer) setAccountOfficer(loan.account_officer);
          setPurpose(loan.purpose ?? "");
          const productIdVal = loan.loan_product?.id ?? loan.loan_product_id ?? null;
          if (productIdVal) setProductId(String(productIdVal));
          setPrincipalAmount(String(loan.principal_amount ?? ""));
          setTermValue(String(loan.term ?? loan.term_months ?? ""));
          setPaymentFrequency(String(loan.frequency ?? loan.payment_frequency ?? "monthly"));
          setInterestRate(decimalInputValue(loan.interest_rate));
          setScbAmount(loan.scb_amount != null ? String(loan.scb_amount) : "");
          if (loan.start_date) setReleaseDate(calendarDate(loan.start_date));
          if (loan.policy_exception) {
            setPolicyException(true);
            setPolicyExceptionDetails(loan.policy_exception_details ?? "");
          }
          // Fees as saved on this loan, not as its product has them today. The
          // product is only the starting point for a loan with none stored.
          const loanProduct = productsResult.status === "fulfilled"
            ? productsResult.value.find((p) => p.id === Number(productIdVal))
            : undefined;
          const deductionFields =
            storedDeductionFields(loan.deductions) ??
            (loanProduct ? productDeductionFields(loanProduct) : null);
          if (deductionFields) {
            setProcessingFeeRate(deductionFields.processingFeeRate);
            setServiceFeeRate(deductionFields.serviceFeeRate);
            setOtherDeductions(deductionFields.otherDeductions);
            setCarriedDeductions(deductionFields.carried);
          }
        } else {
          toast.error("We couldn't load this loan. Redirecting…");
          router.push(`/loans/${editLoanId}`);
        }
      }

      setLoadingData(false);
    }
    fetchData();
    return () => {
      cancelled = true;
    };
    // Re-fetch if user switches between create and edit in the same tab
  }, [editLoanId, inApproval, router, canListProducts]);

  // ── Collateral types: load once on mount ──
  useEffect(() => {
    if (!canListCollaterals) return;
    let cancelled = false;
    collateralTypeService
      .listAll()
      .then(completeRows)
      .then((rows) => {
        if (!cancelled) setCollateralTypes(rows);
      })
      .catch((err) => {
        // Non-blocking, but not silent: without types a share-capital
        // collateral is valued at its recorded amount instead of the member's
        // balance.
        if (!cancelled && !isRoleWithoutAccess(err)) {
          toast.error("We couldn't load the collateral types, so collateral values may be wrong. Please reload before attaching collateral.");
        }
      });
    return () => {
      cancelled = true;
    };
  }, [canListCollaterals]);

  // ── Available collaterals: rebuild whenever the borrower changes ──
  // Filters out collaterals already locked to a different active loan
  // (in edit mode the loan being edited is excluded from the lock).
  useEffect(() => {
    if (borrowerId == null || !canListCollaterals) {
      setAvailableCollaterals([]);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        // One request today. `active_loans` on each row is the server's answer
        // to "is this already pledged", across the whole active loan book — no
        // loan list to page and no per-loan attachment fan-out to bound.
        // Drained so a paginated `/collaterals` cannot hand the picker page 1
        // as the member's whole set.
        const collateralRows = completeRows(
          await collateralService.listAll({ borrower_id: borrowerId }),
        );
        const typeById = new Map(collateralTypes.map((t) => [t.id, t]));
        const needsScBalance = collateralRows.some(
          (c) =>
            typeById.get(c.collateral_type_id)?.source === "share_capital",
        );
        const scBalance = needsScBalance
          ? await getShareCapitalBalance(borrowerId, canReadShareCapital)
          : null;
        const enriched: CollateralValueRow[] = collateralRows.map((c) => {
          const t = typeById.get(c.collateral_type_id);
          return {
            ...c,
            type: t,
            // In edit mode the loan being edited is not a conflict with itself —
            // the user must be able to keep the security it already holds.
            lock: collateralLock(c, { exceptLoanId: editLoanId }),
            // `value_unknown` when this is a share-capital collateral whose
            // balance could not be read. The server refuses to value such a
            // row for this role (a 422 on the preview), so the picker refuses
            // it below rather than offering a row the form can't price.
            ...collateralValue(c, t, scBalance),
          };
        });
        if (!cancelled) setAvailableCollaterals(enriched);
      } catch (err) {
        if (cancelled) return;
        setAvailableCollaterals([]);
        if (!isRoleWithoutAccess(err)) {
          toast.error("We couldn't load this member's collaterals. Please try again.");
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [borrowerId, collateralTypes, editLoanId, canListCollaterals, canReadShareCapital]);

  // ── Edit mode: the loan's attached collaterals ──
  // Read on their own, not after the collateral types and the member's
  // collaterals: waiting on those left a loan whose member has none
  // registered, or whose list was slow or failed, with no collaterals on the
  // form, and saving then detached them all. Save waits for this read
  // (`collateralSaveBlock`), because the save states the loan's collaterals
  // from it.
  const tracksCollaterals = tracksEditCollaterals(isEditMode, canListCollaterals);
  const [collateralReload, setCollateralReload] = useState(0);
  const [collateralResult, setCollateralResult] = useState<EditCollateralResult | null>(null);
  useEffect(() => {
    if (!editLoanId || !canListCollaterals) return;
    const request = `${editLoanId}:${collateralReload}`;
    let cancelled = false;
    collateralService
      .listForLoan(editLoanId)
      .then((links) => {
        if (cancelled) return;
        const attached = attachedCollateralRows(links, editLoanId);
        setSelectedCollaterals(attached);
        setCollateralResult({ request, attached, error: null });
      })
      .catch((err) => {
        if (cancelled) return;
        setCollateralResult({
          request,
          attached: null,
          error: getErrorMessage(err, "Please try again."),
        });
      });
    return () => {
      cancelled = true;
    };
  }, [editLoanId, canListCollaterals, collateralReload]);
  const collateralLoad = tracksCollaterals
    ? editCollateralLoad(collateralResult, `${editLoanId}:${collateralReload}`)
    : null;
  const collateralBlock = collateralSaveBlock(collateralLoad);
  // In edit mode the collaterals can be changed once the loan's are known, and
  // only by a role that may change them; otherwise the save never states them.
  const canEditCollaterals = canChangeCollaterals(isEditMode, collateralLoad, canUpdateCollaterals);
  const attachedCollaterals = statedAttachedCollaterals(
    isEditMode,
    collateralLoad,
    canUpdateCollaterals,
    collateralResult,
  );

  // ── Derived ──
  const selectedBorrower = borrowerId !== null ? knownMembers[borrowerId] ?? null : null;
  const member = memberPicker(
    isEditMode,
    selectedBorrower?.full_name ?? null,
    existingLoan?.borrower?.full_name ?? existingLoan?.borrower?.name ?? null,
  );
  const selectedProduct = useMemo(
    () => (productId ? products.find((p) => p.id === Number(productId)) ?? null : null),
    [productId, products]
  );

  // Frequencies allowed by the selected product (empty = no product selected = all)
  const productFrequencies = useMemo<string[]>(() => {
    if (!selectedProduct) return [];
    const ap = selectedProduct as unknown as Record<string, unknown>;
    const raw = ap.frequencies ?? ap.frequency ?? selectedProduct.payment_frequency;
    if (Array.isArray(raw)) return raw as string[];
    return raw ? [String(raw)] : [];
  }, [selectedProduct]);

  // `term` is a length in the loan's unit — months unless it says days — and
  // the rate is quoted per the loan's rate period: an edit's own, copied from
  // its product when it was made, else the product's.
  const termsBasis = useMemo(
    () => loanTermsBasis(isEditMode ? existingLoan : null, selectedProduct),
    [isEditMode, existingLoan, selectedProduct],
  );
  const termUnit = termsBasis.termUnit;
  const rateFrequency = termsBasis.rateFrequency;
  // On the approval edit, a term or rate whose product range is now in other
  // terms stays as it is (the server refuses a change in the same words).
  const termLocked = inApproval && termsBasis.termUnitMoved !== null;
  const rateLocked = inApproval && termsBasis.ratePeriodMoved !== null;
  const principal = parseFloat(principalAmount) || 0;
  const term = parseInt(termValue) || 0;
  const rate = parseFloat(interestRate) || 0;
  const scb = parseFloat(scbAmount) || 0;

  // A restructure edited here (one sent back for approval is): the server
  // exempts it from the product's minimum and build-up range, and it carries
  // remarks of its own.
  const isRestructureEdit = isEditMode && existingLoan?.is_restructure === true;
  // A restructure's source loan, named by the form's one preview beside the
  // edited loan (needs loans:restructure).
  const restructureSourceId = restructureEditSourceId({
    isRestructureEdit,
    sourceLoanId: existingLoan?.source_loan_id,
    canRestructure,
  });
  const storedPrincipal =
    isRestructureEdit && existingLoan?.principal_amount != null ? Number(existingLoan.principal_amount) : null;
  // Asked for by the server, and only while the principal differs from the
  // stored one (the server keeps the stored remarks otherwise).
  const remarksNeeded = remarksRequired(remarksRequiredMessage, principal, storedPrincipal);

  // Validation messages
  const principalError = useMemo(() => {
    if (!principalAmount) return null;
    return principalRangeError(principal, selectedProduct, { isRestructure: isRestructureEdit, storedPrincipal });
  }, [selectedProduct, principalAmount, principal, isRestructureEdit, storedPrincipal]);

  const termError = useMemo(() => {
    if (!selectedProduct || !termValue || termLocked) return null;
    if (term < selectedProduct.min_term)
      return `Minimum term is ${selectedProduct.min_term} ${termUnitNoun(termUnit)}`;
    if (term > selectedProduct.max_term)
      return `Maximum term is ${selectedProduct.max_term} ${termUnitNoun(termUnit)}`;
    return null;
  }, [selectedProduct, termValue, term, termUnit, termLocked]);

  // SCB validation — required when the product says so; range-checked when
  // the product defines min/max. A restructure is held to the server's rule
  // only (any amount from ₱0.00).
  const scbError = useMemo(
    () => scbRuleError(scbAmount, selectedProduct, isRestructureEdit),
    [selectedProduct, scbAmount, isRestructureEdit],
  );

  // Fees — percent × principal. The percent is user-editable but bounded
  // by the product's min/max range (if defined on the product).
  const processingFeeRange = useMemo(() => ({
    min: Number(selectedProduct?.min_processing_fee ?? 0),
    max: Number(selectedProduct?.max_processing_fee ?? selectedProduct?.processing_fee ?? 0),
  }), [selectedProduct]);
  const serviceFeeRange = useMemo(() => ({
    min: Number(selectedProduct?.min_service_fee ?? 0),
    max: Number(selectedProduct?.max_service_fee ?? selectedProduct?.service_fee ?? 0),
  }), [selectedProduct]);


  // A blank field stands for the product's rate; "0" waives the fee.
  const processingFeePercent = feePercent(processingFeeRate, selectedProduct?.processing_fee);
  const serviceFeePercent = feePercent(serviceFeeRate, selectedProduct?.service_fee);

  const processingFeePercentError = useMemo(() => {
    if (!selectedProduct || processingFeeRange.max <= 0) return null;
    if (processingFeePercent < processingFeeRange.min || processingFeePercent > processingFeeRange.max) {
      return `Must be between ${processingFeeRange.min}% and ${processingFeeRange.max}%`;
    }
    return null;
  }, [selectedProduct, processingFeePercent, processingFeeRange]);

  const serviceFeePercentError = useMemo(() => {
    if (!selectedProduct || serviceFeeRange.max <= 0) return null;
    if (serviceFeePercent < serviceFeeRange.min || serviceFeePercent > serviceFeeRange.max) {
      return `Must be between ${serviceFeeRange.min}% and ${serviceFeeRange.max}%`;
    }
    return null;
  }, [selectedProduct, serviceFeePercent, serviceFeeRange]);

  // The deductions the application states, exactly as sent. What they come to
  // in pesos is the server's preview, below.
  const deductions = useMemo(
    () =>
      applicationDeductions({
        processingFeePercent,
        serviceFeePercent,
        otherDeductions,
        carried: carriedDeductions,
      }),
    [processingFeePercent, serviceFeePercent, otherDeductions, carriedDeductions],
  );
  // The two fee fields' own items in that list; carried items are matched on
  // their own, so a carried fee sharing a name is never read as the field's.
  const processingFeeInput = deductions.find(
    (d) => d.type === "percentage" && d.name === PROCESSING_FEE_LABEL && !carriedDeductions.includes(d),
  );
  const serviceFeeInput = deductions.find(
    (d) => d.type === "percentage" && d.name === SERVICE_FEE_LABEL && !carriedDeductions.includes(d),
  );

  // Shown read-only: the server builds the loan with its product's method.
  const interestMethod = formInterestMethod({
    product: selectedProduct,
    storedMethod: existingLoan
      ? (existingLoan.interest_method ?? existingLoan.interest_type ?? null)
      : null,
  });

  // Amortization preview — shown as soon as the core loan terms are valid.
  // SCB errors do NOT block the preview (we want the user to see the SCB
  // column with their current value); SCB errors only block submission.
  const canShowAmortization =
    principal > 0 &&
    term > 0 &&
    rate > 0 &&
    paymentFrequency !== null &&
    interestMethod !== null &&
    releaseDate !== undefined &&
    !principalError &&
    !termError;

  // The collateral total, security status, shortfall, maturity date,
  // deductions, net proceeds and amortization schedule are the server's
  // (`POST /loans/preview`), asked for whenever the terms, the deductions or
  // the attached collaterals change. The form works none of them out: while a
  // preview is on its way, or after one failed, it shows no figures.
  const { view: preview, retry: retryPreview } = useLoanPreview(
    loanPreviewRequest({
      borrowerId,
      sourceLoanId: restructureSourceId,
      editLoanId,
      productId,
      principalAmount,
      interestRate,
      termValue,
      paymentFrequency,
      releaseDate,
      scbAmount,
      collaterals: selectedCollaterals,
      heldCollaterals: isEditMode ? (collateralResult?.attached ?? null) : undefined,
      // What the save would charge: the form's deductions once the product is
      // known. Before then the save states none, and an edit keeps the loan's
      // own, so the preview asks about those; a new loan asks about none yet.
      deductions: selectedProduct
        ? deductions
        : existingLoan
          ? storedDeductionInputs(existingLoan.deductions)
          : null,
      statesBuildUp: inApproval,
    }),
    inApproval ? editLoanId : null,
  );
  const previewCollateral = preview.status === "ready" ? preview.preview.collateral : null;
  const amortization = preview.status === "ready" ? preview.preview.amortization : null;
  const previewMaturity = preview.status === "ready" ? preview.preview.maturity_date : null;
  const previewDeductions = preview.status === "ready" ? preview.preview.deductions : null;
  // A restructure's block from the same preview (it names the source loan):
  // the source loan's restructurable balance, which may have moved since the
  // restructure was approved (a payment, waiver or adjustment), so the most
  // this restructure can take as principal; the shortfall; and what is
  // collected from the member and paid out. All the server's; no hint while
  // the preview loads, after it failed, or without loans:restructure.
  const previewRestructure = preview.status === "ready" ? (preview.preview.restructure ?? null) : null;
  const editRestructure = readRestructurePreview(previewRestructure);
  const editShowsShortfall = restructureShortfallState(principal, editRestructure, canWriteOff).showsShortfall;
  const restructureBalanceHint = restructurableBalanceHint(
    editShowsShortfall,
    editRestructure.shortfall,
    editRestructure.restructurableBalance,
  );
  // A collateral the preview refused is worded by whether this user can take
  // it off the form: only when the collaterals can change, and in edit mode
  // not one the loan already holds.
  const heldIds = new Set(isEditMode ? (collateralResult?.attached ?? []).map((a) => a.collateral.id) : []);
  const previewError =
    preview.status === "error"
      ? previewFailureText(
          preview,
          selectedCollaterals,
          (row) => canEditCollaterals && !heldIds.has(row.collateral.id),
        )
      : null;

  // Picker rows: show all of the borrower's collaterals, but disable the
  // ones already selected here or locked to a different active loan.
  const pickerRows = useMemo(() => {
    const selectedIds = new Set(
      selectedCollaterals.map((c) => c.collateral.id),
    );
    return availableCollaterals.map((c) => ({
      collateral: c,
      isSelected: selectedIds.has(c.id),
      isLocked: isCollateralLocked(c.lock),
      // Not selectable: the server won't value it for this role (the preview
      // answers 422), so the form could show no total or security for it.
      isValueUnknown: c.value_unknown,
    }));
  }, [availableCollaterals, selectedCollaterals]);

  // ── Product Selection Handler ──
  function handleProductChange(value: string | null) {
    setProductId(value);
    const product = products.find((p) => p.id === Number(value));
    if (product) {
      const apiProduct = product as unknown as Record<string, unknown>;
      const rawRate = apiProduct.min_interest_rate ?? apiProduct.interest_rate ?? product.interest_rate;
      setInterestRate(decimalInputValue(rawRate));
      // Auto-select payment frequency from the product's frequencies array
      const rawFreqs = apiProduct.frequencies ?? apiProduct.frequency ?? product.payment_frequency;
      const freqArray = Array.isArray(rawFreqs) ? rawFreqs as string[] : rawFreqs ? [String(rawFreqs)] : ["monthly"];
      setPaymentFrequency(String(freqArray[0] ?? "monthly"));
      // Seed the fees with exactly what the server charges from this product
      // when it adds them itself. Other deductions are the operator's own and
      // stay.
      const productFees = productDeductionFields(product);
      setProcessingFeeRate(productFees.processingFeeRate);
      setServiceFeeRate(productFees.serviceFeeRate);
      setCarriedDeductions(productFees.carried);
      // Seed SCB amount when the product requires it: default to the product's
      // minimum. The loan officer can adjust up to the product's maximum.
      if (product.scb_required) {
        setScbAmount(String(product.min_scb ?? ""));
      } else {
        setScbAmount("");
      }
    }
  }

  // ── Borrower Selection Handler ──
  // A new application only: an edit's member is fixed (`memberPicker`).
  function handleBorrowerChange(picked: MemberOption | null) {
    if (picked) setKnownMembers((known) => rememberMembers(known, [picked]));
    setBorrowerId(picked?.id ?? null);
    setCoMakerIds([null]);
    // Collaterals are per-borrower — drop any selections from the previous
    // member so they don't get accidentally attached to the new loan.
    setSelectedCollaterals([]);
  }

  // ── Co-Maker Slot Handlers ──
  function addCoMakerSlot() {
    setCoMakerIds((prev) => [...prev, null]);
  }

  function removeCoMakerSlot(index: number) {
    setCoMakerIds((prev) => {
      const next = prev.filter((_, i) => i !== index);
      return next.length === 0 ? [null] : next;
    });
  }

  function setCoMakerAt(index: number, picked: MemberOption | null) {
    if (picked) setKnownMembers((known) => rememberMembers(known, [picked]));
    setCoMakerIds((prev) => prev.map((v, i) => (i === index ? (picked?.id ?? null) : v)));
  }

  // ── Steps ──
  // The form's cards as steps; the Collaterals step only for a role that can
  // view collaterals, as the card was.
  const steps = useMemo(
    () => loanFormSteps({ showCollaterals: canListCollaterals, isRestructureEdit }),
    [canListCollaterals, isRestructureEdit],
  );
  const stepperRef = useRef<FormStepperHandle>(null);
  // Every field the user still needs to fix, by field. Next checks the open
  // step and lists its fields; Save lists them all in one pop-up, as before
  // (`onInvalid` below), and the stepper opens the first step holding one.
  const missingFields = loanFormMissing({
    hasMember: borrowerId !== null,
    hasProduct: productId !== null,
    principalOk: principal > 0 && !principalError,
    termOk: term > 0 && !termError,
    hasFrequency: paymentFrequency !== null,
    rateOk: rate > 0,
    hasReleaseDate: releaseDate !== undefined,
    scbInvalid: scbError !== null,
    processingFeeInvalid: processingFeePercentError !== null,
    serviceFeeInvalid: serviceFeePercentError !== null,
    remarksMissing: isRestructureEdit && remarksNeeded && !restructureRemarks.trim(),
  });
  function validateStep(stepId: string): StepErrors | true {
    const step = steps.find((s) => s.id === stepId);
    return step ? stepErrorsOf(missingFields, step) : true;
  }
  // Next shows the open step's missing fields. Save (the stepper checks every
  // step and opens the first that fails) shows every missing field at once.
  function onInvalid(errors: StepErrors, _stepId: string, trigger: StepCheckTrigger) {
    notifyValidation(invalidStepMessages(trigger, errors, missingFields));
  }

  // ── Submit ──
  const handleSubmit = async () => {
    // A save that is running, or one that succeeded, is never sent again.
    if (!canStartSubmit(submitPhaseRef.current)) return;
    if (collateralBlock) return;
    const missing = Object.values(missingFields);
    if (missing.length > 0) {
      notifyValidation(missing);
      return;
    }
    // Narrow the nullable form state before building the payload.
    if (
      borrowerId === null ||
      productId === null ||
      paymentFrequency === null ||
      releaseDate === undefined
    )
      return;
    try {
      moveSubmitPhase("start");
      // Keep LOAN_FORM_SENT_FIELDS (./_lib/loan-form-steps) in step with the
      // keys sent here and in saveLoanEdit (`collaterals`).
      const payload = {
        borrower_id: borrowerId,
        co_maker_ids: coMakerIds.filter((id): id is number => id !== null),
        loan_product_id: Number(productId),
        principal_amount: principal,
        // Loan terms chosen on the form. These were previously omitted from
        // the payload, so the backend fell back to product defaults (e.g. the
        // product's max term) — making the saved term/frequency, and the
        // backend-computed maturity date and total payable, differ from what
        // the user entered. No `interest_method`: the server snapshots it from
        // the product and ignores one sent.
        term,
        frequency: paymentFrequency,
        interest_rate: rate,
        start_date: formatDateISO(releaseDate),
        ...(scb > 0 && { scb_amount: scb }),
        // Stated whenever the product is known. Sent none, the server charged
        // the product's own fee rates and dropped every edit and other
        // deduction made here. Without the product (its list failed to load)
        // they are left to the server, as before: an edit stating an empty list
        // would clear the loan's fees.
        ...(selectedProduct && { deductions }),
        // A new loan states its officer, `null` for none. An edit sends one
        // only when it changed, so an officer deactivated since does not
        // block saving the rest of the loan.
        ...(isEditMode
          ? editedAccountOfficer(accountOfficer, existingLoan?.account_officer ?? null)
          : { account_officer_id: accountOfficer?.id ?? null }),
        ...(purpose.trim() && { purpose: purpose.trim() }),
        ...(policyException && {
          policy_exception: true,
          policy_exception_details: policyExceptionDetails.trim() || undefined,
        }),
        // A restructure: its build-up as typed (₱0.00 included) and, when the
        // principal moved, its remarks.
        ...(isRestructureEdit &&
          restructureEditFields({ principal, storedPrincipal, scb, remarks: restructureRemarks })),
      };

      // The Chairman/Chairwoman's edit at their approval step: the loan stays
      // at their step, so it returns to the approval card to approve or forward.
      // Without its version it is refused, never saved as a plain edit.
      const save = loanFormSave({ inApproval, editLoanId, version: approvalEdit?.version ?? null });
      if (save.kind === "refused") {
        toast.error(save.message);
        return;
      }
      if (save.kind === "approval") {
        const saved = await saveApprovalEdit(
          save.loanId,
          approvalEditPayload({
            payload,
            version: save.version,
            scbAmount: scb,
            purpose,
            coMakerIds: payload.co_maker_ids,
            storedCoMakerIds: (existingLoan?.co_makers ?? [])
              .map((c) => c.borrower_id)
              .filter((id): id is number => typeof id === "number"),
            canPickMembers: canListMembers,
            selected: selectedCollaterals,
            attached: attachedCollaterals,
          }),
        );
        moveSubmitPhase("success");
        toast.success("Loan updated", { description: approvalEditSavedMessage(approvalEdit?.step?.name ?? null) });
        router.push(approvalCardHref(saved.id ?? save.loanId));
        return;
      }

      // Edit mode — update existing loan, skip auto-submit (the loan is
      // already beyond draft and already in the approval chain).
      if (isEditMode && editLoanId) {
        // Collaterals go in the same update, and only when they changed.
        const updated = await saveLoanEdit(
          editLoanId,
          payload,
          selectedCollaterals,
          attachedCollaterals,
        );
        moveSubmitPhase("success");

        if (policyException && policyExceptionLetter) {
          try {
            const letterData = new FormData();
            letterData.append("file", policyExceptionLetter);
            letterData.append("type", "policy_exception_letter");
            await api.upload(`/loans/${updated.id}/documents`, letterData);
          } catch {
            toast.warning("Loan updated but policy exception letter upload failed");
          }
        }

        toast.success("Loan application updated");
        router.push(`/loans/${updated.id}`);
        return;
      }

      // Create mode
      const creating = createAttempts.run((key) => loanService.create(payload, key));
      if (creating === null) return;
      const loan = await creating;
      // The loan exists from here, so a retry would create a second one.
      moveSubmitPhase("success");

      // Attach selected collaterals, by id. The server sets the value the
      // loan holds each at (its amount, or the member's share capital
      // balance) as it attaches it, so a later change to the collateral does
      // not change this loan's security status.
      if (selectedCollaterals.length > 0 && loan.id) {
        try {
          await Promise.all(
            selectedCollaterals.map((s) =>
              collateralService.attachToLoan(loan.id, s.collateral.id),
            ),
          );
        } catch {
          toast.warning(
            "Loan created but some collaterals failed to attach — open the loan to retry.",
          );
        }
      }

      // Upload policy exception letter if provided
      if (policyException && policyExceptionLetter && loan.id) {
        try {
          const letterData = new FormData();
          letterData.append("file", policyExceptionLetter);
          letterData.append("type", "policy_exception_letter");
          letterData.append("label", policyExceptionLetter.name);
          await documentService.loanUpload(loan.id, letterData);
        } catch {
          toast.warning("Loan created but policy exception letter upload failed");
        }
      }

      // Auto-forward to Manager: creating the loan IS the Loan Processor's action,
      // so skip the redundant "Submit for Approval" click on the detail page.
      let forwarded = false;
      try {
        await loanService.submit(loan.id);
        forwarded = true;
      } catch {
        toast.warning(
          "Loan created but could not be forwarded for approval. Open the loan to submit it manually."
        );
      }

      toast.success("Loan application created", {
        description: forwarded
          ? "Forwarded to Manager for approval."
          : "Loan application has been created.",
      });
      router.push(`/loans/${loan.id}`);
    } catch (err: unknown) {
      // The server asks for a restructure's remarks: the field turns required.
      const remarksAsked = remarksRefusal(err);
      if (remarksAsked !== null) setRemarksRequiredMessage(remarksAsked);
      // A 422 opens the first step holding one of its fields.
      stepperRef.current?.showErrors(serverFieldErrors(err));
      toast.error(
        formatProductRangeMessage(
          getErrorMessage(
            err,
            isEditMode
              ? "We couldn't update this loan. Please try again."
              : "We couldn't create this loan. Please try again.",
          ),
        ),
      );
    } finally {
      // Frees the form only when the save didn't succeed.
      moveSubmitPhase("settled");
    }
  };

  function onFormSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void handleSubmit();
  }

  if (loadingData) {
    return <PageLoader />;
  }

  return (
    <PageFill className="pb-10 fit:pb-0">
      {/* ── Header ── */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <Link
            href={
              inApproval && editLoanId
                ? approvalCardHref(editLoanId)
                : isEditMode && editLoanId
                  ? `/loans/${editLoanId}`
                  : "/loans"
            }
            className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground transition-colors"
          >
            <ArrowLeft className="size-4" />
            {isEditMode ? "Back to Loan" : "Back to Loans"}
          </Link>
          <h1 className="text-2xl font-bold tracking-tight">
            {isEditMode ? EDIT_LOAN_TITLE : "New Loan Application"}
          </h1>
          {isEditMode && existingLoan?.application_number && (
            <p className="text-sm text-muted-foreground font-mono">
              {existingLoan.application_number}
            </p>
          )}
          {/* The approval edit says where the loan stays in one line, not a
              banner, so the form body keeps its fields at 1024x640. */}
          {inApproval && approvalEdit && (
            <p role="status" className="flex items-center gap-1 text-xs text-muted-foreground">
              <Info className="size-3 shrink-0 text-brand-orange" aria-hidden="true" />
              {approvalEditHeaderNote(approvalEdit.step?.name ?? null)}
            </p>
          )}
        </div>
      </div>

      <MissingAccessNotice missing={accessPlacement.aboveForm} className="shrink-0" />

      {/* One step per card. At fit the open step scrolls under the rail and
          Back, Next and the submit stay at the foot. */}
      <form noValidate onSubmit={onFormSubmit} className={FIT_CLASSES.section}>
        <FormStepper
          ref={stepperRef}
          steps={steps}
          mode={isEditMode ? "edit" : "create"}
          validateStep={validateStep}
          onInvalid={onInvalid}
          submitLabel={isEditMode ? "Save Changes" : "Submit Loan Application"}
          submittingLabel={isEditMode ? "Saving..." : "Submitting..."}
          submitting={submitPhase !== "idle"}
          submitDisabled={collateralBlock !== null}
          submitDescribedBy={collateralBlock ? "save-blocked-reason" : undefined}
          actions={
            collateralBlock ? (
              <p id="save-blocked-reason" className="text-sm text-muted-foreground">
                {collateralBlock}
              </p>
            ) : undefined
          }
        >
          {/* ── Step 1: Borrower & Co-Maker ── */}
          <FormStep id="member">
              <div className={FORM_STEP_GRID.grid}>
                {/* Borrower */}
                <div className="flex flex-col gap-2" data-field="borrower_id">
                  <div className="flex h-6 items-center">
                    <Label htmlFor={member.locked ? "loan-member" : undefined}>
                      Member <span className="text-destructive">*</span>
                    </Label>
                  </div>
                  {member.locked ? (
                    <>
                      <Input
                        id="loan-member"
                        value={member.label ?? ""}
                        disabled
                        readOnly
                        aria-describedby="loan-member-note"
                      />
                      <p id="loan-member-note" className="text-xs text-muted-foreground">
                        The member can&rsquo;t be changed after the application is
                        created.
                      </p>
                    </>
                  ) : (
                  <MemberSearchPicker
                    aria-label="Member"
                    value={selectedBorrower}
                    onChange={handleBorrowerChange}
                    canSearch={canListMembers}
                    placeholder={canListMembers ? "Search member..." : "Your role can't view members"}
                  />
                  )}
                </div>

                {/* Co-Makers: the list grows and scrolls with the step */}
                <div className="flex flex-col gap-2" data-field="co_maker_ids">
                  <div className="flex h-6 items-center justify-between">
                    <Label>Co-Maker{coMakerIds.length > 1 ? "s" : ""}</Label>
                    {!coMakersLocked && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-6 gap-1 px-2 text-xs text-brand-orange hover:text-brand-orange hover:bg-brand-orange/10"
                      onClick={addCoMakerSlot}
                    >
                      <Plus className="h-3 w-3" />
                      Add Co-Maker
                    </Button>
                    )}
                  </div>
                  {accessPlacement.coMakersNote && (
                    <p className="text-xs text-muted-foreground">{accessPlacement.coMakersNote}</p>
                  )}
                  <div className="space-y-2">
                    {coMakerIds.map((selectedId, index) => {
                      const selected = selectedId ? knownMembers[selectedId] ?? null : null;
                      return (
                        <div key={index} className="flex items-center gap-2">
                          <MemberSearchPicker
                            aria-label={`Co-maker ${index + 1}`}
                            value={selected}
                            onChange={(picked) => setCoMakerAt(index, picked)}
                            canSearch={canListMembers}
                            exclude={[borrowerId, ...coMakerIds.filter((_, i) => i !== index)]}
                            placeholder={
                              canListMembers
                                ? "Search co-maker (optional)..."
                                : "Your role can't view members"
                            }
                          />
                          {coMakerIds.length > 1 && !coMakersLocked && (
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8 shrink-0 text-muted-foreground hover:text-destructive"
                              onClick={() => removeCoMakerSlot(index)}
                              title="Remove co-maker"
                            >
                              <X className="h-4 w-4" />
                            </Button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Account Officer */}
                <div className="flex flex-col gap-2" data-field="account_officer_id">
                  <div className="flex h-6 items-center">
                    <Label htmlFor="account-officer">Account Officer (AO)</Label>
                  </div>
                  <StaffPicker
                    id="account-officer"
                    value={accountOfficer}
                    onChange={setAccountOfficer}
                    clearable
                  />
                </div>
              </div>

              {/* Purpose beside the policy exception from xl */}
              <div className="grid items-start gap-6 xl:grid-cols-2">
              {/* Purpose */}
              <div className="space-y-2">
                <Label>Purpose</Label>
                <Textarea
                  name="purpose"
                  placeholder="Briefly describe the purpose of this loan"
                  value={purpose}
                  onChange={(e) => setPurpose(e.target.value)}
                  className="min-h-20"
                />
              </div>

              {/* Policy Exception */}
              <div className="space-y-4">
                <div className="flex items-start gap-3" data-field="policy_exception">
                  <Checkbox
                    id="policy-exception"
                    checked={policyException}
                    disabled={inApproval}
                    onCheckedChange={(checked) => {
                      setPolicyException(checked === true);
                      if (!checked) {
                        setPolicyExceptionDetails("");
                        setPolicyExceptionLetter(null);
                      }
                    }}
                  />
                  <div>
                    <Label htmlFor="policy-exception" className="cursor-pointer font-medium">
                      Policy Exception
                    </Label>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      {inApproval
                        ? "It decides the approval chain, so it can't change during approval."
                        : "Check this if the loan requires policy exception approval (full BOD review)"}
                    </p>
                  </div>
                </div>

                {policyException && (
                  <div className="grid gap-4 rounded-lg border border-amber-300 bg-amber-50/50 dark:border-amber-700 dark:bg-amber-900/10 p-4 md:grid-cols-2">
                    {/* Policy Exception Details */}
                    <div className="space-y-2">
                      <Label htmlFor="pe-details">Policy Exception Details</Label>
                      <Textarea
                        id="pe-details"
                        name="policy_exception_details"
                        placeholder="Describe why this loan requires a policy exception..."
                        value={policyExceptionDetails}
                        onChange={(e) => setPolicyExceptionDetails(e.target.value)}
                        disabled={inApproval}
                        className="min-h-20"
                      />
                    </div>

                    {/* Policy Exception Letter Upload */}
                    {!inApproval && (
                    <div className="space-y-2">
                      <Label>Policy Exception Letter</Label>
                      {policyExceptionLetter ? (
                        <div className="flex items-center gap-3 rounded-lg border p-3 bg-background">
                          <FileText className="h-5 w-5 text-brand-orange shrink-0" />
                          <span className="text-sm truncate flex-1">{policyExceptionLetter.name}</span>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => setPolicyExceptionLetter(null)}
                            className="text-destructive hover:text-destructive shrink-0"
                          >
                            <X className="h-4 w-4" />
                          </Button>
                        </div>
                      ) : (
                        <label className="flex items-center gap-3 cursor-pointer rounded-lg border border-dashed border-muted-foreground/30 px-4 py-3 hover:border-brand-orange/50 hover:bg-brand-orange/5 transition-colors">
                          <FileText className="h-5 w-5 text-muted-foreground" />
                          <div>
                            <p className="text-sm text-muted-foreground">Click to upload policy exception letter</p>
                            <p className="text-xs text-muted-foreground/70">PDF, DOC, or image file</p>
                          </div>
                          <input
                            type="file"
                            accept=".pdf,.doc,.docx,image/*"
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              if (file) setPolicyExceptionLetter(file);
                            }}
                            className="hidden"
                          />
                        </label>
                      )}
                    </div>
                    )}
                  </div>
                )}
              </div>
              </div>
          </FormStep>

          {/* ── Step 2: Loan Product & Terms ── */}
          <FormStep id="terms">
              <div className={FORM_STEP_GRID.grid}>
              {/* Product */}
              <div className="space-y-2" data-field="loan_product_id">
                <Label htmlFor="loan-product">
                  Loan Product <span className="text-destructive">*</span>
                </Label>
                <Select
                  value={productId ?? null}
                  onValueChange={(value) => handleProductChange(value)}
                  items={products.map((p) => ({ value: String(p.id), label: p.name }))}
                  disabled={inApproval}
                >
                  <SelectTrigger id="loan-product" className="w-full">
                    <SelectValue placeholder="Select a loan product" />
                  </SelectTrigger>
                  <SelectContent>
                    {products.map((p) => (
                      <SelectItem key={p.id} value={String(p.id)} disabled={!p.is_active}>
                        {p.name}
                        {!p.is_active && (
                          <span className="text-muted-foreground"> (Inactive)</span>
                        )}
                        {p.description && (
                          <span className="text-muted-foreground">
                            {" "}
                            — {p.description}
                          </span>
                        )}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {inApproval && (
                  <p className="text-xs text-muted-foreground">
                    The product can&rsquo;t change during approval.
                  </p>
                )}
                {selectedProduct && (
                  <p className="flex items-center gap-1 text-xs text-muted-foreground">
                    <Info className="size-3" />
                    Amount: {formatCurrency(selectedProduct.min_amount)} –{" "}
                    {formatCurrency(selectedProduct.max_amount)} | Term:{" "}
                    {selectedProduct.min_term} – {selectedProduct.max_term} {readTermUnit(selectedProduct.term_unit)}
                  </p>
                )}
              </div>

                {/* Principal Amount */}
                <div className="space-y-2">
                  <Label htmlFor="principal-amount">
                    Loan Amount <span className="text-destructive">*</span>
                  </Label>
                  <Input
                    id="principal-amount"
                    name="principal_amount"
                    type="number"
                    placeholder="0.00"
                    step="0.01"
                    inputMode="decimal"
                    value={principalAmount}
                    onChange={(e) => setPrincipalAmount(amountInputValue(e.target.value))}
                    min={selectedProduct?.min_amount}
                    max={selectedProduct?.max_amount}
                    aria-describedby={restructureBalanceHint !== null ? "restructure-balance-hint" : undefined}
                  />
                  {restructureBalanceHint !== null && (
                    <p
                      id="restructure-balance-hint"
                      className={cn("text-xs", editShowsShortfall ? "text-amber-600 dark:text-amber-500" : "text-muted-foreground")}
                    >
                      {restructureBalanceHint}
                    </p>
                  )}
                </div>

                {/* Term */}
                <div className="space-y-2">
                  <Label htmlFor="loan-term">
                    Term ({termUnit}) <span className="text-destructive">*</span>
                  </Label>
                  <Input
                    id="loan-term"
                    name="term"
                    type="number"
                    placeholder="0"
                    step="1"
                    value={termValue}
                    onChange={(e) => setTermValue(e.target.value.replace(/\D/g, ""))}
                    min={selectedProduct?.min_term}
                    max={selectedProduct?.max_term}
                    disabled={termLocked}
                  />
                  {termLocked && <p className="text-xs text-muted-foreground">{termsBasis.termUnitMoved}</p>}
                </div>

                {/* Payment Frequency */}
                <div className="space-y-2" data-field="frequency">
                  <Label htmlFor="payment-frequency">Payment Frequency</Label>
                  <Select
                    value={paymentFrequency ?? null}
                    onValueChange={(value) => setPaymentFrequency(value ?? null)}
                    disabled={productFrequencies.length === 1}
                  >
                    <SelectTrigger id="payment-frequency" className="w-full">
                      <SelectValue placeholder="Select frequency">
                        {(value: string | null) =>
                          value ? (PAYMENT_FREQUENCY_LABELS[value] ?? value) : "Select frequency"
                        }
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      {(productFrequencies.length > 0
                        ? PAYMENT_FREQUENCY_OPTIONS.filter((o) => productFrequencies.includes(o.value))
                        : PAYMENT_FREQUENCY_OPTIONS
                      ).map((opt) => (
                        <SelectItem key={opt.value} value={opt.value}>
                          {opt.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {productFrequencies.length === 1 && (
                    <p className="text-xs text-muted-foreground">Set by loan product</p>
                  )}
                </div>

                {/* Interest Rate */}
                <div className="space-y-2">
                  <Label htmlFor="interest-rate">Interest Rate (% per {ratePeriodWord(rateFrequency)})</Label>
                  <Input
                    id="interest-rate"
                    name="interest_rate"
                    inputMode="decimal"
                    placeholder="0"
                    value={interestRate}
                    onChange={(e) => setInterestRate(sanitizeDecimalInput(e.target.value))}
                    disabled={rateLocked}
                  />
                  {rateLocked && <p className="text-xs text-muted-foreground">{termsBasis.ratePeriodMoved}</p>}
                </div>

                {/* Interest Type — read-only: the server snapshots it from the product */}
                <div className="space-y-2">
                  <Label htmlFor="interest-type">Interest Type</Label>
                  {/* <output> is labelable, so the read-only value keeps its label */}
                  <output
                    id="interest-type"
                    className="flex h-8 items-center rounded-lg border border-input bg-muted/30 px-2.5 text-sm"
                  >
                    {interestMethod ? (
                      interestMethodLabel(interestMethod)
                    ) : (
                      <span className="text-muted-foreground">Select a product first</span>
                    )}
                  </output>
                  <p className="text-xs text-muted-foreground">Set by loan product</p>
                </div>
              </div>

              {/* Share Capital Build-Up — always visible when a product is
                  selected. Required when product has scb_required; optional
                  otherwise. This ensures the tester / user can always enter an
                  SCB amount regardless of backend product config. */}
              {/* The build-up beside a restructure's remarks from xl */}
              <div className="grid items-start gap-4 xl:grid-cols-2">
              {selectedProduct && (
                <div className="rounded-lg border border-brand-orange/30 bg-brand-orange/5 p-4 space-y-3">
                  <div className="space-y-0.5">
                    <Label htmlFor="scb-amount" className="text-sm font-medium">
                      Share Capital Build-Up{" "}
                      {selectedProduct.scb_required && !isRestructureEdit ? (
                        <span className="text-destructive">*</span>
                      ) : (
                        <span className="text-muted-foreground font-normal">(optional)</span>
                      )}
                    </Label>
                    <p className="text-xs text-muted-foreground">
                      {isRestructureEdit
                        ? "A restructure takes any build-up from ₱0.00 per period."
                        : selectedProduct.scb_required
                        ? "This product requires a Share Capital Build-Up amount per period."
                        : "Enter an amount to add Share Capital Build-Up to each amortization period."}{" "}
                      The SCB portion will be credited to the member&rsquo;s share
                      capital each time they pay.
                    </p>
                  </div>
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    <div className="space-y-1.5">
                      <Input
                        id="scb-amount"
                        name="scb_amount"
                        type="number"
                        min={isRestructureEdit ? 0 : (selectedProduct.min_scb ?? 0)}
                        max={isRestructureEdit ? undefined : (selectedProduct.max_scb ?? undefined)}
                        step="0.01"
                        placeholder="0.00"
                        value={scbAmount}
                        onChange={(e) => setScbAmount(e.target.value)}
                      />
                    </div>
                    {selectedProduct.scb_required && !isRestructureEdit && (selectedProduct.min_scb ?? 0) > 0 && (
                      <div className="flex items-center text-xs text-muted-foreground">
                        Allowed range:{" "}
                        <span className="ml-1 font-medium text-foreground">
                          {formatCurrency(selectedProduct.min_scb ?? 0)} –{" "}
                          {formatCurrency(selectedProduct.max_scb ?? 0)}
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* A restructure's remarks: required once the server says the
                  principal is below the outstanding balance (it writes the
                  difference off), and sent only with a changed principal. */}
              {isRestructureEdit && (
                <div className="space-y-1.5">
                  <Label htmlFor="restructure-remarks">
                    Remarks{" "}
                    {remarksNeeded ? (
                      <span className="text-destructive">*</span>
                    ) : (
                      <span className="text-muted-foreground font-normal">(needed when the principal is below the outstanding balance)</span>
                    )}
                  </Label>
                  <Textarea
                    id="restructure-remarks"
                    name="remarks"
                    value={restructureRemarks}
                    onChange={(e) => setRestructureRemarks(e.target.value)}
                    maxLength={1000}
                    rows={2}
                    required={remarksNeeded}
                    aria-invalid={remarksNeeded && !restructureRemarks.trim()}
                    aria-describedby={remarksNeeded ? "restructure-remarks-saved restructure-remarks-hint" : "restructure-remarks-saved"}
                    placeholder="Why the restructured principal is below the outstanding balance"
                  />
                  <p id="restructure-remarks-saved" className="text-xs text-muted-foreground">
                    {REMARKS_SAVED_HINT}
                  </p>
                  {remarksNeeded && (
                    <p id="restructure-remarks-hint" className="text-xs text-destructive">
                      {remarksRequiredMessage}
                    </p>
                  )}
                </div>
              )}
              </div>
          </FormStep>

          {/* ── Step 3: Collaterals ──
              Only for a role that can view collaterals. Without `collaterals:view`
              the member's collaterals are never read, so the card could only say
              "no registered collaterals" and offer a register link the role can't
              use; the missing-access notice above says what is skipped instead. */}
          {canListCollaterals && (
            <FormStep id="collaterals">
              {/* The attached list grows and scrolls with the step. */}
              <div className="space-y-4" data-field="collaterals">
                <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="flex items-start gap-2 text-sm text-muted-foreground">
                      <ShieldCheck className="size-5 shrink-0 text-brand-blue" aria-hidden="true" />
                      <span>
                        Attach the member&rsquo;s registered collaterals to secure
                        this loan. Only collaterals not currently locked to another
                        active loan can be selected.
                      </span>
                    </p>
                    {isEditMode && !canUpdateCollaterals && (
                      <p className="mt-1 text-sm text-muted-foreground">
                        Your role can view this loan&rsquo;s collaterals but not
                        change them.
                      </p>
                    )}
                  </div>
                  {(!isEditMode || canUpdateCollaterals) && (
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => setCollateralPickerOpen(true)}
                      disabled={borrowerId === null || !canEditCollaterals}
                    >
                      <Plus className="mr-2 size-4" />
                      Add Collateral
                    </Button>
                  )}
                </div>
                {collateralLoad === "loading" ? (
                  <div
                    role="status"
                    className="flex items-center gap-2 text-sm text-muted-foreground"
                  >
                    <Spinner className="size-4" />
                    Loading this loan&rsquo;s collaterals…
                  </div>
                ) : collateralLoad === "error" ? (
                  <div
                    role="alert"
                    className="flex items-start gap-3 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm"
                  >
                    <AlertCircle
                      className="mt-0.5 size-4 shrink-0 text-destructive"
                      aria-hidden="true"
                    />
                    <div className="flex-1 space-y-2">
                      <p className="font-medium">
                        We couldn&rsquo;t load this loan&rsquo;s collaterals.
                      </p>
                      <p className="text-muted-foreground">
                        {collateralResult?.error} Saving is off until they load, so
                        the loan&rsquo;s collaterals stay as they are.
                      </p>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => setCollateralReload((n) => n + 1)}
                      >
                        <RefreshCw className="mr-2 size-4" />
                        Retry
                      </Button>
                    </div>
                  </div>
                ) : borrowerId === null ? (
                  <p className="text-sm text-muted-foreground">
                    Pick a member first to load their registered collaterals.
                  </p>
                ) : selectedCollaterals.length === 0 ? (
                  <div className="rounded-lg border border-dashed p-6 text-center">
                    <ShieldCheck className="mx-auto size-8 text-muted-foreground/50" />
                    <p className="mt-2 text-sm font-medium text-muted-foreground">
                      No collaterals attached
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground/80">
                      {availableCollaterals.length === 0
                        ? "This member has no registered collaterals yet."
                        : canEditCollaterals
                          ? "Click “Add Collateral” to attach one."
                          : null}
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {selectedCollaterals.map(({ collateral: c, shown_value }) => (
                      <div
                        key={c.id}
                        className="flex items-center justify-between gap-3 rounded-lg border bg-muted/20 px-3 py-2"
                      >
                        <div className="flex flex-1 flex-wrap items-center gap-2">
                          <Badge variant="secondary">
                            {c.type?.name ?? "Unknown"}
                          </Badge>
                          <span className="text-sm font-medium">
                            {c.detail_value}
                          </span>
                          {c.type?.source === "share_capital" && (
                            <span className="text-xs text-muted-foreground">
                              (auto-derived)
                            </span>
                          )}
                        </div>
                        <span className="text-sm font-semibold tabular-nums">
                          {shown_value === null ? "—" : formatCurrency(shown_value)}
                        </span>
                        {canEditCollaterals && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-sm"
                            onClick={() =>
                              setSelectedCollaterals((prev) =>
                                prev.filter((s) => s.collateral.id !== c.id),
                              )
                            }
                            aria-label="Remove collateral"
                          >
                            <Trash2 className="size-4" />
                          </Button>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {selectedCollaterals.length > 0 && (
                  <div
                    className="flex flex-col gap-2 rounded-lg border bg-muted/30 p-3 sm:flex-row sm:items-center sm:justify-between"
                    aria-live="polite"
                    aria-busy={preview.status === "loading"}
                  >
                    <div>
                      <p className="text-xs text-muted-foreground">
                        Total Collateral Value
                      </p>
                      <p className="text-lg font-bold tabular-nums">
                        {previewCollateral
                          ? currencyOrDash(shownCollateralTotal(previewCollateral))
                          : "—"}
                      </p>
                      {previewCollateral?.value_unknown === true && (
                        <p className="text-xs text-muted-foreground">
                          {SHARE_CAPITAL_VALUE_HIDDEN}
                        </p>
                      )}
                    </div>
                    <div className="flex flex-col items-start gap-1 sm:items-end">
                      {preview.status === "error" ? (
                        <div role="alert" className="flex flex-col items-start gap-2 text-sm sm:items-end">
                          <p className="flex items-center gap-1.5 text-destructive">
                            <AlertCircle className="size-4 shrink-0" aria-hidden="true" />
                            We couldn&rsquo;t load the collateral preview.
                          </p>
                          <p className="text-xs text-muted-foreground">{previewError}</p>
                          <Button type="button" variant="outline" size="sm" onClick={retryPreview}>
                            <RefreshCw className="mr-2 size-4" />
                            Retry
                          </Button>
                        </div>
                      ) : previewCollateral ? (
                        <>
                          {shownSecurityStatus(previewCollateral) !== null && (
                            <Badge
                              className={cn(
                                previewCollateral.security_status === "secured" &&
                                  "bg-green-500/15 text-green-700 hover:bg-green-500/15",
                                previewCollateral.security_status === "partially_secured" &&
                                  "bg-amber-500/15 text-amber-700 hover:bg-amber-500/15",
                                previewCollateral.security_status === "unsecured" &&
                                  "bg-destructive/15 text-destructive hover:bg-destructive/15",
                              )}
                            >
                              {shownSecurityStatus(previewCollateral)}
                            </Badge>
                          )}
                          {showsShortBy(previewCollateral, principal) && (
                            <p className="text-xs text-muted-foreground">
                              Short by{" "}
                              <span className="font-medium text-foreground">
                                {currencyOrDash(previewCollateral.short_by)}
                              </span>{" "}
                              vs. principal
                            </p>
                          )}
                        </>
                      ) : (
                        <span role="status" className="flex items-center gap-2 text-xs text-muted-foreground">
                          <Spinner className="size-4" />
                          Checking security…
                        </span>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </FormStep>
          )}

          {/* ── Step 4: Deductions & Net Proceeds, with the dates ── */}
          <FormStep id="deductions">
            <div className="space-y-4">
              {/* The dates, under their heading, beside the fees from xl; the
                  fee grid widens with its own width. */}
              <div className="grid items-start gap-x-6 gap-y-4 xl:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
              <section className="space-y-3" aria-labelledby="loan-dates-title">
                <h3 id="loan-dates-title" className="text-sm font-semibold">Dates</h3>
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {/* Release Date */}
                <div className="space-y-2" data-field="start_date">
                  <Label>
                    Release Date <span className="text-destructive">*</span>
                  </Label>
                  <Popover open={releaseDateOpen} onOpenChange={setReleaseDateOpen}>
                    <PopoverTrigger
                      render={
                        <button
                          type="button"
                          className="flex h-8 w-full items-center gap-2 rounded-lg border border-input bg-transparent px-2.5 text-sm transition-colors hover:bg-muted/50 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 dark:bg-input/30"
                        />
                      }
                    >
                      <CalendarIcon className="size-4 text-muted-foreground" />
                      {releaseDate ? (
                        <span>{formatDateObj(releaseDate)}</span>
                      ) : (
                        <span className="text-muted-foreground">Pick a date</span>
                      )}
                    </PopoverTrigger>
                    <PopoverContent className="w-auto p-0" align="start">
                      <Calendar
                        mode="single"
                        selected={releaseDate}
                        onSelect={(date) => {
                          setReleaseDate(date ?? undefined);
                          setReleaseDateOpen(false);
                        }}
                      />
                    </PopoverContent>
                  </Popover>
                </div>

                {/* Maturity Date */}
                <div className="space-y-2">
                  <Label>Maturity Date</Label>
                  <div className="flex h-8 items-center rounded-lg border border-input bg-muted/30 px-2.5 text-sm text-muted-foreground">
                    {previewMaturity
                      ? formatDateObj(calendarDate(previewMaturity))
                      : "—"}
                  </div>
                </div>
                </div>
              </section>

              {/* Level with the dates' fields: the heading's line and gap.
                  FEE_LABEL_CLASS keeps each fee label as tall as the date labels. */}
              <div className="@container xl:pt-8">
              <div className="grid grid-cols-1 gap-4 @md:grid-cols-2 @xl:grid-cols-3 @4xl:grid-cols-4">
                {/* Processing Fee */}
                <div className="space-y-2" data-field="deductions.processing_fee">
                  <Label className={FEE_LABEL_CLASS}>
                    Processing Fee
                    <span className="text-muted-foreground font-normal text-xs ml-0.5">(</span>
                    {editingFeeRate === "processing" ? (
                      <input
                        inputMode="decimal"
                        autoFocus
                        className="w-14 border-b border-brand-orange bg-transparent text-center text-xs text-muted-foreground font-normal outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                        value={processingFeeRate}
                        onChange={(e) => setProcessingFeeRate(sanitizeDecimalInput(e.target.value))}
                        onBlur={() => setEditingFeeRate(null)}
                        // Enter only closes the rate, as before, never Next.
                        onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); setEditingFeeRate(null); } }}
                      />
                    ) : (
                      <span
                        className="text-xs text-muted-foreground font-normal cursor-pointer hover:text-brand-orange"
                        onClick={() => setEditingFeeRate("processing")}
                        title="Click to edit"
                      >
                        {formatRate(processingFeePercent)}
                      </span>
                    )}
                    <span className="text-muted-foreground font-normal text-xs">%)</span>
                  </Label>
                  <Input
                    type="text"
                    readOnly
                    value={currencyOrDash(
                      previewDeductionAmount(previewDeductions?.items, deductions, processingFeeInput),
                    )}
                    className="bg-muted/40 cursor-default font-medium tabular-nums"
                  />
                  {processingFeeRange.max > 0 && (
                    <p className="text-[10px] text-muted-foreground">
                      Allowed range: {processingFeeRange.min}% – {processingFeeRange.max}%
                    </p>
                  )}
                </div>

                {/* Service Fee */}
                <div className="space-y-2" data-field="deductions.service_fee">
                  <Label className={FEE_LABEL_CLASS}>
                    Service Fee
                    <span className="text-muted-foreground font-normal text-xs ml-0.5">(</span>
                    {editingFeeRate === "service" ? (
                      <input
                        inputMode="decimal"
                        autoFocus
                        className="w-14 border-b border-brand-orange bg-transparent text-center text-xs text-muted-foreground font-normal outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                        value={serviceFeeRate}
                        onChange={(e) => setServiceFeeRate(sanitizeDecimalInput(e.target.value))}
                        onBlur={() => setEditingFeeRate(null)}
                        onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); setEditingFeeRate(null); } }}
                      />
                    ) : (
                      <span
                        className="text-xs text-muted-foreground font-normal cursor-pointer hover:text-brand-orange"
                        onClick={() => setEditingFeeRate("service")}
                        title="Click to edit"
                      >
                        {formatRate(serviceFeePercent)}
                      </span>
                    )}
                    <span className="text-muted-foreground font-normal text-xs">%)</span>
                  </Label>
                  <Input
                    type="text"
                    readOnly
                    value={currencyOrDash(
                      previewDeductionAmount(previewDeductions?.items, deductions, serviceFeeInput),
                    )}
                    className="bg-muted/40 cursor-default font-medium tabular-nums"
                  />
                  {serviceFeeRange.max > 0 && (
                    <p className="text-[10px] text-muted-foreground">
                      Allowed range: {serviceFeeRange.min}% – {serviceFeeRange.max}%
                    </p>
                  )}
                </div>

                {/* Carried fees — the notarial fee: charged, but not editable here */}
                {carriedDeductions.map((d, idx) => (
                  <div key={`${d.name}-${idx}`} className="space-y-2">
                    <Label className={FEE_LABEL_CLASS}>
                      {d.name}
                      <span className="text-muted-foreground font-normal text-xs ml-0.5">
                        ({formatRate(d.amount)}%)
                      </span>
                    </Label>
                    <Input
                      type="text"
                      readOnly
                      value={currencyOrDash(previewDeductionAmount(previewDeductions?.items, deductions, d))}
                      className="bg-muted/40 cursor-default font-medium tabular-nums"
                    />
                    <p className="text-[10px] text-muted-foreground">Set by loan product</p>
                  </div>
                ))}
              </div>
              </div>
              </div>

              {/* The deductions list beside the server's totals from xl; the
                  list grows and scrolls with the step. */}
              <div className="grid items-start gap-6 xl:grid-cols-2" data-field="deductions">
              <div className="space-y-4">
                {/* Configured fees the release would add for this loan, from the server */}
                {previewDeductions && previewDeductions.configured_fees.length > 0 && (
                  <div className="space-y-2">
                    {previewDeductions.configured_fees.map((f) => (
                      <div key={f.fee_id} className="flex items-center justify-between">
                        <span className="text-sm text-muted-foreground">{f.name}</span>
                        <span className="text-sm font-medium">{formatCurrency(f.amount)}</span>
                      </div>
                    ))}
                  </div>
                )}

                {/* Other Deductions */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <Label>Other Deductions</Label>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setOtherDeductions((prev) => [...prev, { name: "", amount: "" }])}
                    >
                      <Plus className="h-3.5 w-3.5 mr-1" />
                      Add Deduction
                    </Button>
                  </div>
                  {otherDeductions.length === 0 ? (
                    <p className="text-xs text-muted-foreground">No other deductions added.</p>
                  ) : (
                    <div className="space-y-2">
                      {otherDeductions.map((ded, idx) => (
                        <div key={idx} className="flex items-center gap-2">
                          <Input
                            placeholder="Deduction name"
                            value={ded.name}
                            onChange={(e) =>
                              setOtherDeductions((prev) =>
                                prev.map((d, i) => (i === idx ? { ...d, name: e.target.value } : d))
                              )
                            }
                            className="flex-1"
                          />
                          <Input
                            inputMode="decimal"
                            placeholder="Amount"
                            value={ded.amount}
                            onChange={(e) =>
                              setOtherDeductions((prev) =>
                                prev.map((d, i) => (i === idx ? { ...d, amount: sanitizeDecimalInput(e.target.value, PESO_DECIMALS) } : d))
                              )
                            }
                            className="w-32"
                          />
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-sm"
                            onClick={() => setOtherDeductions((prev) => prev.filter((_, i) => i !== idx))}
                            className="text-destructive hover:text-destructive shrink-0"
                          >
                            <X className="h-4 w-4" />
                          </Button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <div className="space-y-4">
              {/* Summary — the server's totals; a dash until it has sent them */}
              <div
                className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-1"
                aria-live="polite"
                aria-busy={preview.status === "loading"}
              >
                <div className="flex items-center justify-between rounded-lg bg-muted/50 px-4 py-3">
                  <span className="text-sm text-muted-foreground">
                    Total Deductions
                  </span>
                  <span className="text-sm font-semibold">
                    {currencyOrDash(previewDeductions?.total_deductions)}
                  </span>
                </div>
                {/* A restructure pays nothing out: what is collected from the
                    member, and Paid out, in place of Net Proceeds. */}
                {proceedsFigures(isRestructureEdit, {
                  totalDeductions: previewDeductions?.total_deductions,
                  netProceeds: previewDeductions?.net_proceeds,
                  restructure: previewRestructure,
                }, { collectedLabel: COLLECTED_BEFORE_INSURANCE }).map((figure) => (
                  <div
                    key={figure.label}
                    className="flex items-center justify-between rounded-lg bg-brand-orange/10 px-4 py-3"
                  >
                    <span className="text-sm font-medium">{figure.label}</span>
                    <span className="text-lg font-bold text-brand-orange">{currencyOrDash(figure.amount)}</span>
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
                    We couldn&rsquo;t load the deductions preview.
                  </p>
                  <span className="text-xs text-muted-foreground">{previewError}</span>
                  <Button type="button" variant="outline" size="sm" onClick={retryPreview}>
                    <RefreshCw className="mr-2 size-4" />
                    Retry
                  </Button>
                </div>
              )}
              </div>
              </div>
            </div>
          </FormStep>

          {/* ── Step 5: Amortization Schedule Preview, the server's ──
              At fit the schedule fills the step and scrolls in its own box,
              its headings and Total row pinned; below fit the box is capped. */}
          <FormStep id="review" className="fit:flex fit:h-full fit:flex-col">
              {canShowAmortization && preview.status === "loading" ? (
                <div
                  role="status"
                  className="flex items-center justify-center gap-2 py-10 text-sm text-muted-foreground"
                >
                  <Spinner className="size-4" />
                  Loading the schedule preview…
                </div>
              ) : canShowAmortization && preview.status === "error" ? (
                <div
                  role="alert"
                  className="flex items-start gap-3 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm"
                >
                  <AlertCircle
                    className="mt-0.5 size-4 shrink-0 text-destructive"
                    aria-hidden="true"
                  />
                  <div className="flex-1 space-y-2">
                    <p className="font-medium">
                      We couldn&rsquo;t load the schedule preview.
                    </p>
                    <p className="text-muted-foreground">{previewError}</p>
                    <Button type="button" variant="outline" size="sm" onClick={retryPreview}>
                      <RefreshCw className="mr-2 size-4" />
                      Retry
                    </Button>
                  </div>
                </div>
              ) : canShowAmortization && amortization ? (
                <div className="flex flex-col gap-3 fit:min-h-0 fit:flex-1">
                  <p className="text-xs text-muted-foreground">
                    Built with the product&rsquo;s{" "}
                    {interestMethodLabel(amortization.interest_method)} interest
                    method, as the loan&rsquo;s schedule will be at release.
                  </p>
                  <ScrollBox always className="max-h-[60vh] rounded-md border fit:max-h-none">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead className="w-12 text-center">#</TableHead>
                          <TableHead>Due Date</TableHead>
                          <TableHead className="text-right">Principal</TableHead>
                          <TableHead className="text-right">Interest</TableHead>
                          <TableHead className="text-right">Share Capital Build-Up</TableHead>
                          <TableHead className="text-right">Total Payment</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {amortization.rows.map((row) => (
                          <TableRow key={row.period_number}>
                            <TableCell className="text-center">
                              {row.period_number}
                            </TableCell>
                            <TableCell>{formatDateObj(calendarDate(row.due_date))}</TableCell>
                            <TableCell className="text-right">
                              {formatCurrency(row.principal_due)}
                            </TableCell>
                            <TableCell className="text-right">
                              {formatCurrency(row.interest_due)}
                            </TableCell>
                            <TableCell className="text-right">
                              {formatCurrency(row.share_capital_build_up)}
                            </TableCell>
                            <TableCell className="text-right font-medium">
                              {formatCurrency(row.total_payment)}
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                      <TableFooter>
                        <TableRow>
                          {/* Two cells, not one spanning both: a pinned cell
                              spanning columns can sit off its columns. */}
                          <TableCell className="font-semibold">
                            Total
                          </TableCell>
                          <TableCell />
                          <TableCell className="text-right font-semibold">
                            {formatCurrency(amortization.totals.principal_due)}
                          </TableCell>
                          <TableCell className="text-right font-semibold">
                            {formatCurrency(amortization.totals.interest_due)}
                          </TableCell>
                          <TableCell className="text-right font-semibold">
                            {formatCurrency(amortization.totals.share_capital_build_up)}
                          </TableCell>
                          <TableCell className="text-right font-bold">
                            {formatCurrency(amortization.totals.total_payment)}
                          </TableCell>
                        </TableRow>
                      </TableFooter>
                    </Table>
                  </ScrollBox>
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center py-10 text-center text-muted-foreground">
                  <Info className="mb-2 size-8 opacity-50" />
                  <p className="text-sm">
                    Fill in all required fields above to preview the amortization
                    schedule.
                  </p>
                  <p className="mt-1 text-xs">
                    Product, amount, term, interest, frequency, and release date are
                    required.
                  </p>
                </div>
              )}
          </FormStep>
        </FormStepper>
      </form>

      {/* ── Collateral Picker Dialog ── */}
      <Dialog
        open={collateralPickerOpen}
        onOpenChange={setCollateralPickerOpen}
      >
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Attach Collateral</DialogTitle>
            <DialogDescription>
              Pick from the registered collaterals for{" "}
              <span className="font-medium">
                {selectedBorrower?.full_name ?? "this member"}
              </span>
              . Collaterals already locked to another active loan are
              disabled. Need a new one?{" "}
              <Link
                href={`/collaterals/new${
                  borrowerId ? `?borrower_id=${borrowerId}` : ""
                }`}
                className="text-primary underline"
              >
                Register a collateral
              </Link>
              .
            </DialogDescription>
          </DialogHeader>
          {pickerRows.length === 0 ? (
            <div className="rounded-lg border border-dashed p-6 text-center">
              <p className="text-sm text-muted-foreground">
                This member hasn&rsquo;t registered any collaterals yet.
              </p>
            </div>
          ) : (
            <div className="max-h-80 space-y-2 overflow-y-auto pr-1">
              {pickerRows.map(({ collateral: c, isSelected, isLocked, isValueUnknown }) => (
                <button
                  key={c.id}
                  type="button"
                  disabled={isSelected || isLocked || isValueUnknown}
                  onClick={() => {
                    setSelectedCollaterals((prev) => [
                      ...prev,
                      {
                        collateral: c,
                        shown_value: c.effective_value,
                      },
                    ]);
                  }}
                  className={cn(
                    "flex w-full items-center justify-between gap-3 rounded-lg border px-3 py-2 text-left transition-colors",
                    !isSelected &&
                      !isLocked &&
                      !isValueUnknown &&
                      "hover:border-primary/40 hover:bg-muted/40",
                    (isSelected || isLocked || isValueUnknown) && "opacity-60",
                  )}
                >
                  <div className="flex flex-1 flex-col gap-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="secondary">
                        {c.type?.name ?? "Unknown"}
                      </Badge>
                      <span className="text-sm font-medium">
                        {c.detail_value}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 text-xs text-muted-foreground">
                      {isLocked && (
                        <Badge
                          className={
                            c.lock.state === "unknown"
                              ? "bg-muted text-muted-foreground hover:bg-muted"
                              : "bg-amber-500/15 text-amber-700 hover:bg-amber-500/15"
                          }
                          title={holdersSentence(c.lock) ?? undefined}
                        >
                          {lockLabel(c.lock)}
                        </Badge>
                      )}
                      {isSelected && !isLocked && (
                        <Badge variant="outline">Already attached</Badge>
                      )}
                      {c.type?.source === "share_capital" && !isValueUnknown && (
                        <span>Live share-capital balance</span>
                      )}
                      {isValueUnknown && (
                        <span className="text-amber-700 dark:text-amber-500">
                          {isSelected
                            ? SHARE_CAPITAL_VALUE_HIDDEN
                            : `${SHARE_CAPITAL_VALUE_HIDDEN}, so it can't be added`}
                        </span>
                      )}
                    </div>
                  </div>
                  <span
                    className={cn(
                      "text-sm font-semibold tabular-nums",
                      isValueUnknown && "text-amber-700 dark:text-amber-500",
                    )}
                  >
                    {isValueUnknown
                      ? SHARE_CAPITAL_UNAVAILABLE_LABEL
                      : formatCurrency(c.effective_value)}
                  </span>
                </button>
              ))}
            </div>
          )}
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setCollateralPickerOpen(false)}
            >
              Done
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

    </PageFill>
  );
}

// Inside the Suspense boundary because edit mode comes from the search params.
// Edit mode opens by reading the loan, so it needs `loans:view` as well. For a
// new application the inner guard just repeats the outer one.
function NewLoanApplicationGuard() {
  const searchParams = useSearchParams();
  const editLoanId = parseEditLoanId(searchParams.get("edit"));
  const isEditMode = editLoanId !== null;
  // The Chairman/Chairwoman's edit at their approval step needs their own
  // permission instead of `loans:update`.
  const inApproval = isApprovalEdit(editLoanId, searchParams.get("approval"));
  const pageName = isEditMode ? EDIT_LOAN_TITLE : "New Loan Application";
  return (
    <RouteGuard
      permission={inApproval ? "loans:edit_in_approval" : isEditMode ? "loans:update" : "loans:create"}
      pageName={pageName}
    >
      <RouteGuard permission={isEditMode ? "loans:view" : "loans:create"} pageName={pageName}>
        <NewLoanApplicationInner />
      </RouteGuard>
    </RouteGuard>
  );
}

export default function NewLoanApplicationPage() {
  return (
    <Suspense fallback={<PageLoader />}>
      <NewLoanApplicationGuard />
    </Suspense>
  );
}
