import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { RegistrationCatalogFee } from "@/types/existing-loan-registration";
import type { FeeRow } from "../_lib/draft-form";
import { catalogFeePicked } from "../_lib/draft-form";
import { peso } from "./figures";

/**
 * The Settings → Fees fees the draft's product takes (`catalog_fees`), each
 * with the server's amount and how it's worked out, to add to the list. Only
 * the pick goes up (`{fee_id, status}`); the server works out the amount
 * again on every save. A fee already on the list can't be added twice.
 */
export function CatalogFees({
  fees,
  rows,
  detailsSaved,
  onAdd,
}: {
  fees: readonly RegistrationCatalogFee[];
  rows: readonly FeeRow[];
  detailsSaved: boolean;
  onAdd: (fee: RegistrationCatalogFee) => void;
}) {
  return (
    <section className="space-y-2" aria-labelledby="catalog-fees-title">
      <div className="space-y-0.5">
        <h3 id="catalog-fees-title" className="text-sm font-medium">
          Fees from Settings → Fees
        </h3>
        <p className="text-xs text-muted-foreground">
          Amounts are worked out by Lendy from the Original Details step, as at release.
        </p>
      </div>
      {!detailsSaved ? (
        <p className="text-sm text-muted-foreground">Save the Original Details step to see the fees this loan product takes.</p>
      ) : fees.length === 0 ? (
        <p className="text-sm text-muted-foreground">No fees from Settings → Fees apply to this loan product.</p>
      ) : (
        <ul className="divide-y rounded-md border">
          {fees.map((fee) => {
            const picked = catalogFeePicked(rows, fee.fee_id);
            return (
              <li key={fee.fee_id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-sm">
                <div className="min-w-0">
                  <p className="font-medium">
                    {fee.name} <span className="text-xs font-normal text-muted-foreground">({fee.type_label})</span>
                  </p>
                  <p className="text-xs text-muted-foreground">{fee.calculation_label}</p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="tabular-nums">{peso(fee.amount)}</span>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={picked}
                    aria-label={picked ? `${fee.name} is on the list` : `Add ${fee.name}`}
                    onClick={() => onAdd(fee)}
                  >
                    <Plus aria-hidden="true" />
                    {picked ? "Added" : "Add"}
                  </Button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
