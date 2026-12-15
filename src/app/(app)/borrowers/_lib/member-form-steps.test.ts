import { test } from "node:test";
import assert from "node:assert/strict";
import { firstStepWithError, stepIndexForField, type FormStepDef } from "@/lib/form-stepper";
import {
  compressValidIdRows,
  editMemberPayload,
  memberSaveErrorMessage,
  memberFieldErrors,
  memberFormSteps,
  memberStepMessage,
  NEW_MEMBER_ID_FILES_MAX_BYTES,
  NEW_MEMBER_VALID_ID_REQUIRED,
  newMemberFormData,
  newMemberPayload,
  requiredMemberFieldErrors,
  validateMemberStep,
  VALID_ID_STORAGE_FAILED,
  validIdErrorsOnFormRows,
  validIdFileSizeErrors,
  validIdFilesTooLarge,
  validIdRowsToSend,
  validIdStepErrors,
  type MemberFormData,
  type NewMemberFormData,
} from "./member-form-steps";

const TODAY = "2026-11-24";

function filledForm(overrides: Partial<NewMemberFormData> = {}): NewMemberFormData {
  return {
    first_name: "Juan",
    middle_name: "Dela",
    last_name: "Santos",
    suffix: "jr",
    birthdate: "1990-01-02",
    gender: "male",
    civil_status: "married",
    contact_number: "09171234567",
    email: "juan@example.com",
    address: "1 Rizal St",
    barangay: "Poblacion",
    city: "Cebu City",
    province: "Cebu",
    employer_or_business: "Store",
    date_hired: "2015-06-01",
    monthly_income: "15000",
    pledge_amount: "500",
    branch_id: "2",
    spouse_first_name: "Maria",
    spouse_middle_name: "Reyes",
    spouse_last_name: "Santos",
    spouse_contact_number: "09181234567",
    spouse_occupation: "Teacher",
    ...overrides,
  };
}

function emptyForm(): NewMemberFormData {
  const form = filledForm();
  return Object.fromEntries(Object.keys(form).map((k) => [k, ""])) as unknown as NewMemberFormData;
}

function stepsHolding(key: string, steps: readonly FormStepDef[]): string[] {
  return steps
    .filter((s) => (s.fields ?? []).some((f) => key === f || key.startsWith(`${f}.`)))
    .map((s) => s.id);
}

const blankId = {
  type: "",
  custom_type_name: "",
  id_number: "",
  front_file: null,
  back_file: null,
};

test("Add Member: Personal, Spouse (married only), Contact, Employment and Valid IDs, in that order", () => {
  assert.deepEqual(
    memberFormSteps({ mode: "create", married: true }).map((s) => s.title),
    ["Personal Information", "Spouse Information", "Contact Information", "Employment & Income", "Valid IDs"],
  );
  assert.deepEqual(
    memberFormSteps({ mode: "create", married: false }).map((s) => s.id),
    ["personal", "contact", "employment", "valid_ids"],
  );
});

test("Edit Member: the same steps plus Branch Assignment after Personal, and its own Valid IDs title", () => {
  assert.deepEqual(
    memberFormSteps({ mode: "edit", married: true }).map((s) => s.title),
    [
      "Personal Information",
      "Branch Assignment",
      "Spouse Information",
      "Contact Information",
      "Employment & Income",
      "Add Valid IDs",
    ],
  );
  assert.deepEqual(
    memberFormSteps({ mode: "edit", married: false }).map((s) => s.id),
    ["personal", "branch", "contact", "employment", "valid_ids"],
  );
});

test("no field is listed on two steps", () => {
  for (const mode of ["create", "edit"] as const) {
    const all = memberFormSteps({ mode, married: true }).flatMap((s) => s.fields ?? []);
    assert.equal(new Set(all).size, all.length, mode);
  }
});

test("every field Add Member sends belongs to exactly one step", () => {
  const steps = memberFormSteps({ mode: "create", married: true });
  const keys = Object.keys(newMemberPayload(filledForm(), true)).filter((k) => k !== "force");
  assert.ok(keys.includes("spouse_first_name") && keys.includes("pledge_amount") && keys.includes("street_address"));
  for (const key of keys) assert.equal(stepsHolding(key, steps).length, 1, key);
});

test("every field Edit Member sends belongs to exactly one step", () => {
  const steps = memberFormSteps({ mode: "edit", married: true });
  const keys = Object.keys(editMemberPayload(filledForm()));
  assert.ok(keys.includes("spouse_occupation") && keys.includes("branch_id"));
  for (const key of keys) assert.equal(stepsHolding(key, steps).length, 1, key);
});

test("every field the forms check belongs to exactly one step", () => {
  const ids = [{ ...blankId, type: "others", front_file: null, id_number: "" }];
  const keys = [
    ...Object.keys(requiredMemberFieldErrors(emptyForm())),
    ...Object.keys(validIdStepErrors(ids)),
    ...Object.keys(memberFieldErrors(filledForm({ date_hired: "2027-01-01" }), TODAY)),
  ];
  assert.ok(keys.length > 9);
  for (const mode of ["create", "edit"] as const) {
    const steps = memberFormSteps({ mode, married: false });
    for (const key of keys) assert.equal(stepsHolding(key, steps).length, 1, `${mode}: ${key}`);
  }
});

test("the payloads are the same as before: Add Member", () => {
  assert.deepEqual(newMemberPayload(filledForm({ civil_status: "single", suffix: "none" }), false), {
    first_name: "Juan",
    last_name: "Santos",
    branch_id: 2,
    middle_name: "Dela",
    birthdate: "1990-01-02",
    gender: "male",
    civil_status: "single",
    contact_number: "09171234567",
    email: "juan@example.com",
    street_address: "1 Rizal St",
    address: "1 Rizal St",
    barangay: "Poblacion",
    city: "Cebu City",
    province: "Cebu",
    employer_or_business: "Store",
    date_hired: "2015-06-01",
    monthly_income: 15000,
    pledge_amount: 500,
  });
  const married = newMemberPayload(filledForm({ pledge_amount: "", date_hired: "" }), true);
  assert.equal(married.pledge_amount, 0);
  assert.equal("date_hired" in married, false, "a blank Date Hired is left out of a new member");
  assert.equal(married.suffix, "jr");
  assert.equal(married.spouse_occupation, "Teacher");
  assert.equal(married.force, true);
});

test("the payloads are the same as before: Edit Member", () => {
  const form: MemberFormData = filledForm({ civil_status: "single", middle_name: " ", suffix: "none" });
  assert.deepEqual(editMemberPayload(form), {
    first_name: "Juan",
    last_name: "Santos",
    middle_name: null,
    suffix: null,
    birthdate: "1990-01-02",
    gender: "male",
    civil_status: "single",
    contact_number: "09171234567",
    email: "juan@example.com",
    address: "1 Rizal St",
    barangay: "Poblacion",
    city: "Cebu City",
    province: "Cebu",
    employer_or_business: "Store",
    date_hired: "2015-06-01",
    monthly_income: 15000,
    branch_id: 2,
  });
  assert.equal(editMemberPayload(filledForm({ spouse_middle_name: "" })).spouse_middle_name, null);
  assert.equal(editMemberPayload(filledForm({ date_hired: "" })).date_hired, null, "a cleared Date Hired is cleared");
});

test("the required fields keep their labels and order, split by step", () => {
  assert.deepEqual(Object.values(requiredMemberFieldErrors(emptyForm())), [
    "First name",
    "Last name",
    "Date of birth",
    "Gender",
    "Civil status",
    "Contact number",
    "Street address",
    "City / Municipality",
    "Province",
  ]);
  const steps = memberFormSteps({ mode: "create", married: false });
  const step = (id: string) => steps.find((s) => s.id === id);
  assert.deepEqual(validateMemberStep(step("personal"), emptyForm(), []), {
    first_name: "First name",
    last_name: "Last name",
    birthdate: "Date of birth",
    gender: "Gender",
    civil_status: "Civil status",
  });
  assert.deepEqual(Object.values(validateMemberStep(step("contact"), emptyForm(), []) as object), [
    "Contact number",
    "Street address",
    "City / Municipality",
    "Province",
  ]);
  assert.equal(validateMemberStep(step("employment"), emptyForm(), []), true);
  assert.equal(validateMemberStep(step("personal"), filledForm(), []), true);
  assert.equal(validateMemberStep(undefined, emptyForm(), []), true);
});

test("the Valid IDs step: blank rows pass, a started row must be complete", () => {
  const steps = memberFormSteps({ mode: "edit", married: false });
  const ids = steps.find((s) => s.id === "valid_ids");
  assert.equal(validateMemberStep(ids, filledForm(), [blankId]), true);
  assert.deepEqual(validateMemberStep(ids, filledForm(), [blankId, { ...blankId, type: "passport" }]), {
    "valid_ids.1.id_number": "Enter the ID number for ID 2.",
    "valid_ids.1.front_file": "Upload the front of ID 2.",
  });
});

test("server 422 keys open the right step, dotted keys included", () => {
  const create = memberFormSteps({ mode: "create", married: true });
  const at = (key: string, steps: readonly FormStepDef[]) => steps[stepIndexForField(key, steps)]?.id;
  assert.equal(at("first_name", create), "personal");
  assert.equal(at("branch_id", create), "personal");
  assert.equal(at("spouse_contact_number", create), "spouse");
  assert.equal(at("street_address", create), "contact");
  assert.equal(at("pledge_amount", create), "employment");
  assert.equal(at("valid_ids.0.id_number", create), "valid_ids");
  const edit = memberFormSteps({ mode: "edit", married: true });
  assert.equal(at("branch_id", edit), "branch");
  assert.equal(at("monthly_income", edit), "employment");
  assert.equal(at("date_hired", create), "employment");
  assert.equal(at("date_hired", edit), "employment");
  assert.equal(
    create[firstStepWithError({ province: ["Required."], "valid_ids.1.type": ["Pick one."] }, create)].id,
    "contact",
  );
});

test("a spouse error opens no step while the form shows no spouse fields", () => {
  const single = memberFormSteps({ mode: "create", married: false });
  assert.equal(stepIndexForField("spouse_first_name", single), -1);
  assert.equal(firstStepWithError({ spouse_first_name: ["Too long."] }, single), -1);
});

// ── Date Hired (finish run round 2, decision 15) ──

test("Date Hired sits on the Employment step, in both forms", () => {
  for (const mode of ["create", "edit"] as const) {
    const employment = memberFormSteps({ mode, married: false }).find((s) => s.id === "employment");
    assert.ok(employment?.fields?.includes("date_hired"), mode);
  }
});

test("Date Hired is optional, written year-month-day, after 1900, not after today and not before the birthdate, in the server's words", () => {
  const problem = (overrides: Partial<NewMemberFormData>) => memberFieldErrors(filledForm(overrides), TODAY).date_hired;
  assert.equal(problem({ date_hired: "" }), undefined);
  assert.equal(problem({ date_hired: "2026-11-24" }), undefined);
  assert.equal(problem({ date_hired: "1990-01-02" }), undefined, "the birthdate itself is not before the birthdate");
  assert.equal(problem({ date_hired: "2026-11-25" }), "The date hired cannot be in the future.");
  assert.equal(problem({ date_hired: "1990-01-01" }), "The date hired cannot be before the birthdate.");
  assert.equal(
    problem({ date_hired: "2015-02-30" }),
    "The date hired must be a date written as year-month-day, such as 2020-06-01.",
  );
  assert.equal(problem({ date_hired: "06/01/2015" }), "The date hired must be a date written as year-month-day, such as 2020-06-01.");
  // Without a birthdate there is nothing to compare with, but 1900 still holds.
  assert.equal(problem({ birthdate: "", date_hired: "1950-01-01" }), undefined);
  assert.equal(problem({ birthdate: "", date_hired: "1900-01-01" }), "The date hired field must be a date after 1900-01-01.");
});

test("the Employment step checks Date Hired on Next; the other steps don't", () => {
  const steps = memberFormSteps({ mode: "create", married: false });
  const step = (id: string) => steps.find((s) => s.id === id);
  const late = filledForm({ date_hired: "2026-12-01" });
  assert.deepEqual(validateMemberStep(step("employment"), late, [], TODAY), {
    date_hired: "The date hired cannot be in the future.",
  });
  assert.equal(validateMemberStep(step("personal"), late, [], TODAY), true);
  assert.equal(validateMemberStep(step("employment"), filledForm(), [], TODAY), true);
});

test("a step's toast: missing fields by name, and full sentences as they are", () => {
  assert.equal(memberStepMessage({ first_name: "First name", last_name: "Last name" }), "Please complete: First name and Last name.");
  assert.equal(memberStepMessage({ province: "Province" }), "Please enter a valid Province.");
  assert.equal(
    memberStepMessage({ date_hired: "The date hired cannot be in the future." }),
    "The date hired cannot be in the future.",
  );
  assert.equal(
    memberStepMessage({ "valid_ids.1.id_number": "Enter the ID number for ID 2.", "valid_ids.1.front_file": "Upload the front of ID 2." }),
    "Enter the ID number for ID 2. Upload the front of ID 2.",
  );
  assert.equal(
    memberStepMessage({ city: "City / Municipality", date_hired: "The date hired cannot be in the future." }),
    "Please enter a valid City / Municipality. The date hired cannot be in the future.",
  );
});

function picture(name: string): File {
  return new File(["x"], name, { type: "image/jpeg" });
}

const passport = { ...blankId, type: "passport", id_number: " P123 ", front_file: picture("front.jpg") };

test("Add Member's Valid IDs step needs one ID unless the site has IDs optional (LLMP-5, MCC only)", () => {
  const ids = memberFormSteps({ mode: "create", married: false }).find((s) => s.id === "valid_ids");
  const required = { valid_ids: NEW_MEMBER_VALID_ID_REQUIRED };
  // Required (the default on every site): none, or only a blank row, is refused.
  assert.deepEqual(validateMemberStep(ids, filledForm(), [], TODAY, true), required);
  assert.deepEqual(validateMemberStep(ids, filledForm(), [blankId], TODAY, true), required);
  assert.equal(validateMemberStep(ids, filledForm(), [passport], TODAY, true), true);
  assert.equal(validateMemberStep(ids, filledForm(), [blankId, passport], TODAY, true), true);
  // A started row reports its own missing parts, not the "at least one" line.
  assert.deepEqual(validateMemberStep(ids, filledForm(), [{ ...blankId, type: "passport" }], TODAY, true), {
    "valid_ids.0.id_number": "Enter the ID number for ID 1.",
    "valid_ids.0.front_file": "Upload the front of ID 1.",
  });
  // Optional: none passes.
  assert.equal(validateMemberStep(ids, filledForm(), [], TODAY, false), true);
  // Submit runs the same rule.
  assert.deepEqual(validIdStepErrors([], { requireOne: true }), required);
  assert.deepEqual(validIdStepErrors([passport], { requireOne: true }), {});
  assert.deepEqual(validIdStepErrors([], { requireOne: false }), {});
});

test("Add Member's Valid IDs step where the site has IDs optional: no ID, or a blank row, passes (LLMP-5)", () => {
  const steps = memberFormSteps({ mode: "create", married: false });
  const ids = steps.find((s) => s.id === "valid_ids");
  assert.equal(validateMemberStep(ids, filledForm(), [], TODAY), true);
  assert.equal(validateMemberStep(ids, filledForm(), [blankId], TODAY), true);
  assert.equal(validateMemberStep(ids, filledForm(), [passport], TODAY), true);
  assert.equal(validateMemberStep(ids, filledForm(), [blankId, passport], TODAY), true);
  // A started row reports its own missing parts, not the "at least one" line.
  assert.deepEqual(validateMemberStep(ids, filledForm(), [{ ...blankId, type: "passport" }], TODAY), {
    "valid_ids.0.id_number": "Enter the ID number for ID 1.",
    "valid_ids.0.front_file": "Upload the front of ID 1.",
  });
  // An "others" ID needs its name too.
  assert.deepEqual(
    validateMemberStep(ids, filledForm(), [{ ...passport, type: "others" }], TODAY),
    { "valid_ids.0.custom_type_name": "Name the ID type for ID 1." },
  );
  // The other steps don't carry the ID rule.
  assert.equal(validateMemberStep(steps.find((s) => s.id === "personal"), filledForm(), [], TODAY), true);
});

test("Edit Member never needs an ID", () => {
  const ids = memberFormSteps({ mode: "edit", married: false }).find((s) => s.id === "valid_ids");
  assert.equal(validateMemberStep(ids, filledForm(), [], TODAY), true);
  assert.deepEqual(validIdStepErrors([]), {});
  assert.deepEqual(validIdStepErrors([blankId]), {});
});

test("Add Member with no ID sends no valid_ids fields (LLMP-5)", () => {
  const body = newMemberFormData(filledForm({ civil_status: "single" }), false, [blankId], validIdRowsToSend([blankId]));
  assert.deepEqual([...body.keys()].filter((k) => k.startsWith("valid_ids")), []);
});

test("Add Member sends its fields and IDs as one multipart body, blank rows left out", () => {
  const back = picture("back.png");
  const other = { ...blankId, type: "others", custom_type_name: " Barangay ID ", id_number: "B-1", front_file: picture("b.jpg"), back_file: back };
  const validIds = [blankId, passport, blankId, other];
  const rows = validIdRowsToSend(validIds);
  assert.deepEqual(rows, [1, 3]);

  const body = newMemberFormData(filledForm({ civil_status: "single" }), true, validIds, rows);
  assert.equal(body.get("first_name"), "Juan");
  assert.equal(body.get("branch_id"), "2");
  assert.equal(body.get("pledge_amount"), "500");
  assert.equal(body.get("force"), "1");
  assert.equal(body.get("valid_ids[0][type]"), "passport");
  assert.equal(body.get("valid_ids[0][id_number]"), "P123");
  assert.equal(body.get("valid_ids[0][custom_type_name]"), null);
  assert.equal((body.get("valid_ids[0][front_file]") as File).name, "front.jpg");
  assert.equal(body.get("valid_ids[0][back_file]"), null);
  assert.equal(body.get("valid_ids[1][type]"), "others");
  assert.equal(body.get("valid_ids[1][custom_type_name]"), "Barangay ID");
  assert.equal((body.get("valid_ids[1][back_file]") as File).name, "back.png");
  assert.equal(body.get("valid_ids[2][type]"), null);

  // Every member field the JSON create sent still goes, as text.
  for (const key of Object.keys(newMemberPayload(filledForm({ civil_status: "single" }), true))) {
    assert.ok(body.has(key), key);
  }
  assert.equal(newMemberFormData(filledForm(), false, []).has("force"), false);
});

test("the server's ID errors land on the form row they came from", () => {
  const errors = {
    "valid_ids.0.front_file": ["The ID's front must be a picture (JPG or PNG) or a PDF."],
    "valid_ids.1.id_number": ["Enter the ID number."],
    valid_ids: ["Add at least one valid ID: its type, its number and a picture of it."],
    first_name: ["Taken."],
  };
  assert.deepEqual(validIdErrorsOnFormRows(errors, [1, 3]), {
    "valid_ids.1.front_file": errors["valid_ids.0.front_file"],
    "valid_ids.3.id_number": errors["valid_ids.1.id_number"],
    valid_ids: errors.valid_ids,
    first_name: errors.first_name,
  });
  const steps = memberFormSteps({ mode: "create", married: false });
  assert.equal(steps[stepIndexForField("valid_ids", steps)]?.id, "valid_ids");
  assert.equal(steps[stepIndexForField("valid_ids.3.id_number", steps)]?.id, "valid_ids");
});

function sized(name: string, bytes: number, type = "image/jpeg"): File {
  return new File([new Uint8Array(bytes)], name, { type });
}

test("compressValidIdRows shrinks only the sent rows' pictures and leaves the drafts as they were", async () => {
  const pdf = sized("id.pdf", 10, "application/pdf");
  const front = sized("front.jpg", 10);
  const unsent = { ...blankId, type: "sss", id_number: "S1", front_file: sized("unsent.jpg", 10) };
  const drafts = [{ ...blankId, type: "passport", id_number: "P1", front_file: front, back_file: pdf }, unsent];
  const seen: string[] = [];
  const compress = async (file: File) => {
    seen.push(file.name);
    return file.type.startsWith("image/") ? sized(`small-${file.name}`, 1) : file;
  };

  const out = await compressValidIdRows(drafts, [0], compress);

  assert.deepEqual(seen, ["front.jpg", "id.pdf"]);
  assert.equal(out[0].front_file?.name, "small-front.jpg");
  assert.equal(out[0].back_file, pdf);
  assert.equal(out[1], unsent);
  assert.equal(drafts[0].front_file, front);
});

test("validIdFilesTooLarge counts both sides of the sent rows against 20 MB", () => {
  const half = NEW_MEMBER_ID_FILES_MAX_BYTES / 2;
  const ids = [
    { ...blankId, front_file: sized("a.jpg", half), back_file: sized("b.jpg", half) },
    { ...blankId, front_file: sized("c.jpg", 1) },
  ];
  assert.equal(validIdFilesTooLarge(ids, [0]), false);
  assert.equal(validIdFilesTooLarge(ids, [0, 1]), true);
  assert.equal(validIdFilesTooLarge(ids, [1]), false);
});

test("memberSaveErrorMessage reads the server's storage 503 in its own words", () => {
  const stored = { response: { status: 503, data: { message: VALID_ID_STORAGE_FAILED } } };
  assert.equal(memberSaveErrorMessage(stored, "fallback"), VALID_ID_STORAGE_FAILED);
  const other = { response: { status: 503, data: { message: "Down for maintenance" } } };
  assert.notEqual(memberSaveErrorMessage(other, "fallback"), VALID_ID_STORAGE_FAILED);
});

test("validIdFileSizeErrors: a PDF over 10 MB is refused on its row at the step; a large photo waits for compression", () => {
  const big = 10 * 1024 * 1024 + 1;
  const ids = [
    { ...blankId, type: "passport", id_number: "P1", front_file: sized("photo.jpg", big), back_file: sized("scan.pdf", big, "application/pdf") },
    { ...blankId, type: "sss", id_number: "S1", front_file: sized("ok.pdf", 10 * 1024 * 1024, "application/pdf") },
  ];
  assert.deepEqual(validIdFileSizeErrors(ids, [0, 1]), {
    "valid_ids.0.back_file": "The back of ID 1 is over 10 MB. Use a smaller file.",
  });
  assert.deepEqual(validIdFileSizeErrors(ids, [0, 1], { afterCompression: true }), {
    "valid_ids.0.front_file": "The front of ID 1 is over 10 MB. Use a smaller file.",
    "valid_ids.0.back_file": "The back of ID 1 is over 10 MB. Use a smaller file.",
  });
  assert.equal(validIdStepErrors(ids)["valid_ids.0.back_file"], "The back of ID 1 is over 10 MB. Use a smaller file.");
});
