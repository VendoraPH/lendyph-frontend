/**
 * `FormStepper`'s public types. Import them from `form-stepper.tsx`, which
 * re-exports them.
 */

import type { ReactNode, Ref } from "react";
import type {
  FormStepDef,
  FormStepperLayout,
  FormStepperMode,
  StepCheckTrigger,
  StepErrors,
} from "@/lib/form-stepper";

/** What the parent can do through `ref`. */
export interface FormStepperHandle {
  /**
   * Opens the first step holding one of `errors` (field key to message, a 422's
   * `errors` fits) and focuses its first invalid field. Shows nothing itself:
   * the form's own error display does. Returns false when no error belongs to
   * a step, and the open step stays.
   */
  showErrors: (errors: StepErrors) => boolean;
  /**
   * Un-ticks each step holding one of `errors` on the rail, without opening it
   * or moving focus, for a check that runs while the user types (a server
   * preview's 422). Returns false when no error belongs to a step.
   */
  markErrors: (errors: StepErrors) => boolean;
  /** Opens a step by id, whatever the mode (e.g. after loading a draft). */
  goTo: (stepId: string) => void;
}

export interface FormStepperProps {
  steps: readonly FormStepDef[];
  /**
   * `create` (default): steps open in order, and Save shows on the last step.
   * `edit`: any step opens, and Save shows on every step.
   */
  mode?: FormStepperMode;
  /** `page` (default) inside `PageFill`, or `dialog` inside `DialogContent`. */
  layout?: FormStepperLayout;
  /**
   * The errors for one step's fields, or `true` when it passes. Keep it free
   * of side effects: it also runs for every step on submit.
   */
  validateStep?: (stepId: string) => StepErrors | true;
  /**
   * Shows a failed step's errors. Defaults to one `notifyValidation` toast
   * listing the messages, so returning field labels as messages reads like
   * today's forms ("Please complete: First name and Email."). `trigger` says
   * whether Save (`save`, every step is checked in turn) or Next (`next`: Next,
   * Enter or the rail) started the check, so a form can list every missing
   * field on Save.
   */
  onInvalid?: (errors: StepErrors, stepId: string, trigger: StepCheckTrigger) => void;
  /** The submit button's label, e.g. "Save Member". */
  submitLabel: ReactNode;
  /** Shown with a spinner while `submitting`, e.g. "Saving…". */
  submittingLabel?: ReactNode;
  submitting?: boolean;
  /** Disables the submit button, e.g. while a duplicate check runs. */
  submitDisabled?: boolean;
  /**
   * Disables Next (and, in `create` mode, moving forward from the rail and
   * Enter), e.g. while a restructure's source loan is still loading. Back and
   * earlier steps stay usable.
   */
  nextDisabled?: boolean;
  /**
   * An element id passed as `aria-describedby` to the submit button, and to
   * Next while it shows, so a disabled button is tied to its reason text.
   */
  submitDescribedBy?: string;
  /** Left of the footer, e.g. the Cancel link. */
  actions?: ReactNode;
  initialStepId?: string;
  onStepChange?: (stepId: string) => void;
  /** Back's label; "Back" by default (a wizard reads "Previous"). */
  backLabel?: ReactNode;
  /** Next's label; "Next" by default (a wizard reads "Continue"). */
  nextLabel?: ReactNode;
  /**
   * A wizard whose server saves and checks each step: runs after the open
   * step passes its own checks and before a later step opens (Next, Enter or
   * the rail). Resolve true to move on, false to stay (show the refusal
   * through `showErrors`). The footer and rail wait while it runs.
   */
  onAdvance?: (stepId: string) => Promise<boolean>;
  /**
   * The steps that have passed, when the parent owns that (a draft resumed
   * from the server, whose saved steps can be opened again). The rail and
   * forward moves read it instead of the stepper's own record.
   */
  passedSteps?: readonly string[];
  className?: string;
  ref?: Ref<FormStepperHandle>;
  /** One `<FormStep id>` per step. */
  children: ReactNode;
}
