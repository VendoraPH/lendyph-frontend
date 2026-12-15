// src/app/(public)/register/page.tsx
"use client";

import { useState, type Dispatch, type SetStateAction } from "react";
import { dateHiredError } from "@/lib/date-hired";
import { todayISO } from "@/lib/format";
import { formatValidationMessage } from "@/lib/validation-message";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Info } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { BrandLogo } from "@/components/common";
import { StepIndicator } from "@/components/common/step-indicator";
import { StepPersonal, type StepOneData } from "./_components/step-personal";
import { StepContact, type StepTwoData } from "./_components/step-contact";
import type { StepSpouseData } from "./_components/step-spouse";
import { StepPhotoIds, type ValidIdEntry } from "./_components/step-photo-ids";
import {
  isBlankValidId,
  validateValidIds,
  type ValidIdError,
} from "@/lib/valid-id";
import { StepEmployment, type StepEmploymentData } from "./_components/step-employment";
import { StepReview } from "./_components/step-review";
import { registrationService } from "@/services/registration.service";
import { usePublicBranches } from "@/hooks/use-public-branches";
import { useValidIdOptionalForRegistration } from "@/hooks/use-registration-settings";
import { useSubmitPhase } from "@/hooks/use-submit-phase";
import { compressImage } from "@/lib/image-compress";
import { getErrorMessage } from "@/lib/api-error";
import { isAlreadyRegisteredError } from "@/lib/duplicate-error";
import {
  clearRegistrationKey,
  getOrCreateRegistrationKey,
  isStaleRegistrationKeyError,
} from "@/lib/registration-key";
import { notifyError, notifyValidation } from "@/lib/notify";

// Shown when the backend rejects the submission because this applicant is
// already on file. A public applicant has no session, so we can't tell a
// pending registration from an active member — one clear message covers both.
const ALREADY_REGISTERED_MESSAGE =
  "It looks like you're already registered with us. If you've already applied, please wait for approval — or contact us if you're already a member.";

const STEP_LABELS = [
  "Personal Info",
  "Contact & Address",
  "Photo & IDs",
  "Employment",
  "Review",
];

// Human labels for the consolidated "please complete these fields" toast,
// keyed by the field names the validators return.
const FIELD_LABELS: Record<string, string> = {
  first_name: "First name",
  last_name: "Last name",
  birthdate: "Date of birth",
  civil_status: "Civil status",
  gender: "Gender",
  contact_number: "Contact number",
  email: "Email address",
  address: "Street address",
  city: "City / Municipality",
  province: "Province",
  monthly_income: "Monthly income",
  pledge_amount: "Pledge amount",
  date_hired: "Date hired",
};

function labelsFor(errs: Record<string, unknown>): string[] {
  return Object.keys(errs).map((k) => FIELD_LABELS[k] ?? k);
}

function emptyPersonal(): StepOneData {
  return {
    first_name: "",
    middle_name: "",
    last_name: "",
    suffix: "",
    birthdate: "",
    gender: "",
    civil_status: "",
    branch_id: "",
  };
}

function emptyContact(): StepTwoData {
  return {
    contact_number: "",
    email: "",
    address: "",
    barangay: "",
    city: "",
    province: "",
  };
}

function emptySpouse(): StepSpouseData {
  return {
    spouse_first_name: "",
    spouse_middle_name: "",
    spouse_last_name: "",
    spouse_contact_number: "",
    spouse_occupation: "",
  };
}

function emptyEmployment(): StepEmploymentData {
  return {
    employer_or_business: "",
    date_hired: "",
    monthly_income: "",
    pledge_amount: "",
  };
}

function validatePersonal(d: StepOneData): Partial<Record<keyof StepOneData, string>> {
  const errs: Partial<Record<keyof StepOneData, string>> = {};
  if (!d.first_name.trim()) errs.first_name = "First name is required";
  if (!d.last_name.trim()) errs.last_name = "Last name is required";
  if (!d.birthdate) errs.birthdate = "Date of birth is required";
  if (!d.civil_status) errs.civil_status = "Civil status is required";
  if (!d.gender) errs.gender = "Gender is required";
  // middle_name is optional — many applicants don't have one.
  // branch_id is intentionally not enforced here: if the public /branches
  // endpoint is down or branch list is empty, admin will assign during
  // review. The submit payload only includes branch_id when a value is set.
  return errs;
}

function validateContact(d: StepTwoData): Partial<Record<keyof StepTwoData, string>> {
  const errs: Partial<Record<keyof StepTwoData, string>> = {};
  if (!d.contact_number.trim()) {
    errs.contact_number = "Contact number is required";
  } else if (!/^(\+?\d{7,15}|0\d{9,10})$/.test(d.contact_number.trim())) {
    // Mirror the backend regex so the user fixes a bad number here, not on submit.
    errs.contact_number = "Enter a valid phone number (e.g., 09171234567 or +639171234567)";
  }
  if (d.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.email.trim())) {
    errs.email = "Enter a valid email address";
  }
  if (!d.address.trim()) errs.address = "Street address is required";
  if (!d.city.trim()) errs.city = "City / Municipality is required";
  if (!d.province.trim()) errs.province = "Province is required";
  return errs;
}

function validateEmployment(
  d: StepEmploymentData,
  birthdate: string
): Partial<Record<keyof StepEmploymentData, string>> {
  const errs: Partial<Record<keyof StepEmploymentData, string>> = {};
  if (d.monthly_income && Number(d.monthly_income) < 0) {
    errs.monthly_income = "Monthly income cannot be negative";
  }
  if (d.pledge_amount && Number(d.pledge_amount) < 0) {
    errs.pledge_amount = "Pledge amount cannot be negative";
  }
  // By the server's rules, in its words: after 1900, not after today (Manila)
  // and not before the birthdate given on Personal Info.
  const hired = dateHiredError(d.date_hired, birthdate, todayISO());
  if (hired !== null) errs.date_hired = hired;
  return errs;
}

export default function RegisterPage() {
  const router = useRouter();
  const { branches } = usePublicBranches();
  // At least one valid ID unless the site has IDs optional (LLMP-5, MCC only).
  const validIdOptional = useValidIdOptionalForRegistration();
  const idRule = { requireAtLeastOne: !validIdOptional };
  const [step, setStep] = useState(1);

  const [personal, setPersonal] = useState<StepOneData>(emptyPersonal());
  const [contact, setContact] = useState<StepTwoData>(emptyContact());
  const [spouse, setSpouse] = useState<StepSpouseData>(emptySpouse());
  const [employment, setEmployment] = useState<StepEmploymentData>(emptyEmployment());

  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [validIds, setValidIds] = useState<ValidIdEntry[]>([]);
  const [validIdErrors, setValidIdErrors] = useState<ValidIdError[]>([]);

  // Once the borrower record is created we keep its id/token so a resubmit
  // (after a partial upload failure) reuses it instead of creating a duplicate.
  const [created, setCreated] = useState<{ id: number; token?: string } | null>(null);
  const [photoUploaded, setPhotoUploaded] = useState(false);

  // One submit at a time, and none after the registration went through: the
  // button stays "submitting" until the success page opens.
  const submitLock = useSubmitPhase();
  const submitting = submitLock.phase !== "idle";

  const isMarried = personal.civil_status === "married";

  function updatePersonal<K extends keyof StepOneData>(field: K, value: StepOneData[K]) {
    setPersonal((prev) => ({ ...prev, [field]: value }));
  }

  function updateContact<K extends keyof StepTwoData>(field: K, value: StepTwoData[K]) {
    setContact((prev) => ({ ...prev, [field]: value }));
  }

  function updateSpouse<K extends keyof StepSpouseData>(field: K, value: StepSpouseData[K]) {
    setSpouse((prev) => ({ ...prev, [field]: value }));
  }

  function updateEmployment<K extends keyof StepEmploymentData>(
    field: K,
    value: StepEmploymentData[K]
  ) {
    setEmployment((prev) => ({ ...prev, [field]: value }));
  }

  function handlePhotoChange(file: File | null, preview: string | null) {
    setPhotoFile(file);
    setPhotoPreview(preview);
  }

  function goToStep(target: number) {
    setStep(Math.max(1, Math.min(STEP_LABELS.length, target)));
  }

  function handleNextPersonal() {
    const errs = validatePersonal(personal);
    if (Object.keys(errs).length) {
      notifyValidation(labelsFor(errs));
      return;
    }
    goToStep(2);
  }

  function handleNextContact() {
    const errs = validateContact(contact);
    if (Object.keys(errs).length) {
      notifyValidation(labelsFor(errs));
      return;
    }
    goToStep(3);
  }

  // Editing any ID clears the messages so corrections don't sit under stale
  // errors; Continue re-validates and raises whatever is still missing.
  const handleValidIdsChange: Dispatch<SetStateAction<ValidIdEntry[]>> = (
    update
  ) => {
    setValidIds(update);
    setValidIdErrors([]);
  };

  function handleNextPhotoIds() {
    // KYC: at least one valid ID unless the site has IDs optional (mirrors the
    // backend gate on approving a registration), and every ID the applicant
    // started must be complete. An ID left half-filled used to be dropped
    // silently at submit, so the application "succeeded" without it.
    const { ok, errors } = validateValidIds(validIds, idRule);
    setValidIdErrors(errors);
    if (!ok) {
      toast.error(errors[0].message);
      return;
    }
    goToStep(4);
  }

  function handleNextEmployment() {
    const errs = validateEmployment(employment, personal.birthdate);
    if (Object.keys(errs).length) {
      // The amounts read by name; Date Hired's refusal is the server's sentence.
      const { date_hired: hired, ...named } = errs;
      const names = Object.keys(named).length > 0 ? formatValidationMessage(labelsFor(named)) : "";
      toast.error([names, hired ?? ""].filter(Boolean).join(" "));
      return;
    }
    goToStep(5);
  }

  async function handleSubmit() {
    if (!submitLock.canStart()) return;
    // Last line of defence: never create a registration whose IDs would be
    // dropped on the way. Step 3 already checks this, so reaching here means a
    // route that skipped it — send the applicant back rather than succeed with
    // an ID missing.
    const idCheck = validateValidIds(validIds, idRule);
    if (!idCheck.ok) {
      setValidIdErrors(idCheck.errors);
      toast.error(idCheck.errors[0].message);
      goToStep(3);
      return;
    }

    submitLock.move("start");
    try {
      // Create the borrower once. On a resubmit after a partial upload failure
      // we reuse the existing record rather than creating a duplicate.
      let borrowerId = created?.id;
      let token = created?.token;
      if (!borrowerId) {
        // Only reached when we have NOT seen a successful create. `created`
        // covers the failure we can see (the row exists, an upload failed);
        // this covers the one we cannot — the response never arrived, so the
        // row may exist without us knowing. Read lazily, and only here, so an
        // attempt that short-circuits on `created` never mints a key at all.
        //
        // null means no CSPRNG was available: send no key rather than a
        // guessable one, and simply lose idempotency for this submission.
        const registrationKey = getOrCreateRegistrationKey();
        const result = await registrationService.submit({
          registration_uuid: registrationKey ?? undefined,
          first_name: personal.first_name.trim(),
          middle_name: personal.middle_name.trim() || undefined,
          last_name: personal.last_name.trim(),
          suffix:
            personal.suffix && personal.suffix !== "none" ? personal.suffix : undefined,
          birthdate: personal.birthdate,
          gender: personal.gender,
          civil_status: personal.civil_status,
          contact_number: contact.contact_number.trim(),
          email: contact.email.trim() || undefined,
          address: contact.address.trim(),
          barangay: contact.barangay.trim() || undefined,
          city: contact.city.trim(),
          province: contact.province.trim(),
          branch_id: personal.branch_id ? Number(personal.branch_id) : undefined,
          employer_or_business: employment.employer_or_business.trim() || undefined,
          date_hired: employment.date_hired || undefined,
          monthly_income: employment.monthly_income
            ? Number(employment.monthly_income)
            : undefined,
          pledge_amount: employment.pledge_amount ? Number(employment.pledge_amount) : 0,
          spouse_first_name: isMarried
            ? spouse.spouse_first_name.trim() || undefined
            : undefined,
          spouse_middle_name: isMarried
            ? spouse.spouse_middle_name.trim() || undefined
            : undefined,
          spouse_last_name: isMarried
            ? spouse.spouse_last_name.trim() || undefined
            : undefined,
          spouse_contact_number: isMarried
            ? spouse.spouse_contact_number.trim() || undefined
            : undefined,
          spouse_occupation: isMarried
            ? spouse.spouse_occupation.trim() || undefined
            : undefined,
          status: "pending",
        });
        borrowerId = result.id;
        token = result.submission_token;
        setCreated({ id: borrowerId, token });
      }

      const uploadErrors: string[] = [];

      // Upload profile photo. Idempotent (replaces), so safe to retry.
      if (photoFile && borrowerId && !photoUploaded) {
        try {
          const fd = new FormData();
          fd.append("photo", await compressImage(photoFile));
          await registrationService.uploadPhoto(borrowerId, fd, token);
          setPhotoUploaded(true);
        } catch (err) {
          uploadErrors.push(
            getErrorMessage(err, "We couldn't upload your profile photo. Please try again.")
          );
        }
      }

      // Upload valid IDs. Blank rows (added, never filled) are dropped because
      // there is nothing to send; every other row is uploaded as-is. Rows are
      // no longer filtered on completeness — step 3 rejects incomplete IDs
      // outright, and filtering here is what used to make one vanish without
      // the applicant ever being told. Already-uploaded rows are skipped so a
      // resubmit doesn't create duplicate ID records.
      const idsToUpload = validIds.filter(
        (v) => !v.uploaded && !isBlankValidId(v)
      );
      for (const entry of idsToUpload) {
        try {
          const fd = new FormData();
          fd.append("type", entry.type);
          if (entry.type === "others" && entry.custom_type_name.trim()) {
            fd.append("custom_type_name", entry.custom_type_name.trim());
          }
          if (entry.id_number.trim()) fd.append("id_number", entry.id_number.trim());
          if (entry.front_file) fd.append("front_file", await compressImage(entry.front_file));
          if (entry.back_file) fd.append("back_file", await compressImage(entry.back_file));
          await registrationService.uploadValidId(borrowerId, fd, token);
          setValidIds((prev) =>
            prev.map((v) => (v === entry ? { ...v, uploaded: true } : v))
          );
        } catch (err) {
          uploadErrors.push(
            getErrorMessage(err, `We couldn't upload your ${entry.type} ID. Please try again.`)
          );
        }
      }

      // Do not advance to the success page if any upload failed — surface the
      // error and keep the user here so they can fix the file and resubmit.
      if (uploadErrors.length) {
        toast.error(uploadErrors[0]);
        return;
      }

      // The attempt is finished — the next registration from this device is a
      // different person and must not replay this key.
      clearRegistrationKey();
      submitLock.move("success");
      router.push("/register/success");
    } catch (err) {
      // The server refused the key itself: it belongs to a record it will not
      // hand back (already reviewed, or older than the submission window).
      // Drop it so the applicant's next attempt starts clean — otherwise every
      // retry resends the same dead key and earns the same refusal forever.
      // The server's own copy already says to start a new registration, so it
      // is shown as-is rather than replaced.
      if (isStaleRegistrationKeyError(err)) {
        clearRegistrationKey();
        notifyError(
          err,
          "We couldn't submit your registration. Please try again."
        );
        return;
      }

      // "Already on file" is the most common — and most confusing — rejection.
      // Surface a clear, friendly message instead of the raw duplicate copy
      // (which the leak guard strips down to a vague validation notice).
      if (isAlreadyRegisteredError(err)) {
        toast.error(ALREADY_REGISTERED_MESSAGE);
      } else {
        notifyError(
          err,
          "We couldn't submit your registration. Please check your connection and try again."
        );
      }
    } finally {
      // Frees the form only when the registration didn't go through.
      submitLock.move("settled");
    }
  }

  // Spouse fields render inline inside step 1 when married, so the step
  // indicator stays at 4 fixed steps regardless of civil status.
  const visibleLabels = STEP_LABELS;
  const visibleStep = step;

  return (
    <div className="px-4 py-6 sm:py-8">
      {/* Logo bar */}
      <div className="flex justify-center mb-4">
        <div className="flex items-center gap-2.5">
          <BrandLogo className="h-28 sm:h-36 w-auto" />
        </div>
      </div>

      {/* Page heading */}
      <div className="text-center mb-4">
        <h1 className="text-xl sm:text-2xl font-extrabold text-foreground mb-1.5">
          Online Membership Application
        </h1>
        <p className="text-xs sm:text-sm text-muted-foreground max-w-xl mx-auto leading-relaxed">
          Complete the form below to apply for membership. Our team will review your
          application and contact you.
        </p>
      </div>

      {/* Info banner */}
      <div className="max-w-3xl mx-auto mb-4">
        <div className="flex gap-3 items-start rounded-xl border border-amber-200 bg-amber-50 dark:border-amber-800/40 dark:bg-amber-900/10 px-4 py-2.5">
          <Info className="h-4 w-4 text-amber-600 mt-0.5 shrink-0" />
          <p className="text-xs text-amber-800 dark:text-amber-300 leading-relaxed">
            Make sure to enter your details accurately. Our staff will verify your
            information before your membership is activated. Processing takes 1–3
            business days.
          </p>
        </div>
      </div>

      {/* Step indicator */}
      <StepIndicator current={visibleStep} labels={visibleLabels} />

      {/* Form card */}
      <Card className="max-w-3xl mx-auto shadow-md">
        <CardContent className="pt-5">
          <p className="text-[11px] font-bold uppercase tracking-widest text-brand-orange mb-4">
            Step {visibleStep} of {visibleLabels.length} —{" "}
            {visibleLabels[visibleStep - 1]}
          </p>

          {step === 1 && (
            <StepPersonal
              data={personal}
              onChange={updatePersonal}
              spouse={spouse}
              onSpouseChange={updateSpouse}
              onNext={handleNextPersonal}
            />
          )}
          {step === 2 && (
            <StepContact
              data={contact}
              onChange={updateContact}
              onNext={handleNextContact}
              onBack={() => goToStep(1)}
            />
          )}
          {step === 3 && (
            <StepPhotoIds
              photoPreview={photoPreview}
              validIds={validIds}
              validIdErrors={validIdErrors}
              validIdOptional={validIdOptional}
              onPhotoChange={handlePhotoChange}
              onValidIdsChange={handleValidIdsChange}
              onNext={handleNextPhotoIds}
              onBack={() => goToStep(2)}
            />
          )}
          {step === 4 && (
            <StepEmployment
              employment={employment}
              onChange={updateEmployment}
              onNext={handleNextEmployment}
              onBack={() => goToStep(3)}
            />
          )}
          {step === 5 && (
            <StepReview
              personal={personal}
              contact={contact}
              spouse={spouse}
              employment={employment}
              photoPreview={photoPreview}
              validIds={validIds}
              branches={branches}
              onSubmit={handleSubmit}
              onBack={() => goToStep(4)}
              submitting={submitting}
            />
          )}
        </CardContent>
      </Card>

      <p className="text-center text-xs text-muted-foreground mt-6">
        © {new Date().getFullYear()} Lendy.PH · All rights reserved
      </p>
    </div>
  );
}
