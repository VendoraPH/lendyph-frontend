/**
 * Step 2's co-makers, collateral and account officer (backend Wave 2): what
 * each picker offers and says, and the ids that go up. The server checks every
 * pick against the member it holds; these only shape the screen. Pure, so it
 * runs under `tsx --test`.
 */
import type { MemberOption } from "@/hooks/use-member-search";
import type { RegistrationCoMaker } from "@/types/existing-loan-registration";
import { collateralLock } from "@/lib/collateral-lock";
import { loanNumberLabel } from "@/lib/loan-number";
import type { Collateral, CollateralType } from "@/types/collateral";

/** What the collateral list says instead of its rows, by what the user may do. */
export const COLLATERAL_NEEDS_UPDATE = "Pledging collateral needs the permission to update collaterals.";
export const COLLATERAL_NEEDS_VIEW = "Your role can't view collaterals, so none can be pledged here.";
export const COLLATERAL_NEEDS_MEMBER = "Choose the member first: only the member's own collaterals can be pledged.";

/** The co-maker list's note for a role that can't search members. */
export const CO_MAKERS_NEED_VIEW = "Your role can't view members, so co-makers can't be picked here.";

/** A saved co-maker whose name couldn't be read. */
export const CO_MAKER_ON_FILE = "Co-maker on file";

/** The officer picker's hint while no member is chosen. */
export const OFFICER_NEEDS_MEMBER = "Choose the member first: the account officer is picked from the member's branch.";

export interface CollateralChoice {
  id: number;
  /** The type's name and the collateral's own detail, as the register reads it. */
  label: string;
  /** Another active loan holding it, in words; null when it's free (or the server didn't say). */
  heldBy: string | null;
}

/**
 * The member's collaterals as choices. One held by an active loan can't be
 * pledged again (the server refuses it), so it says which loan holds it; one
 * already on this draft stays choosable, so it can be taken off.
 */
export function collateralChoices(
  collaterals: readonly Collateral[],
  types: readonly CollateralType[],
  picked: readonly number[],
): CollateralChoice[] {
  const typeName = new Map(types.map((t) => [t.id, t.name]));
  return collaterals.map((c) => {
    const lock = collateralLock(c);
    const holders = lock.state === "held" ? lock.holders.map((loan) => loanNumberLabel(loan)) : [];
    const name = typeName.get(c.collateral_type_id) ?? "Collateral";
    const detail = c.detail_value?.trim();
    return {
      id: c.id,
      label: detail ? `${name}: ${detail}` : name,
      heldBy: holders.length > 0 && !picked.includes(c.id) ? `Pledged to active loan ${holders.join(" and ")}` : null,
    };
  });
}

/** The ids with `id` added, or taken off when it's there. */
export function toggleId(ids: readonly number[], id: number): number[] {
  return ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id];
}

/** Members the co-maker picker must not offer: the loan's member and those already picked. */
export function coMakerExclusions(borrowerId: number | null, coMakerIds: readonly number[]): (number | null)[] {
  return [borrowerId, ...coMakerIds];
}

/**
 * A co-maker's name, from the picks made on this screen first, then the
 * draft's own `co_makers` (the server names each saved co-maker). One the
 * draft doesn't name (a member gone from the records) reads "Co-maker on
 * file".
 */
export function coMakerOption(
  id: number,
  picked: Readonly<Record<number, MemberOption>>,
  saved: readonly RegistrationCoMaker[],
): MemberOption {
  const pick = picked[id];
  if (pick) return pick;
  const named = saved.find((c) => c.id === id);
  return named
    ? { id, full_name: named.name, ...(named.member_code ? { borrower_code: named.member_code } : {}) }
    : { id, full_name: CO_MAKER_ON_FILE };
}

/** A pledged collateral the member's register doesn't list (or the user can't read it). */
export const COLLATERAL_ON_FILE = "Collateral on file";

/**
 * The Review step's lists, as Original Details shows them: each saved
 * co-maker by the draft's own name for it, and each pledged collateral by
 * its type and detail from the member's register.
 */
export function reviewCoMakers(ids: readonly number[], saved: readonly RegistrationCoMaker[]): string[] {
  return ids.map((id) => {
    const member = coMakerOption(id, {}, saved);
    return member.borrower_code ? `${member.full_name} (${member.borrower_code})` : member.full_name;
  });
}

export function reviewCollaterals(
  ids: readonly number[],
  collaterals: readonly Collateral[],
  types: readonly CollateralType[],
): string[] {
  const labels = new Map(collateralChoices(collaterals, types, ids).map((c) => [c.id, c.label]));
  return ids.map((id) => labels.get(id) ?? COLLATERAL_ON_FILE);
}
