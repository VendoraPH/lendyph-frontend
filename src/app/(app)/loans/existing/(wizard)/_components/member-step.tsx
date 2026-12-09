import Link from "next/link";
import { MemberSearchPicker } from "@/components/common/member-search-picker";
import { FORM_STEP_GRID } from "@/lib/form-stepper";
import type { MemberOption } from "@/hooks/use-member-search";
import { FieldShell } from "./fields";
import type { WizardStepProps } from "./step-props";

/**
 * Step 1: the member, searched on the server among active members. A member
 * not on file yet is added on New Member first (it opens in a new tab), then
 * picked here; the draft keeps everything else.
 */
export function MemberStep({
  errors,
  update,
  member,
  onMemberChange,
  canSearchMembers,
  canAddMember,
}: WizardStepProps & {
  member: MemberOption | null;
  onMemberChange: (member: MemberOption | null) => void;
  canSearchMembers: boolean;
  canAddMember: boolean;
}) {
  return (
    <div className={FORM_STEP_GRID.grid}>
      <FieldShell
        id="registration-member"
        field="borrower_id"
        label="Member"
        required
        error={errors.borrower_id}
        className={FORM_STEP_GRID.wide}
        hint={
          canAddMember ? (
            <>
              Not on file yet?{" "}
              <Link href="/borrowers/new" target="_blank" rel="noopener" className="underline underline-offset-2">
                Add them on New Member
              </Link>{" "}
              (opens in a new tab), then search for them here.
            </>
          ) : undefined
        }
      >
        <MemberSearchPicker
          id="registration-member"
          aria-label="Member"
          value={member}
          onChange={(picked) => {
            onMemberChange(picked);
            update((f) => ({ ...f, borrower_id: picked?.id ?? null }), "borrower_id");
          }}
          canSearch={canSearchMembers}
          activeOnly
          showCode
          placeholder={canSearchMembers ? "Search active member..." : "Your role can't view members"}
        />
      </FieldShell>
    </div>
  );
}
