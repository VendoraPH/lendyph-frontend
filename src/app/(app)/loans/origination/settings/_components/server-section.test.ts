import { test } from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { OriginationSettings } from "@/types/loan-origination";
import { ServerSection } from "./general-section";

const SERVER: OriginationSettings["server"] = {
  enabled: true,
  public_url: "https://apply.example.test",
  public_url_problem: null,
  pdf_check: "Checked with qpdf",
  scanner: "Not set up",
};

const render = (server: OriginationSettings["server"]) =>
  renderToStaticMarkup(createElement(ServerSection, { server, rulesVersion: 3, updatedBy: null, updatedAt: null }));

const ROW = "Applicant codes by text message";

test("each live-sending state shows the server's label in its own row", () => {
  const cases: [NonNullable<OriginationSettings["server"]["live_sending"]>, RegExp][] = [
    [{ state: "on", label: "Live sending: on" }, /bg-green-100/],
    [{ state: "off", label: "Live sending: off (waiting for sign-off)" }, /bg-slate-100/],
    [{ state: "key_missing", label: "Live sending: key missing" }, /bg-amber-100/],
  ];
  for (const [live_sending, tone] of cases) {
    const html = render({ ...SERVER, live_sending });
    assert.ok(html.includes(ROW), html);
    assert.ok(html.includes(live_sending.label), html);
    assert.match(html, new RegExp(`data-state="${live_sending.state}"`));
    assert.match(html, tone);
  }
});

test("an older server without live_sending shows no such row", () => {
  const html = render(SERVER);
  assert.ok(!html.includes(ROW), html);
  assert.doesNotMatch(html, /Live sending/);
  assert.match(html, /Virus scanning/);
  assert.match(html, /Revision 3/);
});
