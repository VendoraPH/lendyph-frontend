import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { LINDA_HEADER_BUTTONS, isLindaPage, lindaAvailable, lindaFabLabel, lindaFabVisible } from "@/lib/linda";

const read = (path: string) => readFileSync(resolve(process.cwd(), path), "utf8");
const holds = (...held: string[]) => (p: string) => held.includes(p);
const shown = {
  available: lindaAvailable(true, holds("linda:use", "branches:view_all")),
  pathname: "/dashboard",
  open: false,
  expanded: false,
};

test("the floating button shows on every page for a user who may ask Linda", () => {
  assert.equal(lindaFabVisible(shown), true);
  assert.equal(lindaFabVisible({ ...shown, pathname: "/loans/12" }), true);
});

test("the floating button needs the build flag, linda:use and branches:view_all", () => {
  const available = (enabled: boolean, ...held: string[]) => lindaAvailable(enabled, holds(...held));
  assert.equal(lindaFabVisible({ ...shown, available: available(false, "linda:use", "branches:view_all") }), false);
  assert.equal(lindaFabVisible({ ...shown, available: available(true) }), false);
  assert.equal(lindaFabVisible({ ...shown, available: available(true, "linda:settings", "branches:view_all") }), false);
  assert.equal(lindaFabVisible({ ...shown, available: available(true, "linda:use") }), false);
});

test("the floating button hides on /linda, which is Linda already", () => {
  assert.equal(lindaFabVisible({ ...shown, pathname: "/linda" }), false);
  assert.equal(lindaFabVisible({ ...shown, pathname: "/linda/" }), false);
  assert.equal(lindaFabVisible({ ...shown, pathname: "/settings/linda" }), true);
  assert.equal(lindaFabVisible({ ...shown, pathname: "/lindafoo" }), true);
  assert.equal(isLindaPage(null), false);
});

test("the floating button hides while the panel or the expanded chat is open", () => {
  assert.equal(lindaFabVisible({ ...shown, open: true }), false);
  assert.equal(lindaFabVisible({ ...shown, expanded: true }), false);
});

test("the header button is gone: the floating button replaces it", () => {
  assert.equal(existsSync(resolve(process.cwd(), "src/components/linda/linda-trigger.tsx")), false);
  const header = read("src/components/layout/header.tsx");
  assert.doesNotMatch(header, /LindaTrigger|linda-trigger/);
});

test("the floating button is mounted in the app shell beside the panel, inside the Linda gate", () => {
  const layout = read("src/app/(app)/layout.tsx");
  assert.match(layout, /<LindaPanel \/>/);
  assert.match(layout, /<LindaFab \/>/);
  const fab = read("src/components/linda/linda-fab.tsx");
  assert.match(fab, /<LindaGate>/);
  assert.doesNotMatch(fab, /env\.features\.linda/);
  assert.match(fab, /lindaFabVisible\(/);
  assert.match(fab, /useLindaAvailable\(\)/);
  // FE-S's clearance hook: pinned controls keep clear of the button while it shows.
  assert.match(fab, /data-linda-fab/);
  assert.match(fab, /\[data-app-shell\]/);
  assert.match(fab, /aria-label=\{label\}/);
  assert.match(fab, /lindaFabLabel\(/);
  assert.match(fab, /\/linda\/linda-face-128\.webp/);
});

test("the button's tooltip shows above it, right-aligned, clear of a list's pagination bar", () => {
  // Beside the button (side="left") it sat level with the pagination bar and
  // covered its next-page button after Esc returned focus to Linda's button.
  const fab = read("src/components/linda/linda-fab.tsx");
  assert.match(fab, /<TooltipContent side="top" align="end">\{label\}<\/TooltipContent>/);
});

test("the floating button reads \"Ask Linda\", and says a minimized conversation is kept", () => {
  assert.equal(lindaFabLabel(false), "Ask Linda");
  assert.match(lindaFabLabel(true), /conversation is kept/);
});

test("the panel and the dialog each have Minimize, apart from Close, both named for screen readers", () => {
  assert.match(LINDA_HEADER_BUTTONS.minimize.label, /^Minimize Linda/);
  assert.match(LINDA_HEADER_BUTTONS.minimize.label, /keep this conversation/);
  assert.match(LINDA_HEADER_BUTTONS.close.label, /^Close Linda/);
  assert.match(LINDA_HEADER_BUTTONS.close.label, /clear this conversation/);
  for (const file of ["src/components/linda/linda-panel.tsx", "src/components/linda/linda-modal.tsx"]) {
    const src = read(file);
    assert.match(src, /onClick=\{minimize\}\s+aria-label=\{LINDA_HEADER_BUTTONS\.minimize\.label\}/, file);
    assert.match(src, /onClick=\{close\}\s+aria-label=\{LINDA_HEADER_BUTTONS\.close\.label\}/, file);
  }
});

test("a link followed from an answer minimizes Linda, in the panel, the dialog and on phones alike", () => {
  // One wiring for every place the conversation shows, so no layout can leave
  // the pop-up over the report the link opened (Linda Final QA, 2026-11-29).
  const conversation = read("src/components/linda/linda-conversation.tsx");
  assert.match(conversation, /const onNavigate = useLindaStore\(\(s\) => s\.minimize\)/);
  assert.match(conversation, /<LindaReplyView reply=\{m\.reply\} onNavigate=\{onNavigate\} \/>/);
  for (const file of [
    "src/components/linda/linda-panel.tsx",
    "src/components/linda/linda-modal.tsx",
    "src/app/(app)/linda/page.tsx",
  ]) {
    assert.doesNotMatch(read(file), /onNavigate=/, `${file} can't override it`);
  }
  const reply = read("src/components/linda/linda-reply.tsx");
  assert.equal(reply.match(/onClick=\{onNavigate\}/g)?.length, 2, "both kinds of link in an answer");
});

test("a control under the desktop pop-up that takes focus minimizes Linda, and focus stays on it", () => {
  const focus = read("src/components/linda/use-linda-panel-focus.ts");
  assert.match(focus, /addEventListener\("focusin"/);
  assert.match(focus, /hiddenUnderPanel\(target, panel\)\) minimize\(\)/);
  assert.match(focus, /if \(!open \|\| modal \|\| !panel\) return;/);
  assert.match(read("src/components/linda/linda-panel.tsx"), /useLindaPanelFocus\(panelRef, inputRef, open, modal, minimize\)/);
});

test("focus returns to the floating button when Linda closes", () => {
  const focus = read("src/components/linda/use-linda-panel-focus.ts");
  assert.match(focus, /LINDA_FAB_ID = "linda-fab"/);
  assert.doesNotMatch(focus, /linda-trigger/);
  assert.match(read("src/components/linda/linda-fab.tsx"), /id=\{LINDA_FAB_ID\}/);
});

test("Linda shows her own face, never the old sparkle mark", () => {
  assert.equal(existsSync(resolve(process.cwd(), "src/components/linda/linda-mark.tsx")), false);
  const avatar = read("src/components/linda/linda-avatar.tsx");
  assert.match(avatar, /\/linda\/linda-face-64\.webp/);
  assert.match(avatar, /alt=/);
});

test("the panel can open the same conversation in a large dialog", () => {
  const panel = read("src/components/linda/linda-panel.tsx");
  assert.match(panel, /aria-label="Expand chat"/);
  assert.match(panel, /Maximize2/);
  const modal = read("src/components/linda/linda-modal.tsx");
  assert.match(modal, /size="full"/);
  assert.match(modal, /max-w-\[960px\]/);
  assert.match(modal, /85dvh/);
  assert.match(modal, /<LindaGate>|LindaGate/);
});
