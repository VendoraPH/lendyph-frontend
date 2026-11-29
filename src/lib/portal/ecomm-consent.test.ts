import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { ECOMM_CONSENT_DEFAULT, ecommConsentOffer, termsConsentTick } from "./ecomm-consent";

test("a member who agreed is offered the withdrawal", () => {
  const offer = ecommConsentOffer({ consents: true, hasConsentText: true });
  assert.ok(offer.action === "withdraw");
  assert.equal(offer.button, "Withdraw consent");
  // Withdrawing never needs a published text.
  assert.equal(ecommConsentOffer({ consents: true, hasConsentText: false }).action, "withdraw");
});

test("a member who hasn't agreed may agree only to a published text", () => {
  assert.equal(ecommConsentOffer({ consents: false, hasConsentText: true }).action, "give");
  const none = ecommConsentOffer({ consents: false, hasConsentText: false });
  assert.equal(none.action, "none");
  assert.match(none.message, /Notices about your own accounts still appear here/);
});

test("activation starts unticked: new members are opted out", () => {
  assert.equal(ECOMM_CONSENT_DEFAULT, false);
  const source = readFileSync(join(process.cwd(), "src/app/member/(auth)/code/page.tsx"), "utf8");
  assert.match(source, /const \[consent, setConsent\] = useState\(ECOMM_CONSENT_DEFAULT\);/);
});

test("the updated terms show the member's own choice, unticked until it is known", () => {
  assert.equal(termsConsentTick(null, undefined), false);
  assert.equal(termsConsentTick(null, false), false);
  assert.equal(termsConsentTick(null, true), true, "a member who agreed sees it ticked, so unticking withdraws");
  assert.equal(termsConsentTick(false, true), false);
  assert.equal(termsConsentTick(true, false), true);
  const source = readFileSync(join(process.cwd(), "src/app/member/(signed-in)/terms/page.tsx"), "utf8");
  assert.match(source, /termsConsentTick\(touched, me\.data\?\.account\.ecomm_consent\)/);
});
