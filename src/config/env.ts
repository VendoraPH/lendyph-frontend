/**
 * Vars whose default is a *local development* value, not a universal one.
 *
 * Every deployment must set these explicitly, because falling back is worse
 * than failing: an unset NEXT_PUBLIC_API_URL does not produce an obvious blank,
 * it produces a build that quietly points at localhost. NEXT_PUBLIC_* is inlined
 * at build time, so that wrong value is baked into the bundle, the deploy goes
 * green, and only that one tenant breaks — at runtime, in front of a client.
 *
 * Vars with a genuinely universal default (currency, timezone, token keys)
 * are deliberately absent: they are the same on every instance.
 */
const REQUIRED_IN_PRODUCTION = [
  "NEXT_PUBLIC_API_URL",
  "NEXT_PUBLIC_APP_URL",
  "NEXT_PUBLIC_APP_ENV",
  "NEXT_PUBLIC_STORAGE_URL",
] as const;

/**
 * Only fail during a production *build* or SSR — never in the browser.
 *
 * By the time code runs in a browser the value is already inlined, so if it were
 * missing the build would have failed here first. Throwing client-side could
 * only ever white-screen an app that is otherwise fine.
 */
const shouldEnforce = (): boolean =>
  typeof window === "undefined" && process.env.NODE_ENV === "production";

const getEnvVar = (key: string, defaultValue?: string): string => {
  const raw = process.env[key];

  if (
    !raw &&
    shouldEnforce() &&
    REQUIRED_IN_PRODUCTION.includes(key as never)
  ) {
    throw new Error(
      `${key} is not set. This deployment would fall back to "${defaultValue}", ` +
        `which is a local development value — set it in .env before building. ` +
        `NEXT_PUBLIC_* is inlined at build time, so editing .env after the build does nothing.`,
    );
  }

  const value = raw || defaultValue;
  if (!value) {
    console.warn(`Missing environment variable: ${key}`);
  }
  return value || "";
};

/**
 * Truthiness rule for every boolean env var: only an explicit "true" / "1" turns
 * a flag on. An unset var falls back to `defaultValue`; any other value
 * (including "") is off.
 * Takes the value rather than the key so callers that must reference
 * `process.env.SOME_VAR` literally (see `features.binhsAmortization`) can share it.
 */
const parseBoolEnvValue = (
  value: string | undefined,
  defaultValue = false,
): boolean => {
  if (value === undefined) return defaultValue;
  return value === "true" || value === "1";
};

const getBoolEnvVar = (key: string, defaultValue = false): boolean =>
  parseBoolEnvValue(process.env[key], defaultValue);

const getNumberEnvVar = (key: string, defaultValue: number): number => {
  const value = process.env[key];
  if (value === undefined) return defaultValue;
  const num = parseInt(value, 10);
  return isNaN(num) ? defaultValue : num;
};

/**
 * The side menu's modules (ClickUp 14zfbg0fb7b): on by default on every
 * deployment, so every subscriber has every menu and Settings → Menu
 * Visibility decides what shows. Set a module's flag to "false" only on a
 * deployment whose backend can't serve it yet; Menu Visibility can't switch
 * on a module the build leaves out.
 *
 * Three modules stay off by default (`MENU_HELD`): CIC (the lender's provider
 * code and CIC's answers), the Member Portal (the owner's terms text) and Loan
 * Origination (real SMS for applicants' codes). Production holds them off until
 * those sign-offs (promotion 7, 2026-11-30), and its deploy scripts leave their
 * flags unset, so a default of on would switch them on at the next promotion.
 * Staging turns them on in its own deploy scripts.
 */
const MENU_DEFAULT = true;
const MENU_HELD = false;

export const env = {
  app: {
    name: getEnvVar("NEXT_PUBLIC_APP_NAME", "Lendy.PH"),
    url: getEnvVar("NEXT_PUBLIC_APP_URL", "http://localhost:3000"),
    env: getEnvVar("NEXT_PUBLIC_APP_ENV", "development"),
    isDevelopment:
      getEnvVar("NEXT_PUBLIC_APP_ENV", "development") === "development",
    isProduction:
      getEnvVar("NEXT_PUBLIC_APP_ENV", "development") === "production",
  },
  api: {
    baseUrl: getEnvVar("NEXT_PUBLIC_API_URL", "http://localhost:8000/api"),
    // Must NOT match the Next proxy's own cap. Every browser call goes through
    // the `/api/proxy` rewrite, and Next times that hop out separately. With
    // both at 30000 the two were a dead heat on a slow mobile upload, and when
    // axios won it produced an error with no `response` — which the UI read as
    // "you appear to be offline", sending an applicant who had in fact reached
    // the server straight back to resubmit and register twice.
    //
    // This is now deliberately the SHORTER of the two: `experimental.proxyTimeout`
    // is set to 90 s in next.config.ts, so axios is the deciding party. A lost
    // response therefore arrives as ECONNABORTED and gets the "may still have
    // gone through" copy, rather than the proxy's bare 500 — which reads as
    // definitely-failed for a write that may well have committed. Raising this
    // means raising proxyTimeout with it, or the proxy silently takes the
    // decision back.
    timeout: getNumberEnvVar("NEXT_PUBLIC_API_TIMEOUT", 60000),
  },
  auth: {
    tokenKey: getEnvVar("NEXT_PUBLIC_AUTH_TOKEN_KEY", "lendy_access_token"),
    // Minutes of genuine inactivity before the idle warning appears.
    //
    // This was briefly 60, on the reasonable complaint that thirty was short
    // enough that reading a long loan page counted as idling. It is back to 30
    // by decision: these are shared cooperative workstations, and this number
    // is how long a member's name, birthdate, contact number and loan balances
    // stay readable on an unattended screen. It only governs when the browser
    // clears. The server's token is separate: it expires a fixed 30 minutes
    // after it was issued, NOT 30 minutes after its last use, and can only be
    // renewed while still valid, so SessionProvider renews it ahead of expiry
    // while the user is active (see lib/session-token.ts). This window is also
    // the fallback token lifetime for an API that does not send `expires_in`.
    //
    // If "reading a long page counts as idling" comes back, widen what counts
    // as activity rather than widening this window.
    //
    // CHANGE IT HERE, NOT IN .env. `getNumberEnvVar` reads `process.env[key]`
    // with a dynamic key, which Next cannot statically inline, so the browser
    // bundle never sees NEXT_PUBLIC_SESSION_TIMEOUT and always falls back to
    // this default. Setting it per-box does nothing client-side — the same trap
    // .env.example already documents for NEXT_PUBLIC_API_TIMEOUT.
    sessionTimeout: getNumberEnvVar("NEXT_PUBLIC_SESSION_TIMEOUT", 30),
  },
  storage: {
    url: getEnvVar("NEXT_PUBLIC_STORAGE_URL", "http://localhost:8000/storage"),
  },
  business: {
    currency: getEnvVar("NEXT_PUBLIC_CURRENCY", "PHP"),
    currencySymbol: getEnvVar("NEXT_PUBLIC_CURRENCY_SYMBOL", "₱"),
    taxRate: getNumberEnvVar("NEXT_PUBLIC_TAX_RATE", 12),
    timezone: getEnvVar("NEXT_PUBLIC_TIMEZONE", "Asia/Manila"),
  },
  features: {
    analytics: getBoolEnvVar("NEXT_PUBLIC_ENABLE_ANALYTICS", false),
    // The BINHS amortization calculator is specific to the binhs-coop client.
    // lendyph is single-tenant-per-deployment and every instance builds
    // separately, so this build-time flag keeps the page live on
    // binhs.lendyph.com while hiding it from the shared product — no client name
    // hardcoded into shared code.
    //
    // Referenced literally on purpose: Next.js inlines `NEXT_PUBLIC_*` into the
    // browser bundle only for static `process.env.X` lookups. A dynamic
    // `process.env[key]` (as `getBoolEnvVar` does) is NOT inlined and would read
    // as undefined client-side.
    binhsAmortization: parseBoolEnvValue(
      process.env.NEXT_PUBLIC_ENABLE_BINHS_AMORTIZATION,
    ),
    // Linda, the AI lending assistant (header icon and panel). A menu module:
    // on by default (MENU_DEFAULT). Literal reference for the same reason as above.
    linda: parseBoolEnvValue(process.env.NEXT_PUBLIC_ENABLE_LINDA, MENU_DEFAULT),
    // Receipt share links: "Share link" on the payment receipt and the public
    // /r/{token} page that opens one receipt, masked, without signing in. Off
    // by default until the backend serves them (RECEIPT_SHARE_LINKS_ENABLED);
    // the button also waits for the server to answer. Literal reference.
    receiptShareLinks: parseBoolEnvValue(process.env.NEXT_PUBLIC_ENABLE_RECEIPT_SHARE_LINKS),
    // Cash share capital entries numbered by the server (CSH-[admin id]-[year]-
    // [0001]): the Reference Number field locks on Cash and shows the next one.
    // Off until the backend assigns them. Literal reference, as above.
    cashPledgeReference: parseBoolEnvValue(process.env.NEXT_PUBLIC_ENABLE_CASH_PLEDGE_REFERENCE),
    // Cash time deposit placements numbered by the server (TD-[admin id]-[year]-
    // [0001]): Place Time Deposit locks the Reference field on Cash and shows
    // the next one. Off until the backend assigns them. Literal reference.
    timeDepositCashReference: parseBoolEnvValue(process.env.NEXT_PUBLIC_ENABLE_TD_CASH_REFERENCE),
    // The menu modules below are on by default (MENU_DEFAULT), or held off
    // (MENU_HELD); "false" leaves the module, its routes and its Menu
    // Visibility switch out of the build. Literal references, as above.
    // Savings & Deposits (staff side: the menu and every /savings route).
    savings: parseBoolEnvValue(process.env.NEXT_PUBLIC_ENABLE_SAVINGS, MENU_DEFAULT),
    // CDA Compliance (the annual CDA reports, registers and filings).
    cda: parseBoolEnvValue(process.env.NEXT_PUBLIC_ENABLE_CDA, MENU_DEFAULT),
    // Member Portal (members' own sign-in under /member, plus the staff portal screens).
    memberPortal: parseBoolEnvValue(process.env.NEXT_PUBLIC_ENABLE_MEMBER_PORTAL, MENU_HELD),
    // Credit Scoring; its screens read "Not connected yet" while the backend answers 501.
    creditScoring: parseBoolEnvValue(process.env.NEXT_PUBLIC_ENABLE_CREDIT_SCORING, MENU_DEFAULT),
    // CIC reporting (/cic and Settings → CIC); the backend needs CIC_ENABLED.
    cic: parseBoolEnvValue(process.env.NEXT_PUBLIC_ENABLE_CIC, MENU_HELD),
    // Loan Origination (Loans → Loan Origination and the public /apply/{token} pages).
    loanOrigination: parseBoolEnvValue(process.env.NEXT_PUBLIC_ENABLE_LOAN_ORIGINATION, MENU_HELD),
    // Formula fees written as an expression (Settings → Fees). Off by default:
    // the Formula type keeps only its rate recipe until the backend stores and
    // evaluates `formula_expression`. Literal reference, as above.
    feeFormulas: parseBoolEnvValue(process.env.NEXT_PUBLIC_ENABLE_FEE_FORMULAS),
    // Settings → Penalties: overdue-day penalty brackets assigned to loan
    // products. Off by default until the backend serves /penalty-configs.
    // While on, the loan product form shows the product's penalty source
    // instead of its Penalty Rate input. Literal reference, as above.
    penaltyConfigs: parseBoolEnvValue(process.env.NEXT_PUBLIC_ENABLE_PENALTY_CONFIGS),
    // The Executive Dashboard (/dashboard/executive and its link on the
    // Dashboard). A menu module: on by default. Literal reference, as above.
    executiveDashboard: parseBoolEnvValue(process.env.NEXT_PUBLIC_ENABLE_EXECUTIVE_DASHBOARD, MENU_DEFAULT),
    // AMLA Compliance (Phase 6: monitoring, cases, CTR and STR, screening and
    // the AMLA log). A menu module: on by default. Literal reference, as above.
    amla: parseBoolEnvValue(process.env.NEXT_PUBLIC_ENABLE_AMLA, MENU_DEFAULT),
    // Multi-branch operations (Phase 6: branch management, member transfers,
    // interbranch transfers and the branch selector). Off by default until the
    // backend serves them. Literal reference, as above.
    multiBranch: parseBoolEnvValue(process.env.NEXT_PUBLIC_ENABLE_MULTI_BRANCH),
    // The Existing Loans Registration wizard (Loans → Existing Loans, ClickUp
    // 14zfbg0fjzv). Off by default until the backend's EXISTING_LOANS_ENABLED
    // is on for the deployment; off, the menu item is gone and its routes answer
    // not found. The quick entry (`/loans/existing/new`) doesn't depend on it.
    // Literal reference, as above.
    existingLoans: parseBoolEnvValue(process.env.NEXT_PUBLIC_ENABLE_EXISTING_LOANS),
    // Settings → Vendora Billing Link (CRM sales wave S4): the site's usage feed
    // for Vendora's billing, its token, allow-list, pull log and signed monthly
    // CSV. Off by default until the backend's VENDOR_USAGE_ENABLED is on for the
    // deployment; off, the menu item is gone and the route answers not found.
    // Literal reference, as above.
    vendorUsage: parseBoolEnvValue(process.env.NEXT_PUBLIC_ENABLE_VENDOR_USAGE),
  },
  debug: {
    enabled: getBoolEnvVar("NEXT_PUBLIC_DEBUG", false),
    showErrorDetails: getBoolEnvVar("NEXT_PUBLIC_SHOW_ERROR_DETAILS", false),
  },
};
