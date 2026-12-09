"use client";

import { useId, useRef, useState } from "react";
import { Combobox as ComboboxPrimitive } from "@base-ui/react";
import { Lock, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
  ComboboxTrigger,
} from "@/components/ui/combobox";
import { usePermission } from "@/hooks/use-permission";
import { useStaffSearch } from "@/hooks/use-staff-search";
import { STAFF_PICKER_PURPOSES, STAFF_SEARCH_MAX_LENGTH, type StaffPickerPurpose } from "@/lib/staff-search";
import { cn } from "@/lib/utils";
import type { StaffMember } from "@/types";

interface StaffPickerProps {
  /**
   * The chosen officer, name included, so it shows even when it is not on the
   * page of results in hand. A loan already carries it as `account_officer`.
   */
  value: StaffMember | null;
  onChange: (value: StaffMember | null) => void;
  /** Pairs the trigger with a `<Label htmlFor>`. */
  id?: string;
  /** The accessible name where there is no visible label. */
  "aria-label"?: string;
  /** Adds a button back to "no officer", for forms where the field is optional. */
  clearable?: boolean;
  /** The clear button's name for screen readers; "Clear account officer" unless the field is someone else. */
  clearLabel?: string;
  disabled?: boolean;
  placeholder?: string;
  className?: string;
  /**
   * `savings` for the savings opening form: asks `GET /staff?for=savings` and
   * is open to `savings:create`. Defaults to the loan forms' rule.
   */
  purpose?: StaffPickerPurpose;
  /**
   * The member, for `purpose="existing_loans"`: the list is that member's
   * branch's officers. Give the picker `key={borrowerId}` so a new member
   * starts a fresh list.
   */
  borrowerId?: number | null;
}

/**
 * Account Officer picker over `GET /staff`, searched on the server as you type.
 *
 * It replaced three pickers that drained `GET /users`, which only admin and
 * super_admin may read, so a loan officer got an empty list. A staff list
 * grows, so this never loads all of it: 20 rows at a time, narrowed by
 * `search`, and it says when there are more than it shows.
 *
 * Import it by path — `@/components/common` is not tree-shaken.
 */
export function StaffPicker({
  value,
  onChange,
  id,
  "aria-label": ariaLabel,
  clearable = false,
  clearLabel = "Clear account officer",
  disabled = false,
  placeholder = "Select account officer",
  className,
  purpose = "loans",
  borrowerId = null,
}: StaffPickerProps) {
  const { canAny } = usePermission();
  const rule = STAFF_PICKER_PURPOSES[purpose];
  // The savings form knows up front whether its user may read the list; the
  // loan forms keep relying on the server's 403, as before.
  // The Existing Loans list needs a member: without one nothing is asked.
  const waitsForMember = purpose === "existing_loans" && borrowerId === null;
  const search = useStaffSearch(
    purpose,
    !waitsForMember && (purpose === "loans" || canAny([...rule.permissions])),
    borrowerId,
  );
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const noteId = useId();
  const locked = disabled || search.forbidden;
  const forbiddenNote = search.forbidden && !waitsForMember;

  return (
    <div className={cn("space-y-1.5", className)}>
      <div className="flex items-center gap-1">
        <Combobox
          items={search.rows}
          // The server already filtered. The list shows exactly what it matched.
          filter={null}
          value={value}
          onValueChange={(next: StaffMember | null) => onChange(next)}
          itemToStringLabel={(staff: StaffMember) => staff.full_name}
          // The combobox's own value reads the officer's name, never the
          // object serialised as JSON (Base UI's default for object values).
          itemToStringValue={(staff: StaffMember) => staff.full_name}
          isItemEqualToValue={(a: StaffMember, b: StaffMember) => a.id === b.id}
          inputValue={search.query}
          onInputValueChange={(next, details) => {
            if (details.reason === "input-clear") search.reset();
            else search.setQuery(next);
          }}
          open={open && !locked}
          onOpenChange={setOpen}
          autoHighlight
          disabled={locked}
        >
          <ComboboxTrigger
            ref={triggerRef}
            id={id}
            aria-label={ariaLabel}
            aria-describedby={forbiddenNote ? noteId : undefined}
            render={
              <Button variant="outline" className="min-w-0 flex-1 justify-between font-normal" />
            }
            onKeyDown={(event) => {
              // A letter on the closed trigger opens the search with it typed.
              // Base UI's default is select-style typeahead, which commits the
              // first loaded name with that initial, and on the loan page a
              // commit is a save. Keys that land before focus reaches the
              // search box are appended, not lost.
              if (event.key.length !== 1 || event.key === " ") return;
              if (event.ctrlKey || event.metaKey || event.altKey) return;
              event.preventBaseUIHandler();
              event.preventDefault();
              search.setQuery(open ? search.query + event.key : event.key);
              setOpen(true);
            }}
          >
            <span className={cn("truncate", !value && "text-muted-foreground")}>
              {value?.full_name ?? placeholder}
            </span>
          </ComboboxTrigger>
          <ComboboxContent aria-label="Search staff">
            <ComboboxInput
              showTrigger={false}
              placeholder="Search by name…"
              maxLength={STAFF_SEARCH_MAX_LENGTH}
              onKeyDown={(event) => {
                // Enter picks the highlighted row, and while a search is out
                // that row still belongs to the previous query.
                if (event.key === "Enter" && search.pending) {
                  event.preventBaseUIHandler();
                  event.preventDefault();
                }
              }}
            />
            <ComboboxEmpty className={cn(!search.emptyMessage && "py-0")}>
              {search.emptyMessage}
            </ComboboxEmpty>
            <ComboboxList>
              {(staff: StaffMember) => (
                <ComboboxItem key={staff.id} value={staff}>
                  <span className="truncate">{staff.full_name}</span>
                </ComboboxItem>
              )}
            </ComboboxList>
            <ComboboxPrimitive.Status
              className={cn(
                "text-xs text-muted-foreground",
                search.status && "border-t px-2.5 py-2",
              )}
            >
              {search.status}
            </ComboboxPrimitive.Status>
          </ComboboxContent>
        </Combobox>
        {clearable && value && !locked && (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label={clearLabel}
            onClick={() => {
              onChange(null);
              triggerRef.current?.focus();
            }}
          >
            <X />
          </Button>
        )}
      </div>
      {forbiddenNote && (
        <p id={noteId} className="flex items-start gap-1.5 text-xs text-muted-foreground">
          <Lock className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
          {rule.lockedNote}
        </p>
      )}
    </div>
  );
}
