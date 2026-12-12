import { Info } from "lucide-react";
import { MemberSearchPicker } from "@/components/common/member-search-picker";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { FORM_STEP_GRID } from "@/lib/form-stepper";
import type { MemberOption } from "@/hooks/use-member-search";
import type { LoanProduct } from "@/types/loan";
import { describedBy, FieldShell } from "./field-shell";
import { LoanNumberField } from "./loan-number-field";
import { PREVIOUS_NUMBER_HINT, PREVIOUS_NUMBER_LABEL, type NextNumberView } from "../_lib/next-number";
import type { StepProps } from "./step-props";

/**
 * Step 1: the member, the Loan No. (the server's, read-only), the client's
 * previous loan no. (optional), the product and the purpose.
 */
export function MemberStep({
  form,
  errors,
  setField,
  member,
  onMemberChange,
  canSearchMembers,
  products,
  productsNote,
  onProductChange,
  numberView,
}: StepProps & {
  numberView: NextNumberView;
  member: MemberOption | null;
  onMemberChange: (member: MemberOption | null) => void;
  canSearchMembers: boolean;
  products: readonly LoanProduct[];
  /** Why the product list is empty, in words; null when it isn't. */
  productsNote: string | null;
  onProductChange: (product: LoanProduct | null) => void;
}) {
  const productItems = products.map((p) => ({ value: String(p.id), label: p.name }));
  return (
    <div className={FORM_STEP_GRID.grid}>
      <FieldShell id="existing-member" field="borrower_id" label="Member" required error={errors.borrower_id}>
        <MemberSearchPicker
          id="existing-member"
          aria-label="Member"
          value={member}
          onChange={onMemberChange}
          canSearch={canSearchMembers}
          activeOnly
          showCode
          placeholder={canSearchMembers ? "Search active member..." : "Your role can't view members"}
        />
      </FieldShell>

      <LoanNumberField id="existing-loan-no" view={numberView} />

      <FieldShell
        id="existing-previous-loan-no"
        field="external_loan_no"
        label={PREVIOUS_NUMBER_LABEL}
        hint={PREVIOUS_NUMBER_HINT}
        error={errors.external_loan_no}
      >
        <Input
          id="existing-previous-loan-no"
          name="external_loan_no"
          maxLength={50}
          autoComplete="off"
          value={form.external_loan_no}
          onChange={(e) => setField("external_loan_no", e.target.value)}
          aria-invalid={!!errors.external_loan_no || undefined}
          aria-describedby={describedBy("existing-previous-loan-no", true, !!errors.external_loan_no)}
        />
      </FieldShell>

      <FieldShell
        id="existing-product"
        field="loan_product_id"
        label="Loan Product"
        required
        error={errors.loan_product_id}
        hint={
          productsNote ? (
            <span className="flex items-center gap-1">
              <Info className="size-3 shrink-0" aria-hidden="true" />
              {productsNote}
            </span>
          ) : undefined
        }
      >
        <Select
          value={form.loan_product_id === null ? null : String(form.loan_product_id)}
          onValueChange={(value) => onProductChange(products.find((p) => String(p.id) === value) ?? null)}
          items={productItems}
        >
          <SelectTrigger id="existing-product" className="w-full" aria-invalid={!!errors.loan_product_id || undefined}>
            <SelectValue placeholder="Select a loan product" />
          </SelectTrigger>
          <SelectContent>
            {products.map((p) => (
              <SelectItem key={p.id} value={String(p.id)}>
                {p.name}
                {!p.is_active && <span className="text-muted-foreground"> (Inactive)</span>}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </FieldShell>

      <FieldShell id="existing-purpose" field="purpose" label="Purpose" error={errors.purpose}>
        <Input
          id="existing-purpose"
          name="purpose"
          maxLength={500}
          placeholder="Optional"
          value={form.purpose}
          onChange={(e) => setField("purpose", e.target.value)}
          aria-invalid={!!errors.purpose || undefined}
        />
      </FieldShell>
    </div>
  );
}
