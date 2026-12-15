/**
 * Runtime feature switches (Vendora Settings Link, wave 2). A feature is on
 * when this build's flag is on AND the site's switch (`GET /modules`) is on:
 * the build flag is the ceiling, and Vendora CRM can only switch a feature
 * off, or back on within it, without a rebuild.
 *
 * Until the site answers, the build flag stands, so nothing flashes off then
 * on. A key the answer leaves out keeps its build flag too. Pure, so it runs
 * under `tsx --test`.
 */
import { env } from "@/config/env";

/** The nine editable `feature.*` keys, without the `feature.` prefix (contract §1). */
export const RUNTIME_FEATURE_KEYS = [
  "fee_formulas",
  "penalty_configs",
  "td_cash_reference",
  "cash_pledge_reference",
  "multi_branch",
  "binhs_amortization",
  "linda_open_questions",
  "amla_monitoring",
  "receipt_share_links",
] as const;

export type RuntimeFeatureKey = (typeof RUNTIME_FEATURE_KEYS)[number];

/**
 * The site's answer: each switch it sent. `member_valid_id_optional` (LLMP-5,
 * MCC only) has no build flag and ships off, so it is read on its own
 * (validIdOptional()), never through featureOn().
 */
export type ServerFeatures = Partial<Record<RuntimeFeatureKey, boolean>> & {
  member_valid_id_optional?: boolean;
};

/** Whether Add Member may save with no valid ID: only once the site said so. */
export function validIdOptional(server: ServerFeatures | null): boolean {
  return server?.member_valid_id_optional === true;
}

/**
 * Each feature's build flag. Linda's open questions and AMLA monitoring have
 * no flag of their own (their ceiling is the server's), so they follow their
 * module's: the server's value decides within it. `/modules` no longer sends
 * AMLA monitoring (contract §9: the deploy decides it), so it keeps its build
 * flag.
 */
export const FEATURE_BUILD_FLAGS: Readonly<Record<RuntimeFeatureKey, boolean>> = {
  fee_formulas: env.features.feeFormulas,
  penalty_configs: env.features.penaltyConfigs,
  td_cash_reference: env.features.timeDepositCashReference,
  cash_pledge_reference: env.features.cashPledgeReference,
  multi_branch: env.features.multiBranch,
  binhs_amortization: env.features.binhsAmortization,
  linda_open_questions: env.features.linda,
  amla_monitoring: env.features.amla,
  receipt_share_links: env.features.receiptShareLinks,
};

/** Build flag AND the site's switch; before an answer (or for a key it left out), the build flag. */
export function featureOn(
  key: RuntimeFeatureKey,
  server: ServerFeatures | null,
  buildFlags: Readonly<Record<RuntimeFeatureKey, boolean>> = FEATURE_BUILD_FLAGS,
): boolean {
  if (!buildFlags[key]) return false;
  const switched = server?.[key];
  return switched === undefined ? true : switched;
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/**
 * The switches in `GET /modules`, bare (`{features}`) or in Lendy's `{data}`
 * envelope. Only the nine known keys (and `member_valid_id_optional`) with a true or false value are kept;
 * anything else is left out, so its build flag stands. Throws when the answer
 * has no `features` object, so the last good answer is kept.
 */
export function readModulesAnswer(body: unknown): ServerFeatures {
  const outer = isObject(body) && isObject(body.data) ? body.data : body;
  if (!isObject(outer) || !isObject(outer.features)) {
    throw new Error("The server's answer wasn't what this page expected.");
  }
  const features = outer.features;
  const read: ServerFeatures = {};
  for (const key of RUNTIME_FEATURE_KEYS) {
    const value = features[key];
    if (typeof value === "boolean") read[key] = value;
  }
  // Not a build-flagged feature: kept only when the site sent true or false.
  if (typeof features.member_valid_id_optional === "boolean") {
    read.member_valid_id_optional = features.member_valid_id_optional;
  }
  return read;
}

/**
 * The pages each feature owns. A page of a switched-off feature reads not
 * found, direct URLs included (the app shell's gate); its build flag is also
 * checked by the route's own layout, so a build without it never serves it.
 */
export const FEATURE_PATHS: Readonly<Partial<Record<RuntimeFeatureKey, readonly string[]>>> = {
  penalty_configs: ["/settings/penalties"],
  multi_branch: ["/accounting/interbranch-transfers"],
  binhs_amortization: ["/loans/amortization-binhs"],
};

/** The feature a page belongs to, or null. */
export function featureForPath(pathname: string): RuntimeFeatureKey | null {
  for (const key of RUNTIME_FEATURE_KEYS) {
    const paths = FEATURE_PATHS[key] ?? [];
    if (paths.some((path) => pathname === path || pathname.startsWith(`${path}/`))) return key;
  }
  return null;
}
