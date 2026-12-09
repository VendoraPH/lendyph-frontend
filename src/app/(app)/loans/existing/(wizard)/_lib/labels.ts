/**
 * The wizard's choices in words, as the server words them
 * (`RegistrationSteps::FEE_TYPE_WORDS`, `FEE_STATUS_WORDS`,
 * `PaymentRules::METHOD_WORDS`, `ExistingLoanAdjustment::COMPONENT_WORDS`).
 */
import type {
  ReconciliationComponent,
  RegistrationFeeStatus,
  RegistrationFeeType,
  RegistrationPaymentMethod,
} from "@/types/existing-loan-registration";

type Option<T extends string> = { value: T; label: string };

export const FEE_TYPE_OPTIONS: readonly Option<RegistrationFeeType>[] = [
  { value: "processing_fee", label: "Processing Fee" },
  { value: "service_fee", label: "Service Fee" },
  { value: "notarial_fee", label: "Notarial Fee" },
  { value: "insurance_premium", label: "Insurance Premium" },
  { value: "share_capital", label: "Share Capital" },
  { value: "tax", label: "Tax" },
  { value: "other", label: "Other Fee" },
];

export const FEE_STATUS_OPTIONS: readonly Option<RegistrationFeeStatus>[] = [
  { value: "deducted", label: "Deducted from proceeds" },
  { value: "paid_separately", label: "Paid separately" },
  { value: "unpaid", label: "Unpaid" },
];

/** Only the insurance premium may be left unpaid in v1 (plan D8). */
export function feeStatusOptions(type: RegistrationFeeType | ""): readonly Option<RegistrationFeeStatus>[] {
  return type === "insurance_premium" ? FEE_STATUS_OPTIONS : FEE_STATUS_OPTIONS.filter((o) => o.value !== "unpaid");
}

export const PAYMENT_METHOD_OPTIONS: readonly Option<RegistrationPaymentMethod>[] = [
  { value: "cash", label: "Cash" },
  { value: "gcash", label: "GCash" },
  { value: "maya", label: "Maya" },
  { value: "bank_transfer", label: "Bank Transfer" },
  { value: "online", label: "Online" },
];

export const COMPONENT_OPTIONS: readonly Option<ReconciliationComponent>[] = [
  { value: "principal", label: "Principal Balance" },
  { value: "interest", label: "Unpaid Interest" },
  { value: "penalty", label: "Unpaid Penalty" },
  { value: "insurance", label: "Insurance Premium Owed" },
];

export function labelOf<T extends string>(options: readonly Option<T>[], value: string): string {
  return options.find((o) => o.value === value)?.label ?? "";
}
