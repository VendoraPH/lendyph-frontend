/**
 * The date and action row of the report page (`/reports/[reportId]`), which
 * every report shares: its cutoff or From and To fields, then Generate
 * Preview.
 *
 * - Phones (below `sm`): the row wraps. The date fields share a line, half
 *   the width each, and Generate Preview takes its own full-width line, so no
 *   control runs off a 390 px screen (Linda Final QA, 2026-11-29).
 * - From `sm`: one row of 160 px date fields and the button, as before; from
 *   `lg` it never wraps beside the date presets.
 *
 * Fields keep the shared 32 px height (`field-height.test.ts`); only widths
 * change here.
 */
export const REPORT_ACTIONS_LAYOUT = {
  /** The row holding the date fields and Generate Preview. */
  row: "flex flex-wrap items-end gap-2 lg:flex-nowrap",
  /** A date field with its label: half the row on phones, its own width from `sm`. */
  field: "min-w-0 flex-1 basis-32 space-y-1 sm:flex-none",
  /** The date input inside a field. */
  dateInput: "w-full sm:w-40",
  /** Generate Preview: its own full-width line on phones. */
  generate: "max-sm:basis-full",
} as const;
