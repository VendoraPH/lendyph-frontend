import "@/test-support/menu-flags-off";
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { env } from "@/config/env";
import { CDA_NAV, CIC_NAV, EXECUTIVE_DASHBOARD_NAV, INTERBRANCH_TRANSFERS_NAV, LINDA_SETTINGS_NAV, MEMBER_PORTAL_NAV, PENALTIES_SETTINGS_NAV, SIDEBAR_NAV, navChildAllowed, navItemAllowed, navItemHref, navItemMatches } from "./navigation";

const read = (path: string) => readFileSync(resolve(process.cwd(), path), "utf8");
const LAYOUT = "src/app/(app)/credit-scoring/layout.tsx";

test("Credit Scoring is off when its flag is false", () => {
  assert.equal(env.features.creditScoring, false);
  assert.equal(SIDEBAR_NAV.some((item) => item.href === "/credit-scoring"), false);
});

test("the flag is read literally, so Next inlines it into the browser bundle", () => {
  assert.match(read("src/config/env.ts"), /process\.env\.NEXT_PUBLIC_ENABLE_CREDIT_SCORING/);
});

test("every Credit Scoring route answers not found while the flag is off", () => {
  assert.equal(existsSync(resolve(process.cwd(), LAYOUT)), true);
  const layout = read(LAYOUT);
  assert.match(layout, /env\.features\.creditScoring/);
  assert.match(layout, /notFound\(\)/);
  assert.doesNotMatch(layout, /"use client"/);
});

test(".env.example documents the flag, on", () => {
  assert.match(read(".env.example"), /^NEXT_PUBLIC_ENABLE_CREDIT_SCORING=true$/m);
});

test("Opening Balances sits under Accounting, after Period Closing, for accounting:settings", () => {
  const accounting = SIDEBAR_NAV.find((item) => item.href === "/accounting");
  assert.ok(accounting?.children, "Accounting has children");
  const hrefs = accounting.children.map((child) => child.href);
  const at = hrefs.indexOf("/accounting/opening-balances");
  assert.equal(hrefs[at - 1], "/accounting/period-closing");
  assert.deepEqual(accounting.children[at], {
    title: "Opening Balances",
    href: "/accounting/opening-balances",
    permission: "accounting:settings",
  });
});

test("Allowance for Credit Losses sits under Accounting, after Opening Balances, for accounting:view", () => {
  const accounting = SIDEBAR_NAV.find((item) => item.href === "/accounting");
  assert.ok(accounting?.children, "Accounting has children");
  const hrefs = accounting.children.map((child) => child.href);
  const at = hrefs.indexOf("/accounting/allowance");
  assert.equal(hrefs[at - 1], "/accounting/opening-balances");
  assert.deepEqual(accounting.children[at], {
    title: "Allowance for Credit Losses",
    href: "/accounting/allowance",
    permission: "accounting:view",
  });
});

test("the Allowance for Credit Losses page exists and opens on accounting:view", () => {
  const page = read("src/app/(app)/accounting/allowance/page.tsx");
  assert.match(page, /<RouteGuard permission="accounting:view"/);
});

test("CDA Compliance is off when its flag is false, and its routes answer not found", () => {
  assert.equal(env.features.cda, false);
  assert.equal(SIDEBAR_NAV.some((item) => item.href === "/cda"), false);
  assert.match(read("src/config/env.ts"), /process\.env\.NEXT_PUBLIC_ENABLE_CDA/);
  assert.match(read(".env.example"), /^NEXT_PUBLIC_ENABLE_CDA=true$/m);
  const layout = read("src/app/(app)/cda/layout.tsx");
  assert.match(layout, /env\.features\.cda/);
  assert.match(layout, /notFound\(\)/);
  assert.doesNotMatch(layout, /"use client"/);
});

test("the CDA menu needs cda:view and every branch, and hides the restricted reports", () => {
  const holds = (...held: string[]) => (p: string) => held.includes(p);
  assert.equal(navItemAllowed(CDA_NAV, holds("cda:view")), false);
  assert.equal(navItemAllowed(CDA_NAV, holds("branches:view_all")), false);
  assert.equal(navItemAllowed(CDA_NAV, holds("cda:view", "branches:view_all")), true);
  const restricted = Object.fromEntries((CDA_NAV.children ?? []).filter((c) => c.permission).map((c) => [c.href, c.permission]));
  assert.deepEqual(restricted, {
    "/cda/financial-statements": "cda:view_audit",
    "/cda/performance-audit": "cda:view_audit",
    "/cda/mediation": "cda:view_mediation",
    "/cda/tax-reports": "cda:view_tax",
  });
});

test("every CDA menu link has a page", () => {
  for (const child of CDA_NAV.children ?? []) {
    const path = `src/app/(app)${child.href}/page.tsx`;
    assert.equal(existsSync(resolve(process.cwd(), path)), true, path);
  }
});

test("a section without alsoRequires opens on its permission alone", () => {
  const item = SIDEBAR_NAV.find((i) => i.href === "/reports");
  assert.ok(item);
  assert.equal(navItemAllowed(item, (p) => p === "reports:view"), true);
});

test("the Member Portal is off when its flag is false, and its staff routes answer not found", () => {
  assert.equal(env.features.memberPortal, false);
  assert.equal(SIDEBAR_NAV.some((item) => item.href === "/member-portal"), false);
  const settings = SIDEBAR_NAV.find((item) => item.href === "/settings");
  assert.equal(settings?.children?.some((c) => c.href === "/settings/member-portal"), false);
  assert.match(read("src/config/env.ts"), /process\.env\.NEXT_PUBLIC_ENABLE_MEMBER_PORTAL/);
  assert.match(read(".env.example"), /^NEXT_PUBLIC_ENABLE_MEMBER_PORTAL=true$/m);
  for (const layout of ["src/app/(app)/member-portal/layout.tsx", "src/app/(app)/settings/member-portal/layout.tsx"]) {
    const text = read(layout);
    assert.match(text, /env\.features\.memberPortal/, layout);
    assert.match(text, /notFound\(\)/, layout);
    assert.doesNotMatch(text, /"use client"/, layout);
  }
});

test("the Member Portal menu opens on any of its three page permissions, each page on its own", () => {
  const holds = (...held: string[]) => (p: string) => held.includes(p);
  assert.equal(navItemAllowed(MEMBER_PORTAL_NAV, holds()), false);
  assert.equal(navItemAllowed(MEMBER_PORTAL_NAV, holds("member_portal:settings")), false);
  for (const p of ["member_portal:view", "member_portal:requests", "member_portal:announcements"]) {
    assert.equal(navItemAllowed(MEMBER_PORTAL_NAV, holds(p)), true, p);
  }
  assert.deepEqual(
    (MEMBER_PORTAL_NAV.children ?? []).map((c) => [c.href, c.permission]),
    [
      ["/member-portal", "member_portal:view"],
      ["/member-portal/requests", "member_portal:requests"],
      ["/member-portal/announcements", "member_portal:announcements"],
    ],
  );
});

test("each Member Portal staff page is guarded by the permission its menu entry names", () => {
  const pages: [string, string][] = [
    ["src/app/(app)/member-portal/page.tsx", "member_portal:view"],
    ["src/app/(app)/member-portal/requests/page.tsx", "member_portal:requests"],
    ["src/app/(app)/member-portal/requests/[id]/page.tsx", "member_portal:requests"],
    ["src/app/(app)/member-portal/announcements/page.tsx", "member_portal:announcements"],
    ["src/app/(app)/settings/member-portal/page.tsx", "member_portal:settings"],
  ];
  for (const [page, permission] of pages) {
    assert.match(read(page), new RegExp(`<RouteGuard permission="${permission}"`), page);
  }
});

test("the staff notice links lead to pages that exist", () => {
  // RequestAlerts links `/member-portal/requests/{id}`; PortalStaffAlerts `/borrowers/{id}`.
  assert.equal(existsSync(resolve(process.cwd(), "src/app/(app)/member-portal/requests/[id]/page.tsx")), true);
  assert.equal(existsSync(resolve(process.cwd(), "src/app/(app)/borrowers/[id]/page.tsx")), true);
});

test("the Member Portal's own link opens the first page the user can open", () => {
  const holds = (...held: string[]) => (p: string) => held.includes(p);
  assert.equal(navItemHref(MEMBER_PORTAL_NAV, holds("member_portal:view", "member_portal:requests")), "/member-portal");
  assert.equal(navItemHref(MEMBER_PORTAL_NAV, holds("member_portal:requests")), "/member-portal/requests");
  assert.equal(navItemHref(MEMBER_PORTAL_NAV, holds("member_portal:announcements")), "/member-portal/announcements");
  assert.equal(navItemHref(CDA_NAV, holds("cda:view")), "/cda");
});

test("Settings → Member Portal also needs every branch, as its page does", () => {
  const holds = (...held: string[]) => (p: string) => held.includes(p);
  const child = { title: "Member Portal", href: "/settings/member-portal", permission: "member_portal:settings" as const, alsoRequires: ["branches:view_all" as const] };
  assert.equal(navChildAllowed(child, holds("member_portal:settings")), false);
  assert.equal(navChildAllowed(child, holds("member_portal:settings", "branches:view_all")), true);
  assert.equal(navChildAllowed({ title: "Profile", href: "/settings/profile" }, holds()), true);
});

test("Settings → Penalties is off when its flag is false, and its route answers not found", () => {
  assert.equal(env.features.penaltyConfigs, false);
  const settings = SIDEBAR_NAV.find((item) => item.href === "/settings");
  assert.equal(settings?.children?.some((c) => c.href === "/settings/penalties"), false);
  const layout = read("src/app/(app)/settings/penalties/layout.tsx");
  assert.match(layout, /env\.features\.penaltyConfigs/);
  assert.match(layout, /notFound\(\)/);
  assert.doesNotMatch(layout, /"use client"/);
  assert.match(read("src/constants/navigation.ts"), /env\.features\.penaltyConfigs \? \[PENALTIES_SETTINGS_NAV\]/);
});

test("Settings → Penalties needs penalties:view, as its page does", () => {
  const holds = (...held: string[]) => (p: string) => held.includes(p);
  assert.equal(navChildAllowed(PENALTIES_SETTINGS_NAV, holds()), false);
  assert.equal(navChildAllowed(PENALTIES_SETTINGS_NAV, holds("penalties:view")), true);
  assert.match(read("src/app/(app)/settings/penalties/page.tsx"), /<RouteGuard permission="penalties:view"/);
});

test("Settings → Linda is off when its flag is false, and its route answers not found", () => {
  assert.equal(env.features.linda, false);
  const settings = SIDEBAR_NAV.find((item) => item.href === "/settings");
  assert.equal(settings?.children?.some((c) => c.href === "/settings/linda"), false);
  const layout = read("src/app/(app)/settings/linda/layout.tsx");
  assert.match(layout, /env\.features\.linda/);
  assert.match(layout, /notFound\(\)/);
  assert.doesNotMatch(layout, /"use client"/);
  assert.match(read("src/constants/navigation.ts"), /env\.features\.linda \? \[LINDA_SETTINGS_NAV\]/);
});

test("the Linda menu item is off when its flag is false", () => {
  assert.equal(env.features.linda, false);
  assert.equal(SIDEBAR_NAV.some((item) => item.href === "/linda"), false);
  assert.match(read("src/constants/navigation.ts"), /env\.features\.linda \? \[LINDA_NAV\]/);
});

test("Settings → Linda needs linda:settings and every branch, as its page and the server do", () => {
  const holds = (...held: string[]) => (p: string) => held.includes(p);
  assert.equal(LINDA_SETTINGS_NAV.title, "Linda");
  assert.equal(LINDA_SETTINGS_NAV.href, "/settings/linda");
  assert.equal(navChildAllowed(LINDA_SETTINGS_NAV, holds()), false);
  assert.equal(navChildAllowed(LINDA_SETTINGS_NAV, holds("linda:use")), false);
  assert.equal(navChildAllowed(LINDA_SETTINGS_NAV, holds("linda:settings")), false);
  assert.equal(navChildAllowed(LINDA_SETTINGS_NAV, holds("branches:view_all")), false);
  assert.equal(navChildAllowed(LINDA_SETTINGS_NAV, holds("linda:settings", "branches:view_all")), true);
  const page = read("src/app/(app)/settings/linda/page.tsx");
  assert.match(page, /<RouteGuard permission="linda:settings"/);
  assert.match(page, /<RouteGuard permission="branches:view_all"/);
});

test("AMLA is off when its flag is false: no Settings link, and its routes answer not found", () => {
  assert.equal(env.features.amla, false);
  const settings = SIDEBAR_NAV.find((item) => item.href === "/settings");
  assert.equal(settings?.children?.some((c) => c.href === "/settings/amla"), false);
  assert.equal(SIDEBAR_NAV.some((item) => item.href.startsWith("/amla")), false);
  assert.match(read("src/constants/navigation.ts"), /env\.features\.amla \? \[AMLA_SETTINGS_NAV\]/);
  assert.match(read("src/constants/navigation.ts"), /env\.features\.amla \? \[AMLA_NAV\]/);
  for (const path of ["src/app/(app)/amla/layout.tsx", "src/app/(app)/settings/amla/layout.tsx"]) {
    const layout = read(path);
    assert.match(layout, /if \(!env\.features\.amla\) notFound\(\);/, path);
    assert.doesNotMatch(layout, /"use client"/, path);
  }
});

test("Executive Dashboard is its own menu item right below Dashboard, behind its flag", () => {
  assert.equal(EXECUTIVE_DASHBOARD_NAV.title, "Executive Dashboard");
  assert.equal(EXECUTIVE_DASHBOARD_NAV.href, "/dashboard/executive");
  assert.equal(EXECUTIVE_DASHBOARD_NAV.icon3d, "icon-trend");
  // The flag is off in this file, so the item isn't listed.
  assert.equal(env.features.executiveDashboard, false);
  assert.equal(SIDEBAR_NAV.some((item) => item.href === "/dashboard/executive"), false);
  // Listed straight after Dashboard when the flag is on.
  assert.match(
    read("src/constants/navigation.ts"),
    /permission: "dashboard:view",\s*\},\s*\.\.\.\(env\.features\.executiveDashboard \? \[EXECUTIVE_DASHBOARD_NAV\] : \[\]\),/,
  );
});

test("Executive Dashboard shows only to holders of dashboard:analytics, the page's own permission", () => {
  const holds = (...held: string[]) => (p: string) => held.includes(p);
  assert.equal(navItemAllowed(EXECUTIVE_DASHBOARD_NAV, holds("dashboard:view")), false);
  assert.equal(navItemAllowed(EXECUTIVE_DASHBOARD_NAV, holds("dashboard:analytics")), true);
  assert.match(read("src/constants/navigation.ts"), /permission: EXECUTIVE_DASHBOARD_PERMISSION,/);
});

test("on the Executive Dashboard only its own item is highlighted, not Dashboard as well", () => {
  const menu = [{ href: "/dashboard" }, { href: "/dashboard/executive" }, { href: "/loans" }];
  assert.equal(navItemMatches("/dashboard/executive", "/dashboard", menu), false);
  assert.equal(navItemMatches("/dashboard/executive", "/dashboard/executive", menu), true);
  assert.equal(navItemMatches("/dashboard", "/dashboard", menu), true);
  assert.equal(navItemMatches("/loans/12", "/loans", menu), true);
  assert.equal(navItemMatches("/loansx", "/loans", menu), false);
  assert.match(read("src/components/layout/sidebar.tsx"), /navItemMatches\(pathname, item\.href\)/);
});

test("Accounting → Interbranch Transfers sits under Cash & Bank, only while the multi-branch flag is on", () => {
  assert.equal(env.features.multiBranch, false);
  const accounting = SIDEBAR_NAV.find((item) => item.href === "/accounting");
  assert.equal(accounting?.children?.some((c) => c.href === "/accounting/interbranch-transfers"), false);
  const nav = read("src/constants/navigation.ts");
  assert.match(
    nav,
    /\{ title: "Cash & Bank", href: "\/accounting\/cash-bank", permission: "cash_accounts:view" \},\s*\.\.\.\(env\.features\.multiBranch \? \[INTERBRANCH_TRANSFERS_NAV\] : \[\]\),/,
  );
  const layout = read("src/app/(app)/accounting/interbranch-transfers/layout.tsx");
  assert.match(layout, /env\.features\.multiBranch/);
  assert.match(layout, /notFound\(\)/);
  assert.doesNotMatch(layout, /"use client"/);
});

test("Interbranch Transfers needs interbranch_transfers:view, as its page does", () => {
  const holds = (...held: string[]) => (p: string) => held.includes(p);
  assert.equal(INTERBRANCH_TRANSFERS_NAV.title, "Interbranch Transfers");
  assert.equal(navChildAllowed(INTERBRANCH_TRANSFERS_NAV, holds()), false);
  assert.equal(navChildAllowed(INTERBRANCH_TRANSFERS_NAV, holds("interbranch_transfers:view")), true);
  assert.match(
    read("src/app/(app)/accounting/interbranch-transfers/page.tsx"),
    /<RouteGuard permission="interbranch_transfers:view"/,
  );
});

test("CIC reporting is off when its flag is false: no menu, no Settings link, and its routes answer not found", () => {
  assert.equal(env.features.cic, false);
  assert.equal(SIDEBAR_NAV.some((item) => item.href === "/cic"), false);
  const settings = SIDEBAR_NAV.find((item) => item.href === "/settings");
  assert.equal(settings?.children?.some((c) => c.href === "/settings/cic"), false);
  assert.match(read("src/config/env.ts"), /cic: parseBoolEnvValue\(process\.env\.NEXT_PUBLIC_ENABLE_CIC, MENU_DEFAULT\)/);
  assert.match(read(".env.example"), /^NEXT_PUBLIC_ENABLE_CIC=true$/m);
  assert.match(read("src/constants/navigation.ts"), /env\.features\.cic \? \[CIC_NAV\]/);
  const layout = read("src/app/(app)/cic/layout.tsx");
  assert.match(layout, /env\.features\.cic/);
  assert.match(layout, /notFound\(\)/);
  assert.doesNotMatch(layout, /"use client"/);
  assert.match(read("src/app/(app)/settings/cic/layout.tsx"), /export \{ default \} from "@\/app\/\(app\)\/cic\/layout"/);
});

test("the CIC menu needs cic:view and every branch, and Generate Report needs cic:prepare", () => {
  const holds = (...held: string[]) => (p: string) => held.includes(p);
  assert.equal(navItemAllowed(CIC_NAV, holds("cic:view")), false);
  assert.equal(navItemAllowed(CIC_NAV, holds("branches:view_all")), false);
  assert.equal(navItemAllowed(CIC_NAV, holds("cic:view", "branches:view_all")), true);
  const generate = CIC_NAV.children?.find((c) => c.href === "/cic/generate");
  assert.ok(generate);
  assert.equal(navChildAllowed(generate, holds("cic:view", "branches:view_all")), false);
  assert.equal(navChildAllowed(generate, holds("cic:prepare", "branches:view_all")), true);
});

test("every CIC menu link has a page, guarded by every branch and the permission its entry names", () => {
  for (const child of CIC_NAV.children ?? []) {
    const path = `src/app/(app)${child.href}/page.tsx`;
    assert.equal(existsSync(resolve(process.cwd(), path)), true, path);
    assert.match(read(path), new RegExp(`<CicGuard permission="${child.permission}"`), path);
  }
  assert.match(read("src/app/(app)/settings/cic/page.tsx"), /<CicGuard permission="cic:settings"/);
  const guard = read("src/app/(app)/cic/_components/cic-guard.tsx");
  assert.match(guard, /<RouteGuard permission="branches:view_all"/);
});
