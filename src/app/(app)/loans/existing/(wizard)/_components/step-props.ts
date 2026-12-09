import type { WizardForm } from "../_lib/draft-form";

/** What every wizard step gets: the form, its messages, and a way to change it. */
export interface WizardStepProps {
  form: WizardForm;
  /** One message per field key, as the server keys it (`items.0.amount`). */
  errors: Record<string, string>;
  /** Changes the form; `fields` names the keys whose messages the change clears. */
  update: (change: (form: WizardForm) => WizardForm, ...fields: string[]) => void;
}
