import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { OwnPasswordField } from "./own-password-field";

const read = (file: string) => readFileSync(join(process.cwd(), "src", file), "utf8");

function render(refusal: string | null) {
  const markup = renderToStaticMarkup(h(OwnPasswordField, { value: "", refusal, onChange: () => {} }));
  return { markup, input: markup.match(/<input[^>]*>/)?.[0] ?? "" };
}

test("asks for your own password, hidden, required and known to password managers", () => {
  const { markup, input } = render(null);
  assert.match(markup, /<label[^>]*>Your password /);
  assert.match(input, /type="password"/);
  assert.match(input, /autocomplete="current-password"/i);
  assert.match(input, /\srequired=""/);
  const id = input.match(/\sid="([^"]+)"/)?.[1];
  assert.ok(id && markup.includes(`for="${id}"`), markup);
  assert.doesNotMatch(input, /\sname=/);
});

test("a refusal shows beside the field in the server's words and is read out", () => {
  const { markup, input } = render("The password is incorrect.");
  const alert = markup.match(/<p id="([^"]+)" role="alert"[^>]*>([^<]*)<\/p>/);
  assert.equal(alert?.[2], "The password is incorrect.");
  assert.match(input, /aria-invalid="true"/);
  assert.ok(input.includes(`aria-describedby="${alert?.[1]}"`), input);
});

test("with no refusal there is no alert left", () => {
  const { markup, input } = render(null);
  assert.doesNotMatch(markup, /role="alert"/);
  assert.doesNotMatch(input, /\saria-(invalid|describedby)="/);
});

// The password lives in the window's state only: emptied before the request
// goes out, and written nowhere.
test("the typed password is emptied on every try and never stored", () => {
  const hook = read("hooks/use-own-password.ts");
  assert.match(hook, /attempt: async \(send\) => \{\s*clear\(\);\s*const refused = await passwordAnswer\(send\(value\)\);/);
  for (const file of ["hooks/use-own-password.ts", "lib/own-password.ts", "components/common/own-password-field.tsx"]) {
    assert.doesNotMatch(read(file), /localStorage|sessionStorage|console\.|searchParams|router\./, file);
  }
});

test("the reason dialog asks for it only when told to, and forgets it on open and close", () => {
  const dialog = read("components/common/reason-dialog.tsx");
  assert.match(dialog, /askPassword = false,/);
  assert.match(dialog, /\{askPassword && <OwnPasswordField \{\.\.\.ownPassword\.field\} \/>\}/);
  assert.match(dialog, /if \(useDialogOpening\(open, title\)\) \{[^}]*ownPassword\.clear\(\);/);
  assert.match(dialog, /function close\(\) \{[^}]*ownPassword\.clear\(\);/);
});
