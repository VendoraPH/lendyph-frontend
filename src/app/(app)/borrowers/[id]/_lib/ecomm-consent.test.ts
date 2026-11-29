import test from "node:test";
import assert from "node:assert/strict";
import { staffConsentOffer } from "./ecomm-consent";

const TEXT = { version: "2026-11", body: "I agree to receive notices electronically." };
const BASE = { has_portal_account: true, ecomm_consent: false, consented_at: null, can_give: true, consent: TEXT };

test("a member who agreed can have the withdrawal recorded", () => {
  assert.equal(staffConsentOffer({ ...BASE, ecomm_consent: true, consented_at: "2026-11-29T02:00:00Z" }).action, "withdraw");
  assert.equal(staffConsentOffer({ ...BASE, ecomm_consent: true, can_give: false, consent: null }).action, "withdraw");
});

test("a consent is offered only when the server says one can be given", () => {
  assert.equal(staffConsentOffer(BASE).action, "give");
  assert.equal(staffConsentOffer({ ...BASE, can_give: false }).action, "none");
  assert.match(staffConsentOffer({ ...BASE, can_give: false, consent: null }).message, /No consent text is published/);
});

test("a member without a portal account is told to be invited first", () => {
  const offer = staffConsentOffer({ ...BASE, has_portal_account: false, can_give: false });
  assert.equal(offer.action, "none");
  assert.match(offer.message, /invite them to the portal first/);
});
