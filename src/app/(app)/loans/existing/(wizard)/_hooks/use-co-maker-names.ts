import { useEffect, useState } from "react";
import { rememberMembers, toMemberOption, type MemberOption } from "@/hooks/use-member-search";
import { borrowerService } from "@/services/borrower.service";
import { CO_MAKER_ON_FILE, unnamedIds } from "../_lib/details-extras";

/**
 * The co-makers' names by id. The draft holds only their ids, so a saved
 * co-maker's name is read once from the member record (`borrowers:view`);
 * one that can't be read shows as "Co-maker on file". A pick from the
 * picker is remembered as it's made.
 */
export function useCoMakerNames(ids: readonly number[], canRead: boolean) {
  const [known, setKnown] = useState<Record<number, MemberOption>>({});
  const missing = canRead ? unnamedIds(ids, known) : [];
  const missingKey = missing.join(",");

  useEffect(() => {
    if (missingKey === "") return;
    let cancelled = false;
    // The ids, back from the key the effect runs on (a list of whole numbers).
    const wanted = JSON.parse(`[${missingKey}]`) as number[];
    Promise.allSettled(wanted.map((id) => borrowerService.detail(id))).then((results) => {
      if (cancelled) return;
      const named = results.map((result, i) =>
        result.status === "fulfilled" && result.value
          ? toMemberOption(result.value)
          : { id: wanted[i], full_name: CO_MAKER_ON_FILE },
      );
      setKnown((k) => rememberMembers(k, named));
    });
    return () => {
      cancelled = true;
    };
  }, [missingKey]);

  return {
    nameOf: (id: number): MemberOption => known[id] ?? { id, full_name: canRead ? "Loading…" : CO_MAKER_ON_FILE },
    remember: (member: MemberOption) => setKnown((k) => rememberMembers(k, [member])),
  };
}
