/**
 * The Member Registration Link (ClickUp 14zfbg0fb7r).
 *
 * WHAT THIS PROVES: the copied link is this site's own public registration
 * form; the button is gated by its own Menu Visibility switch and waits for the
 * first answer; hiding it never touches the public /register page; it sits
 * beside Add Member under borrowers:create.
 * WHAT IT DOES NOT PROVE: the clipboard and the toast (browser check).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { moduleForPath } from "@/constants/menu-modules";
import { REGISTRATION_PATH, registrationLink } from "./registration-link";

const read = (path: string) => readFileSync(resolve(process.cwd(), path), "utf8");

test("the link is this site's own public registration form", () => {
  assert.equal(registrationLink("https://binhs-coop.lendyph.com"), "https://binhs-coop.lendyph.com/register");
  assert.equal(registrationLink("http://localhost:3000/"), "http://localhost:3000/register");
  assert.ok(existsSync(resolve(process.cwd(), "src/app/(public)/register/page.tsx")), REGISTRATION_PATH);
});

test("hiding the button never hides or closes the public form", () => {
  assert.equal(moduleForPath(REGISTRATION_PATH), null);
  assert.equal(moduleForPath(`${REGISTRATION_PATH}/success`), null);
});

test("the button follows its own switch, after Menu Visibility's first answer", () => {
  const button = read("src/app/(app)/borrowers/_components/registration-link-button.tsx");
  assert.match(button, /if \(!loaded \|\| isHidden\("members\.registration_link"\)\) return null;/);
  assert.match(button, /registrationLink\(window\.location\.origin\)/);
  assert.match(button, /"Registration link copied successfully\."/);
});

test("it sits beside Add Member, for users who can add members", () => {
  const page = read("src/app/(app)/borrowers/page.tsx");
  const gate = page.indexOf('<PermissionGate permission="borrowers:create">');
  const button = page.indexOf("<RegistrationLinkButton />");
  const add = page.indexOf('href="/borrowers/new"');
  assert.ok(gate >= 0 && gate < button && button < add, "inside the gate, before Add Member");
});
