/**
 * The steps of the Add Member and Edit Member forms (UI round, 2026-11-17: a
 * long form becomes numbered steps), their checks, and the payloads they send.
 * Pure, so the rules are unit-tested: every field the forms check or send sits
 * on exactly one step, and a server error opens the step that holds it.
 *
 * The payloads and the required-field labels are the forms' own, moved here
 * unchanged.
 */

import { getErrorMessage } from "@/lib/api-error";
import { dateHiredError } from "@/lib/date-hired";
import { todayISO } from "@/lib/format";
import { errorMessages, stepErrorsOf, type FormStepDef, type StepErrors } from "@/lib/form-stepper";
import { formatValidationMessage } from "@/lib/validation-message";
import { VALID_ID_MAX_BYTES } from "@/lib/co-maker-valid-id";
import { isBlankValidId, isCompleteValidId, validateValidIds, type ValidIdDraft } from "@/lib/valid-id";

export interface MemberFormData {
  first_name: string;
  middle_name: string;
  last_name: string;
  suffix: string;
  birthdate: string;
  gender: string;
  civil_status: string;
  contact_number: string;
  email: string;
  address: string;
  barangay: string;
  city: string;
  province: string;
  employer_or_business: string;
  /** `YYYY-MM-DD`, or blank: it's optional. */
  date_hired: string;
  monthly_income: string;
  branch_id: string;
  spouse_first_name: string;
  spouse_middle_name: string;
  spouse_last_name: string;
  spouse_contact_number: string;
  spouse_occupation: string;
}

/** Add Member also takes the share capital pledge. */
export interface NewMemberFormData extends MemberFormData {
  pledge_amount: string;
}

export type MemberFormMode = "create" | "edit";

const PERSONAL = ["first_name", "last_name", "middle_name", "suffix", "birthdate", "gender", "civil_status"];
const SPOUSE = [
  "spouse_first_name",
  "spouse_middle_name",
  "spouse_last_name",
  "spouse_contact_number",
  "spouse_occupation",
];
// The street goes out as both `address` and `street_address`.
const CONTACT = ["contact_number", "email", "address", "street_address", "barangay", "city", "province"];
const EMPLOYMENT = ["employer_or_business", "date_hired", "monthly_income"];

/**
 * The form's steps. Spouse Information shows only while the civil status is
 * married, as its fields do. Add Member's Branch picker sits with the personal
 * fields; Edit Member keeps its Branch Assignment card as its own step, right
 * after Personal Information, where the card sat.
 */
export function memberFormSteps({ mode, married }: { mode: MemberFormMode; married: boolean }): FormStepDef[] {
  const create = mode === "create";
  const steps: (FormStepDef | null)[] = [
    { id: "personal", title: "Personal Information", fields: create ? [...PERSONAL, "branch_id"] : PERSONAL },
    create ? null : { id: "branch", title: "Branch Assignment", fields: ["branch_id"] },
    married ? { id: "spouse", title: "Spouse Information", fields: SPOUSE } : null,
    { id: "contact", title: "Contact Information", fields: CONTACT },
    {
      id: "employment",
      title: "Employment & Income",
      fields: create ? [...EMPLOYMENT, "pledge_amount"] : EMPLOYMENT,
    },
    { id: "valid_ids", title: create ? "Valid IDs" : "Add Valid IDs", fields: ["valid_ids"] },
  ];
  return steps.filter((s): s is FormStepDef => s !== null);
}

/**
 * The required fields still empty, by field key, with the label the toast
 * lists ("Please complete: First name and Province."), in the form's order.
 * Middle name stays optional.
 */
export function requiredMemberFieldErrors(form: MemberFormData): Record<string, string> {
  const missing: Record<string, string> = {};
  if (!form.first_name.trim()) missing.first_name = "First name";
  if (!form.last_name.trim()) missing.last_name = "Last name";
  if (!form.birthdate) missing.birthdate = "Date of birth";
  if (!form.gender) missing.gender = "Gender";
  if (!form.civil_status) missing.civil_status = "Civil status";
  if (!form.contact_number.trim()) missing.contact_number = "Contact number";
  if (!form.address.trim()) missing.address = "Street address";
  if (!form.city.trim()) missing.city = "City / Municipality";
  if (!form.province.trim()) missing.province = "Province";
  return missing;
}

/**
 * Fields the form refuses for what they hold rather than for being empty, as
 * full sentences. Date Hired (finish run round 2, decision 15) is optional and
 * held to the server's rules, in its words (`dateHiredError`): written
 * year-month-day, after 1900, not after today (Manila) and not before the
 * birthdate.
 */
export function memberFieldErrors(form: MemberFormData, today: string): Record<string, string> {
  const errors: Record<string, string> = {};
  const hired = dateHiredError(form.date_hired, form.birthdate, today);
  if (hired !== null) errors.date_hired = hired;
  return errors;
}

/**
 * A step's toast: the missing fields by name ("Please complete: First name and
 * Province."), then any full sentences as they are ("Enter the ID number for
 * ID 2."). `notifyValidation` alone would wrap a sentence in "Please enter a
 * valid …".
 */
export function memberStepMessage(errors: StepErrors): string {
  const messages = errorMessages(errors);
  const sentences = messages.filter((m) => m.trim().endsWith("."));
  const names = messages.filter((m) => !m.trim().endsWith("."));
  return [names.length > 0 ? formatValidationMessage(names) : "", ...sentences]
    .map((m) => m.trim())
    .filter(Boolean)
    .join(" ");
}

/**
 * Add Member sends its ID pictures with the create, and nginx, PHP and the
 * proxy each stop a request at 25 MB, so the pictures together stay under the
 * server's 20 MB cap (after compressImage). The server refuses more in the
 * same words, on `valid_ids`.
 */
export const NEW_MEMBER_ID_FILES_MAX_BYTES = 20 * 1024 * 1024;
export const NEW_MEMBER_ID_FILES_TOO_LARGE =
  "The ID pictures add up to more than 20 MB. Use smaller pictures, or add more IDs from the member's page once they're saved.";

/** The server's 503 when the disk didn't write an ID picture: nothing was saved. */
export const VALID_ID_STORAGE_FAILED = "We couldn't save the ID pictures, so nothing was saved. Please try again.";

/**
 * Add Member needs at least one valid ID (type, number and picture) unless the
 * site has IDs optional (LLMP-5, MCC only; `GET /modules`). The server refuses
 * a create without one in these same words, on `valid_ids`.
 */
export const NEW_MEMBER_VALID_ID_REQUIRED = "Add at least one valid ID: its type, its number and a picture of it.";

/**
 * The shared valid ID check, keyed `valid_ids.<row>.<field>` so the row's field
 * gets focus. A started row must be complete. With `requireOne` (Add Member on
 * a site that requires an ID), a form with no complete ID also fails, on
 * `valid_ids`.
 */
export function validIdStepErrors(
  validIds: readonly ValidIdDraft[],
  { requireOne = false }: { requireOne?: boolean } = {}
): Record<string, string> {
  const out: Record<string, string> = {};
  for (const error of validateValidIds([...validIds], { requireAtLeastOne: false }).errors) {
    out[`valid_ids.${error.index}.${error.field}`] = error.message;
  }
  Object.assign(out, validIdFileSizeErrors(validIds, validIdRowsToSend(validIds)));
  if (requireOne && Object.keys(out).length === 0 && !validIds.some(isCompleteValidId)) {
    out.valid_ids = NEW_MEMBER_VALID_ID_REQUIRED;
  }
  return out;
}

/**
 * One step's errors, or `true` when it passes (`validateStep` for
 * `FormStepper`). The Valid IDs step checks the rows that were started, and
 * with `requireValidId` (Add Member, IDs required) that there is one.
 */
export function validateMemberStep(
  step: FormStepDef | undefined,
  form: MemberFormData,
  validIds: readonly ValidIdDraft[],
  today: string = todayISO(),
  requireValidId: boolean = false
): StepErrors | true {
  if (!step) return true;
  const errors = stepErrorsOf(
    {
      ...requiredMemberFieldErrors(form),
      ...memberFieldErrors(form, today),
      ...validIdStepErrors(validIds, { requireOne: requireValidId }),
    },
    step
  );
  return Object.keys(errors).length > 0 ? errors : true;
}

/** The rows Add Member sends, by their place on the form: every row but the blank ones. */
export function validIdRowsToSend(validIds: readonly ValidIdDraft[]): number[] {
  return validIds.flatMap((entry, index) => (isBlankValidId(entry) ? [] : [index]));
}

/**
 * Add Member's POST /borrowers body, as multipart: the member's fields
 * (newMemberPayload) and each valid ID as `valid_ids[n][type]`,
 * `[custom_type_name]` (an "others" ID), `[id_number]`, `[front_file]` and
 * `[back_file]`, so the server stores the member and its IDs together.
 * `rows` are the form's row indexes to send (validIdRowsToSend), in order.
 */
export function newMemberFormData(
  form: NewMemberFormData,
  force: boolean,
  validIds: readonly ValidIdDraft[],
  rows: readonly number[] = validIdRowsToSend(validIds)
): FormData {
  const body = new FormData();
  for (const [key, value] of Object.entries(newMemberPayload(form, force))) {
    body.append(key, typeof value === "boolean" ? (value ? "1" : "0") : String(value));
  }
  rows.forEach((row, n) => {
    const entry = validIds[row];
    body.append(`valid_ids[${n}][type]`, entry.type);
    if (entry.type === "others" && entry.custom_type_name.trim()) {
      body.append(`valid_ids[${n}][custom_type_name]`, entry.custom_type_name.trim());
    }
    body.append(`valid_ids[${n}][id_number]`, entry.id_number.trim());
    if (entry.front_file) body.append(`valid_ids[${n}][front_file]`, entry.front_file);
    if (entry.back_file) body.append(`valid_ids[${n}][back_file]`, entry.back_file);
  });
  return body;
}

/**
 * The rows to send with their pictures run through `compress` (compressImage:
 * pictures shrunk, PDFs as they are). Other rows and the drafts themselves are
 * left alone, so a refused save keeps the originals on the form.
 */
export async function compressValidIdRows<T extends ValidIdDraft>(
  validIds: readonly T[],
  rows: readonly number[],
  compress: (file: File) => Promise<File>
): Promise<T[]> {
  const sent = new Set(rows);
  return Promise.all(
    validIds.map(async (entry, index) => {
      if (!sent.has(index)) return entry;
      return {
        ...entry,
        front_file: entry.front_file ? await compress(entry.front_file) : null,
        back_file: entry.back_file ? await compress(entry.back_file) : null,
      };
    })
  );
}

/** compressImage leaves these as they are (PDFs and GIFs), so their size is final when picked. */
function isShrinkable(file: File): boolean {
  return file.type.startsWith("image/") && file.type !== "image/gif";
}

/**
 * Each sent file stays within the server's 10 MB per file (VALID_ID_MAX_BYTES).
 * On the ID step only files compressImage won't shrink are checked (a large
 * photo is shrunk before sending); `afterCompression` checks every file. The
 * message sits on the file's own row, as the server's would.
 */
export function validIdFileSizeErrors(
  validIds: readonly ValidIdDraft[],
  rows: readonly number[],
  { afterCompression = false }: { afterCompression?: boolean } = {}
): Record<string, string> {
  const out: Record<string, string> = {};
  for (const row of rows) {
    const entry = validIds[row];
    if (!entry || entry.uploaded) continue;
    for (const [side, label] of [["front_file", "front"], ["back_file", "back"]] as const) {
      const file = entry[side];
      if (!file || file.size <= VALID_ID_MAX_BYTES) continue;
      if (!afterCompression && isShrinkable(file)) continue;
      out[`valid_ids.${row}.${side}`] = `The ${label} of ID ${row + 1} is over 10 MB. Use a smaller file.`;
    }
  }
  return out;
}

/** Whether the pictures of the rows to send add up to more than the create takes. */
export function validIdFilesTooLarge(validIds: readonly ValidIdDraft[], rows: readonly number[]): boolean {
  let total = 0;
  for (const row of rows) {
    const entry = validIds[row];
    total += (entry?.front_file?.size ?? 0) + (entry?.back_file?.size ?? 0);
  }
  return total > NEW_MEMBER_ID_FILES_MAX_BYTES;
}

/**
 * A failed member save in words: the server's own sentence for a disk that
 * didn't keep the ID pictures (a 503, which the shared copy would read as
 * "Something went wrong on our end"), else the shared reading.
 */
export function memberSaveErrorMessage(err: unknown, fallback: string): string {
  const response = (err as { response?: { status?: number; data?: { message?: unknown } } } | null)?.response;
  if (response?.status === 503 && response.data?.message === VALID_ID_STORAGE_FAILED) return VALID_ID_STORAGE_FAILED;
  return getErrorMessage(err, fallback);
}

/**
 * The server's 422 keys for the IDs (`valid_ids.<n>.<field>`, `n` counting the
 * rows sent) moved onto the form's own rows, so a refused file marks the row
 * it came from even when a blank row sits before it. Other keys are unchanged.
 */
export function validIdErrorsOnFormRows<T>(errors: Record<string, T>, rows: readonly number[]): Record<string, T> {
  const out: Record<string, T> = {};
  for (const [key, value] of Object.entries(errors)) {
    const match = /^valid_ids\.(\d+)(\..*)?$/.exec(key);
    const row = match ? rows[Number(match[1])] : undefined;
    out[match && row !== undefined ? `valid_ids.${row}${match[2] ?? ""}` : key] = value;
  }
  return out;
}

/** Add Member's POST /borrowers body. */
export function newMemberPayload(form: NewMemberFormData, force: boolean): Record<string, unknown> {
  const payload: Record<string, unknown> = {
    first_name: form.first_name.trim(),
    last_name: form.last_name.trim(),
    branch_id: Number(form.branch_id),
  };

  if (form.middle_name.trim()) payload.middle_name = form.middle_name.trim();
  if (form.suffix && form.suffix !== "none") payload.suffix = form.suffix;
  if (form.birthdate) payload.birthdate = form.birthdate;
  if (form.gender) payload.gender = form.gender;
  if (form.civil_status) payload.civil_status = form.civil_status;
  if (form.contact_number.trim()) payload.contact_number = form.contact_number.trim();
  if (form.email.trim()) payload.email = form.email.trim();
  if (form.address.trim()) {
    const street = form.address.trim();
    payload.street_address = street;
    payload.address = street;
  }
  if (form.barangay.trim()) payload.barangay = form.barangay.trim();
  if (form.city.trim()) payload.city = form.city.trim();
  if (form.province.trim()) payload.province = form.province.trim();
  if (form.employer_or_business.trim()) payload.employer_or_business = form.employer_or_business.trim();
  if (form.date_hired.trim()) payload.date_hired = form.date_hired.trim();
  if (form.monthly_income) payload.monthly_income = Number(form.monthly_income);
  payload.pledge_amount = form.pledge_amount ? Number(form.pledge_amount) : 0;

  if (form.civil_status === "married") {
    if (form.spouse_first_name.trim()) payload.spouse_first_name = form.spouse_first_name.trim();
    if (form.spouse_middle_name.trim()) payload.spouse_middle_name = form.spouse_middle_name.trim();
    if (form.spouse_last_name.trim()) payload.spouse_last_name = form.spouse_last_name.trim();
    if (form.spouse_contact_number.trim()) payload.spouse_contact_number = form.spouse_contact_number.trim();
    if (form.spouse_occupation.trim()) payload.spouse_occupation = form.spouse_occupation.trim();
  }

  if (force) payload.force = true;
  return payload;
}

/** Edit Member's PUT /borrowers/{id} body. */
export function editMemberPayload(form: MemberFormData): Record<string, unknown> {
  const payload: Record<string, unknown> = {
    first_name: form.first_name.trim(),
    last_name: form.last_name.trim(),
    middle_name: form.middle_name.trim() || null,
    suffix: form.suffix && form.suffix !== "none" ? form.suffix : null,
    birthdate: form.birthdate || null,
    gender: form.gender || null,
    civil_status: form.civil_status || null,
    contact_number: form.contact_number.trim() || null,
    email: form.email.trim() || null,
    address: form.address.trim() || null,
    barangay: form.barangay.trim() || null,
    city: form.city.trim() || null,
    province: form.province.trim() || null,
    employer_or_business: form.employer_or_business.trim() || null,
    date_hired: form.date_hired.trim() || null,
    monthly_income: form.monthly_income ? Number(form.monthly_income) : null,
    branch_id: Number(form.branch_id),
  };

  if (form.civil_status === "married") {
    payload.spouse_first_name = form.spouse_first_name.trim() || null;
    payload.spouse_middle_name = form.spouse_middle_name.trim() || null;
    payload.spouse_last_name = form.spouse_last_name.trim() || null;
    payload.spouse_contact_number = form.spouse_contact_number.trim() || null;
    payload.spouse_occupation = form.spouse_occupation.trim() || null;
  }

  return payload;
}
