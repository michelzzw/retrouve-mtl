import assert from "node:assert/strict";
import test from "node:test";
import { contactCopy, accountPage, claimantContactFields, ownerContactForm, publishContactFields } from "../public/contact-views.mjs";

const escape = (value) => String(value).replace(/[&<>"]/g, (character) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;"
})[character]);
const ui = (locale) => ({
  escape,
  t: (key, values = {}) => escape((contactCopy[locale][key] ?? key).replace(/\{(\w+)\}/g, (_, name) => values[name] ?? ""))
});

test("publishing and opening a conversation require a private guest email field", () => {
  for (const locale of ["en", "fr"]) {
    const state = { draft: { contactEmail: "draft@example.test" }, claimEmail: "claim@example.test", route: { id: "target" } };
    assert.match(publishContactFields(state, ui(locale)), /name="contactEmail" type="email"[^>]*draft@example\.test[^>]*required/);
    assert.match(claimantContactFields(state, ui(locale)), /name="contactEmail" type="email"[^>]*claim@example\.test[^>]*required/);
    const verified = { ...state, identity: { verifiedEmail: "private@example.test" } };
    assert.doesNotMatch(publishContactFields(verified, ui(locale)), /private@example\.test|name="contactEmail"/);
    assert.doesNotMatch(claimantContactFields(verified, ui(locale)), /private@example\.test|name="contactEmail"/);
    assert.equal(claimantContactFields({ ...state, threads: [{ listingId: "target", mine: true }] }, ui(locale)), "");
    assert.match(claimantContactFields({ ...state, threads: [{ listingId: "target", mine: false }] }, ui(locale)), /name="contactEmail"/);
  }
});

test("the owner-only form edits private contact without echoing stored addresses", () => {
  const listing = { id: "target", contactEmail: "stored@example.test", hasContact: true };
  assert.equal(ownerContactForm(listing, {}, ui("en")), "");
  const form = ownerContactForm({ ...listing, mine: true }, {}, ui("en"));
  assert.match(form, /id="listing-contact-form"/);
  assert.match(form, /name="contactEmail" type="email"[^>]*value=""/);
  assert.doesNotMatch(form, /stored@example\.test/);
  const legacy = ownerContactForm({ ...listing, hasContact: false, mine: true }, {}, ui("fr"));
  assert.match(legacy, /name="contactEmail" type="email"[^>]*required/);
});

test("email options cover a passwordless account, verified guest, and delivery outage", () => {
  const options = accountPage({ identity: { demoAuth: true }, authDraft: { mode: "verify" } }, ui("en"));
  assert.match(options, /id="account-code-form"/);
  assert.match(options, /name="mode" value="verify" checked/);
  assert.match(options, /@example\.test/);
  assert.doesNotMatch(options, /account-notifications/);
  const code = accountPage({
    identity: { demoAuth: true }, authDraft: { phase: "code", mode: "login", email: "<unsafe>@example.test", demoCode: "ABCD2345" }
  }, ui("fr"));
  assert.match(code, /id="account-verify-form"/);
  assert.match(code, /&lt;unsafe&gt;@example\.test/);
  assert.match(code, /<code>ABCD2345<\/code>/);
  assert.match(code, /name="adoptGuest"[^>]*checked/);
  const unavailable = accountPage({ identity: { mailAvailable: false } }, ui("en"));
  assert.doesNotMatch(unavailable, /id="account-code-form"/);
  assert.match(unavailable, /You can still post and send messages as a guest/);
});

test("only verified identities see settings and the checkbox starts unchecked", () => {
  const verified = { verifiedEmail: "verify@example.test", mailAvailable: true };
  const html = accountPage({ identity: verified }, ui("fr"));
  assert.match(html, /id="account-prefs-form"/);
  assert.match(html, /data-action="account-logout"/);
  assert.match(html, /id="account-notifications" aria-describedby="account-notify-help"/);
  const demo = accountPage({ identity: { ...verified, mailAvailable: false } }, ui("fr"));
  assert.match(demo, /id="account-notifications" disabled/);
  const checked = accountPage({ identity: { ...verified, emailNotifications: true } }, ui("en"));
  assert.match(checked, /id="account-notifications" checked/);
});
