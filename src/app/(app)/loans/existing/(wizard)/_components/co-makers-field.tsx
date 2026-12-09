import { Lock } from "lucide-react";
import { MemberSearchPicker } from "@/components/common/member-search-picker";
import type { MemberOption } from "@/hooks/use-member-search";
import { CO_MAKERS_NEED_VIEW, coMakerExclusions } from "../_lib/details-extras";
import { CellError } from "./fields";
import { RemoveRow } from "./row-editor";

/**
 * Step 2's co-makers: the loan form's member picker (searched on the server,
 * 25 rows, debounced), one pick at a time, each listed with Remove. The
 * server refuses the loan's own member and a withdrawn or deceased one, on
 * that co-maker's row (`co_maker_ids.N`).
 */
export function CoMakersField({
  borrowerId,
  ids,
  nameOf,
  canSearch,
  errors,
  onAdd,
  onRemove,
}: {
  borrowerId: number | null;
  ids: readonly number[];
  nameOf: (id: number) => MemberOption;
  canSearch: boolean;
  errors: Record<string, string>;
  onAdd: (member: MemberOption) => void;
  onRemove: (index: number) => void;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-2" data-field="co_maker_ids" tabIndex={-1}>
      <span className="text-sm font-medium" id="registration-co-makers-label">
        Co-makers
      </span>
      {ids.length > 0 ? (
        <ul className="space-y-1" aria-labelledby="registration-co-makers-label">
          {ids.map((id, i) => {
            const member = nameOf(id);
            return (
              <li key={id}>
                <div className="flex h-8 items-center justify-between gap-2 rounded-md border px-2 text-sm">
                  <span className="truncate">
                    {member.full_name}
                    {member.borrower_code ? <span className="ml-1 text-xs text-muted-foreground">({member.borrower_code})</span> : null}
                  </span>
                  <RemoveRow label={`Remove co-maker ${member.full_name}`} onClick={() => onRemove(i)} />
                </div>
                <CellError id={`co_maker_ids.${i}-error`} message={errors[`co_maker_ids.${i}`]} />
              </li>
            );
          })}
        </ul>
      ) : null}
      <MemberSearchPicker
        id="registration-co-maker"
        aria-label="Add a co-maker"
        value={null}
        onChange={(picked) => picked && onAdd(picked)}
        canSearch={canSearch}
        exclude={coMakerExclusions(borrowerId, ids)}
        placeholder={canSearch ? "Add a co-maker (optional)…" : "Your role can't view members"}
      />
      {canSearch ? (
        <p className="text-xs text-muted-foreground">Optional. Pick each co-maker from the members on file.</p>
      ) : (
        <p className="flex items-start gap-1.5 text-xs text-muted-foreground">
          <Lock className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
          {CO_MAKERS_NEED_VIEW}
        </p>
      )}
      <CellError id="co_maker_ids-error" message={errors.co_maker_ids} />
    </div>
  );
}
