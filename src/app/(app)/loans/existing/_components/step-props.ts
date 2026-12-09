import type { ExistingLoanField, ExistingLoanForm } from "../_lib/existing-loan-form";

/** What every step gets: the form, a setter, and the server's message per field. */
export interface StepProps {
  form: ExistingLoanForm;
  errors: Readonly<Record<string, string>>;
  setField: <K extends ExistingLoanField>(field: K, value: ExistingLoanForm[K]) => void;
}
