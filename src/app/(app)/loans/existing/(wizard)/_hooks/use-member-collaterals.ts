import { useEffect, useState } from "react";
import { getErrorMessage } from "@/lib/api-error";
import { completeRows } from "@/lib/paginate";
import { collateralService } from "@/services/collateral.service";
import { collateralTypeService } from "@/services/collateral-type.service";
import type { Collateral, CollateralType } from "@/types/collateral";

interface Loaded {
  borrowerId: number;
  collaterals: Collateral[];
  types: CollateralType[];
  error: string | null;
}

/**
 * The member's own collaterals and the collateral types that name them, read
 * from the server for step 2's collateral list. Nothing is read without a
 * member or for a role that can't view collaterals (`enabled` false).
 */
export function useMemberCollaterals(borrowerId: number | null, enabled: boolean) {
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (borrowerId === null || !enabled) return;
    let cancelled = false;
    Promise.all([collateralService.listAll({ borrower_id: borrowerId }), collateralTypeService.listAll()]).then(
      ([collaterals, types]) => {
        if (cancelled) return;
        try {
          setLoaded({ borrowerId, collaterals: completeRows(collaterals), types: completeRows(types), error: null });
        } catch (err) {
          setLoaded({ borrowerId, collaterals: [], types: [], error: getErrorMessage(err) });
        }
      },
      (err: unknown) =>
        !cancelled &&
        setLoaded({
          borrowerId,
          collaterals: [],
          types: [],
          error: getErrorMessage(err, "We couldn't load the member's collaterals."),
        }),
    );
    return () => {
      cancelled = true;
    };
  }, [borrowerId, enabled, attempt]);

  const current = loaded !== null && loaded.borrowerId === borrowerId ? loaded : null;
  return {
    collaterals: current?.collaterals ?? [],
    types: current?.types ?? [],
    loading: borrowerId !== null && enabled && current === null,
    error: current?.error ?? null,
    retry: () => {
      setLoaded(null);
      setAttempt((n) => n + 1);
    },
  };
}
