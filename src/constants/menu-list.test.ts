/**
 * `menu-list.json` is the side menu written out as plain data: every item, in
 * menu order, with what a user needs to see it. The backend keeps a copy, so
 * that Linda's guides can't name a page that no longer exists. Only this test
 * reads the file here; the app builds its menu from `navigation.ts`.
 *
 * An item needs one of `needsAnyOf` and all of `needsAllOf`, its section's own
 * permission included. Settings lists `settings:view`, though it also opens for
 * anyone who can open one of its pages.
 */
import { before, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import type { Permission } from "@/types";
import type { NavItem, NavSubItem } from "./navigation";

interface MenuEntry {
  title: string;
  parents: string[];
  route: string;
  needsAnyOf: Permission[];
  needsAllOf: Permission[];
}

const FILE = "src/constants/menu-list.json";

let nav: typeof import("./navigation");

// The list holds every item any site can have, so every feature is on before
// the menu is built. Each test file runs in its own process.
before(async () => {
  const { env } = await import("@/config/env");
  for (const key of Object.keys(env.features) as (keyof typeof env.features)[]) env.features[key] = true;
  nav = await import("./navigation");
});

const list = <T>(value: T | readonly T[] | undefined): T[] =>
  value === undefined ? [] : Array.isArray(value) ? [...value] : [value as T];

function entryFor(item: NavItem, child?: NavSubItem): MenuEntry {
  const sectionAnyOf = item.anyOf ?? [item.permission];
  const anyOf = child?.permission ? list(child.permission) : sectionAnyOf;
  // A section that opens for any of its pages asks nothing more of them.
  const sectionNeeds = item.anyOf || item.opensForItsPages ? [] : [item.permission];
  const allOf = [...sectionNeeds, ...list(item.alsoRequires), ...list(child?.alsoRequires)];
  return {
    title: child?.title ?? item.title,
    parents: child ? [item.title] : [],
    route: child?.href ?? item.href,
    needsAnyOf: [...new Set(anyOf)].sort(),
    needsAllOf: [...new Set(allOf)].filter((p) => anyOf.length > 1 || p !== anyOf[0]).sort(),
  };
}

const menuEntries = (): MenuEntry[] =>
  nav.SIDEBAR_NAV.flatMap((item) => [entryFor(item), ...(item.children ?? []).map((child) => entryFor(item, child))]);

const line = (entry: MenuEntry) => JSON.stringify(entry);
const fileText = (entries: MenuEntry[]) => `[\n${entries.map((e) => `  ${line(e)}`).join(",\n")}\n]\n`;
const nameOf = (entry: MenuEntry) => [...entry.parents, entry.title].join(" → ");
const label = (entry: MenuEntry) => `"${nameOf(entry)}" (${entry.route})`;
const needs = (entry: MenuEntry) =>
  `any of [${entry.needsAnyOf.join(", ")}] and all of [${entry.needsAllOf.join(", ")}]`;

/** What differs between the file and the menu, one plain sentence per item. */
function differences(file: MenuEntry[], menu: MenuEntry[]): string[] {
  const found: string[] = [];
  const say = (what: string, now: MenuEntry) => found.push(`${what}\n    Its line should read: ${line(now)}`);
  const added = menu.filter((now) => !file.some((was) => nameOf(was) === nameOf(now)));
  const gone = file.filter((was) => !menu.some((now) => nameOf(now) === nameOf(was)));

  for (const now of added) {
    const at = gone.findIndex((was) => was.route === now.route && was.parents.length === now.parents.length);
    if (at < 0) {
      const before = menu[menu.indexOf(now) - 1];
      say(`Added to the menu: ${label(now)}, ${before ? `after "${nameOf(before)}"` : "first"}.`, now);
      continue;
    }
    const [was] = gone.splice(at, 1);
    say(`Renamed or moved: "${nameOf(was)}" is now ${label(now)}.`, now);
    if (needs(was) !== needs(now)) say(`Permission changed: ${label(now)} needed ${needs(was)}, now ${needs(now)}.`, now);
  }
  for (const was of gone) found.push(`Removed from the menu: ${label(was)}. Delete its line in the file.`);

  for (const now of menu) {
    const was = file.find((entry) => nameOf(entry) === nameOf(now));
    if (!was) continue;
    if (was.route !== now.route) say(`Page address changed: ${label(now)} was ${was.route}.`, now);
    if (needs(was) !== needs(now)) say(`Permission changed: ${label(now)} needed ${needs(was)}, now ${needs(now)}.`, now);
  }

  if (found.length === 0) {
    const at = menu.findIndex((now, i) => i < file.length && nameOf(now) !== nameOf(file[i]));
    if (at >= 0) found.push(`Order changed: the menu has ${label(menu[at])} where the file has ${label(file[at])}.`);
  }
  return found;
}

test("menu-list.json matches the side menu", () => {
  const text = readFileSync(new URL("./menu-list.json", import.meta.url), "utf8");
  const menu = menuEntries();
  const found = differences(JSON.parse(text) as MenuEntry[], menu);
  if (found.length > 0) {
    assert.fail(
      `The side menu and ${FILE} differ:\n\n- ${found.join("\n- ")}\n\n` +
        `If the menu change is meant, update ${FILE}, and update the backend's copy of it ` +
        `(lendyph-backend) in the same piece of work.\n`,
    );
  }
  assert.equal(text, fileText(menu), `${FILE} holds the right items; keep it to one item per line, each listed once`);
});

test("what an item lists is what the side menu asks for", () => {
  const shows = (item: NavItem, child: NavSubItem | undefined, held: Permission[]) => {
    const can = (permission: Permission) => held.includes(permission);
    return nav.navItemAllowed(item, can) && (!child || nav.navChildAllowed(child, can));
  };
  for (const item of nav.SIDEBAR_NAV) {
    for (const child of [undefined, ...(item.children ?? [])]) {
      const entry = entryFor(item, child);
      for (const one of entry.needsAnyOf) {
        const held = [one, ...entry.needsAllOf];
        assert.ok(shows(item, child, held), `${label(entry)} should show with ${held.join(", ")}`);
        for (const missing of entry.needsAllOf.filter((p) => p !== one)) {
          const less = held.filter((p) => p !== missing);
          assert.equal(shows(item, child, less), false, `${label(entry)} should not show without ${missing}`);
        }
      }
    }
  }
});
