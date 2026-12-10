import { Lock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Spinner } from "@/components/ui/spinner";
import type { CollateralChoice } from "../_lib/details-extras";
import { CellError } from "./fields";

/**
 * Step 2's collateral: the member's own collaterals, read from the server,
 * ticked to pledge them. One an active loan holds says which, and can't be
 * ticked. A role without `collaterals:update` sees why instead of the list
 * (`locked`), as the server refuses it on `collateral_ids`.
 */
export function CollateralField({
  choices,
  picked,
  locked,
  loading,
  loadError,
  onRetry,
  errors,
  onToggle,
}: {
  choices: readonly CollateralChoice[];
  picked: readonly number[];
  /** Why nothing can be pledged here, or null when it can. */
  locked: string | null;
  loading: boolean;
  loadError: string | null;
  onRetry: () => void;
  errors: Record<string, string>;
  onToggle: (id: number) => void;
}) {
  return (
    <fieldset className="flex min-w-0 flex-col gap-2" data-field="collateral_ids" tabIndex={-1}>
      <legend className="mb-2 text-sm font-medium">Collateral</legend>
      {locked !== null ? (
        <p className="flex items-start gap-1.5 text-xs text-muted-foreground">
          <Lock className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
          {locked}
        </p>
      ) : loading ? (
        <p role="status" className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <Spinner className="size-3" />
          Loading the member&rsquo;s collaterals…
        </p>
      ) : loadError !== null ? (
        <div role="alert" className="flex flex-wrap items-center gap-2 text-xs text-destructive">
          {loadError}
          <Button type="button" variant="outline" size="sm" onClick={onRetry}>
            Try again
          </Button>
        </div>
      ) : choices.length === 0 ? (
        <p className="text-xs text-muted-foreground">The member has no collateral on file. Optional; continue without it.</p>
      ) : (
        <ul className="space-y-1.5">
          {choices.map((choice) => {
            const index = picked.indexOf(choice.id);
            const id = `registration-collateral-${choice.id}`;
            return (
              <li key={choice.id}>
                <label htmlFor={id} className="flex items-start gap-2 text-sm">
                  <Checkbox
                    id={id}
                    className="mt-0.5"
                    checked={index !== -1}
                    disabled={choice.heldBy !== null}
                    aria-describedby={choice.heldBy !== null ? `${id}-held` : undefined}
                    onCheckedChange={() => onToggle(choice.id)}
                  />
                  <span className="min-w-0">
                    <span className="break-words">{choice.label}</span>
                    {choice.heldBy !== null ? (
                      <span id={`${id}-held`} className="block text-xs text-muted-foreground">
                        {choice.heldBy}
                      </span>
                    ) : null}
                  </span>
                </label>
                {index !== -1 ? <CellError id={`collateral_ids.${index}-error`} message={errors[`collateral_ids.${index}`]} /> : null}
              </li>
            );
          })}
        </ul>
      )}
      {/* A refused pick no longer on the member's list still says why. */}
      {picked.map((id, index) =>
        choices.some((c) => c.id === id) ? null : (
          <CellError key={id} id={`collateral_ids.${index}-error`} message={errors[`collateral_ids.${index}`]} />
        ),
      )}
      <CellError id="collateral_ids-error" message={errors.collateral_ids} />
    </fieldset>
  );
}
