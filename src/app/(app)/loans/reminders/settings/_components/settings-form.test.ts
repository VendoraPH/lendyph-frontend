import { test } from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { LiveSendingStatus, ReminderSettings } from "@/types/reminder";
import { SettingsForm } from "./settings-form";

const SETTINGS: ReminderSettings = {
  enabled: false,
  test_mode: true,
  timezone: "Asia/Manila",
  default_send_time: "09:00",
  channels: { sms: true, email: false },
  contact_hours: { start: "08:00", end: "20:00" },
  retry: { max_attempts: 2, delay_minutes: 30 },
  sms_provider: { provider: "semaphore", sender_id: "COOP", has_credentials: true, cost_per_segment: null },
  email_provider: { provider: null, sender_name: "", sender_email: "", reply_to: null, has_credentials: false },
  payment_instructions: "",
  branches: [],
};

const render = (live_sending?: LiveSendingStatus) =>
  renderToStaticMarkup(createElement(SettingsForm, { settings: { ...SETTINGS, live_sending }, onSaved: () => {} }));

test("the General section shows the server's live-sending label for each state", () => {
  for (const status of [
    { state: "on", label: "Live sending: on" },
    { state: "off", label: "Live sending: off (waiting for sign-off)" },
    { state: "key_missing", label: "Live sending: key missing" },
  ] satisfies LiveSendingStatus[]) {
    const html = render(status);
    assert.ok(html.includes(status.label), html);
    assert.match(html, new RegExp(`data-state="${status.state}"`));
  }
});

test("an older server without live_sending shows no live-sending status", () => {
  const html = render(undefined);
  assert.doesNotMatch(html, /Live sending|data-state="(?:on|off|key_missing)"/);
  assert.match(html, /Send automated reminders/);
});
