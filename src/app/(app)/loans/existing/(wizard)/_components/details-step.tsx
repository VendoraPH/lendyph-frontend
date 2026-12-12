import { useState } from "react";
import { Info } from "lucide-react";
import { StaffPicker } from "@/components/common/staff-picker";
import { Input } from "@/components/ui/input";
import { usePermission } from "@/hooks";
import { INTEREST_METHOD_LABELS, PAYMENT_FREQUENCY_OPTIONS } from "@/constants";
import { FORM_STEP_GRID } from "@/lib/form-stepper";
import { ratePeriodWord, readRateFrequency, readTermUnit, termUnitNoun } from "@/lib/loan-terms";
import { PESO_DECIMALS, RATE_DECIMALS } from "@/lib/percent";
import type { LoanProduct } from "@/types/loan";
import type { StaffMember } from "@/types/staff";
import type { RegistrationCoMaker } from "@/types/existing-loan-registration";
import { rememberMembers, type MemberOption } from "@/hooks/use-member-search";
import { CHOOSE_MEMBER_FIRST } from "@/lib/staff-search";
import type { DetailsForm } from "../_lib/draft-form";
import {
  COLLATERAL_NEEDS_MEMBER,
  COLLATERAL_NEEDS_UPDATE,
  COLLATERAL_NEEDS_VIEW,
  OFFICER_NEEDS_MEMBER,
  coMakerOption,
  collateralChoices,
  toggleId,
} from "../_lib/details-extras";
import { productDefaultFrequency } from "../../_lib/existing-loan-form";
import { PREVIOUS_NUMBER_HINT, PREVIOUS_NUMBER_LABEL, type NextNumberView } from "../../_lib/next-number";
import { LoanNumberField } from "../../_components/loan-number-field";
import { useMemberCollaterals } from "../_hooks/use-member-collaterals";
import { CoMakersField } from "./co-makers-field";
import { CollateralField } from "./collateral-field";
import { FieldShell, FormInput, SelectField } from "./fields";
import type { WizardStepProps } from "./step-props";

const FREQUENCY_ITEMS = PAYMENT_FREQUENCY_OPTIONS.map((o) => ({ value: o.value as string, label: o.label }));

/** The collateral list's note for what this user may do, or null when they can pledge. */
function collateralLock(borrowerId: number | null, canView: boolean, canUpdate: boolean): string | null {
  if (!canUpdate) return COLLATERAL_NEEDS_UPDATE;
  if (!canView) return COLLATERAL_NEEDS_VIEW;
  return borrowerId === null ? COLLATERAL_NEEDS_MEMBER : null;
}

/**
 * Step 2: the loan as it was released. Interest Type, the rate's period and
 * the term's unit are the product's, as on the loan form. The first payment
 * date, co-makers, collateral and the account officer are optional; the
 * officer, co-makers and collateral are checked against the member the
 * draft holds: the server's "Fill in the Member step first." reads as the
 * wizard's banner.
 */
export function DetailsStep({
  form,
  errors,
  update,
  products,
  productsNote,
  officer,
  onOfficerChange,
  today,
  savedCoMakers,
  numberView,
}: WizardStepProps & {
  /** The server's preview of this loan's number (read-only). */
  numberView: NextNumberView;
  products: readonly LoanProduct[];
  productsNote: string | null;
  officer: StaffMember | null;
  onOfficerChange: (officer: StaffMember | null) => void;
  today: string;
  /** The draft's co-makers by name, as the server sends them. */
  savedCoMakers: readonly RegistrationCoMaker[];
}) {
  const { can } = usePermission();
  const d = form.details;
  const borrowerId = form.borrower_id;
  const canSearchMembers = can("borrowers:view");
  const canViewCollaterals = can("collaterals:view");
  const collateralNote = collateralLock(borrowerId, canViewCollaterals, can("collaterals:update"));
  const memberCollaterals = useMemberCollaterals(borrowerId, collateralNote === null);
  // Picks made here, by id; saved ones are named by the draft.
  const [picked, setPicked] = useState<Record<number, MemberOption>>({});
  const product = products.find((p) => p.id === d.loan_product_id) ?? null;
  const set = (field: keyof DetailsForm, value: DetailsForm[keyof DetailsForm]) =>
    update((f) => ({ ...f, details: { ...f.details, [field]: value } }), field);
  const ratePeriod = product ? ratePeriodWord(readRateFrequency(product.interest_rate_frequency)) : "period";
  const termUnit = product ? termUnitNoun(readTermUnit(product.term_unit)) : "";
  const productItems = products.map((p) => ({ value: String(p.id), label: p.is_active ? p.name : `${p.name} (Inactive)` }));
  const showBuildUp = product?.scb_required === true || d.scb_amount !== "";

  return (
    <div className={FORM_STEP_GRID.grid}>
      <LoanNumberField id="registration-loan-no" view={numberView} />
      <FormInput
        id="registration-previous-loan-no"
        field="external_loan_no"
        label={PREVIOUS_NUMBER_LABEL}
        hint={PREVIOUS_NUMBER_HINT}
        maxLength={50}
        value={d.external_loan_no}
        onChange={(v) => set("external_loan_no", v)}
        error={errors.external_loan_no}
      />
      <SelectField
        id="registration-product"
        field="loan_product_id"
        label="Loan Product"
        required
        placeholder="Select a loan product"
        value={d.loan_product_id === null ? "" : String(d.loan_product_id)}
        options={productItems}
        error={errors.loan_product_id}
        hint={
          productsNote ? (
            <span className="flex items-center gap-1">
              <Info className="size-3 shrink-0" aria-hidden="true" />
              {productsNote}
            </span>
          ) : undefined
        }
        onChange={(value) => {
          const picked = products.find((p) => String(p.id) === value) ?? null;
          update(
            (f) => ({
              ...f,
              details: {
                ...f.details,
                loan_product_id: picked?.id ?? null,
                frequency: picked && f.details.frequency === "" ? productDefaultFrequency(picked) : f.details.frequency,
              },
            }),
            "loan_product_id",
          );
        }}
      />
      <FieldShell id="registration-method" field="interest_method" label="Interest Type" hint="The loan product's method">
        <Input
          id="registration-method"
          value={product ? (INTEREST_METHOD_LABELS[product.interest_method] ?? "") : ""}
          readOnly
          disabled
          aria-describedby="registration-method-hint"
        />
      </FieldShell>
      <FormInput
        id="registration-principal"
        field="principal_amount"
        label="Original Loan Amount (₱)"
        required
        kind="decimal"
        decimals={PESO_DECIMALS}
        placeholder="0.00"
        value={d.principal_amount}
        onChange={(v) => set("principal_amount", v)}
        error={errors.principal_amount}
      />
      <FormInput
        id="registration-rate"
        field="interest_rate"
        label={`Interest Rate (% per ${ratePeriod})`}
        required
        kind="decimal"
        decimals={RATE_DECIMALS}
        placeholder="0"
        value={d.interest_rate}
        onChange={(v) => set("interest_rate", v)}
        error={errors.interest_rate}
      />
      <FormInput
        id="registration-term"
        field="term"
        label={termUnit ? `Term (${termUnit})` : "Term"}
        required
        kind="integer"
        placeholder="0"
        value={d.term}
        onChange={(v) => set("term", v)}
        error={errors.term}
      />
      <SelectField
        id="registration-frequency"
        field="frequency"
        label="Payment Frequency"
        required
        placeholder="Select a frequency"
        value={d.frequency}
        options={FREQUENCY_ITEMS}
        onChange={(v) => set("frequency", v)}
        error={errors.frequency}
      />
      <FormInput
        id="registration-released"
        field="date_released"
        label="Original Release Date"
        required
        kind="date"
        max={today}
        value={d.date_released}
        onChange={(v) => set("date_released", v)}
        error={errors.date_released}
      />
      <FormInput
        id="registration-as-of"
        field="as_of_date"
        label="Balances as of"
        required
        kind="date"
        max={today}
        hint="The date your record's balances are as of. Lendy takes payments from the next day."
        value={d.as_of_date}
        onChange={(v) => set("as_of_date", v)}
        error={errors.as_of_date}
      />
      <FormInput
        id="registration-first-payment"
        field="first_payment_date"
        label="First Payment Date"
        kind="date"
        hint="Optional. The first instalment's due date in your record, when it isn't one period after release."
        value={d.first_payment_date}
        onChange={(v) => set("first_payment_date", v)}
        error={errors.first_payment_date}
      />
      <FieldShell
        id="registration-officer"
        field="account_officer_id"
        label="Account Officer"
        hint={borrowerId === null ? OFFICER_NEEDS_MEMBER : "Optional. Staff who can create loans in the member's branch."}
        error={errors.account_officer_id}
      >
        <StaffPicker
          // A new member lists another branch's officers, so the list starts over.
          key={borrowerId ?? "none"}
          id="registration-officer"
          purpose="existing_loans"
          borrowerId={borrowerId}
          value={officer}
          clearable
          disabled={borrowerId === null}
          placeholder={borrowerId === null ? CHOOSE_MEMBER_FIRST : "Optional"}
          onChange={(picked) => {
            onOfficerChange(picked);
            set("account_officer_id", picked?.id ?? null);
          }}
        />
      </FieldShell>
      {showBuildUp ? (
        <FormInput
          id="registration-scb"
          field="scb_amount"
          label="Share Capital Build-Up (₱ per instalment)"
          kind="decimal"
          decimals={PESO_DECIMALS}
          placeholder="0.00"
          value={d.scb_amount}
          onChange={(v) => set("scb_amount", v)}
          error={errors.scb_amount}
        />
      ) : null}
      <FormInput
        id="registration-purpose"
        field="purpose"
        label="Purpose"
        placeholder="Optional"
        maxLength={500}
        className={FORM_STEP_GRID.wide}
        hint="If the loan was restructured, register it as it now stands and note the old Loan No. here."
        value={d.purpose}
        onChange={(v) => set("purpose", v)}
        error={errors.purpose}
      />
      <CoMakersField
        borrowerId={borrowerId}
        ids={d.co_maker_ids}
        nameOf={(id) => coMakerOption(id, picked, savedCoMakers)}
        canSearch={canSearchMembers}
        errors={errors}
        onAdd={(member) => {
          setPicked((p) => rememberMembers(p, [member]));
          update((f) => ({ ...f, details: { ...f.details, co_maker_ids: [...f.details.co_maker_ids, member.id] } }), "co_maker_ids", "step");
        }}
        onRemove={(index) =>
          update(
            (f) => ({ ...f, details: { ...f.details, co_maker_ids: f.details.co_maker_ids.filter((_, i) => i !== index) } }),
            "co_maker_ids",
            `co_maker_ids.${index}`,
          )
        }
      />
      <CollateralField
        choices={collateralChoices(memberCollaterals.collaterals, memberCollaterals.types, d.collateral_ids)}
        picked={d.collateral_ids}
        locked={collateralNote}
        loading={memberCollaterals.loading}
        loadError={memberCollaterals.error}
        onRetry={memberCollaterals.retry}
        errors={errors}
        onToggle={(id) =>
          update(
            (f) => ({ ...f, details: { ...f.details, collateral_ids: toggleId(f.details.collateral_ids, id) } }),
            "collateral_ids",
            "step",
          )
        }
      />
    </div>
  );
}
