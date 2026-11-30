import { test } from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { LiveSendingStatus } from "@/types/reminder";
import { LiveSendingBadge, liveSendingTone } from "./live-sending-status";

const render = (status: LiveSendingStatus | null | undefined) =>
  renderToStaticMarkup(createElement(LiveSendingBadge, { status }));

const ON: LiveSendingStatus = { state: "on", label: "Live sending: on" };
const OFF: LiveSendingStatus = { state: "off", label: "Live sending: off (waiting for sign-off)" };
const KEY_MISSING: LiveSendingStatus = { state: "key_missing", label: "Live sending: key missing" };

test("on shows the server's label, styled positive", () => {
  const html = render(ON);
  assert.match(html, /Live sending: on/);
  assert.match(html, /data-state="on"/);
  assert.match(html, /bg-green-100/);
});

test("off shows the server's label, styled neutral", () => {
  const html = render(OFF);
  assert.match(html, /Live sending: off \(waiting for sign-off\)/);
  assert.match(html, /data-state="off"/);
  assert.match(html, /bg-slate-100/);
  assert.doesNotMatch(html, /bg-green-100|bg-amber-100/);
});

test("a missing key shows the server's label, styled as a warning", () => {
  const html = render(KEY_MISSING);
  assert.match(html, /Live sending: key missing/);
  assert.match(html, /data-state="key_missing"/);
  assert.match(html, /bg-amber-100/);
});

test("the label is always the server's own words, never built in the browser", () => {
  const html = render({ state: "off", label: "Sending paused by the administrator" });
  assert.match(html, /Sending paused by the administrator/);
  assert.doesNotMatch(html, /Live sending/);
});

test("nothing shows when an older server leaves the field out", () => {
  assert.equal(render(undefined), "");
  assert.equal(render(null), "");
  assert.equal(render({ state: "on", label: "" }), "");
});

test("a state this screen doesn't know yet reads neutral", () => {
  assert.equal(liveSendingTone("paused"), liveSendingTone("off"));
  assert.equal(liveSendingTone("toString"), liveSendingTone("off"));
  assert.match(render({ state: "paused" as LiveSendingStatus["state"], label: "Live sending: paused" }), /bg-slate-100/);
});
