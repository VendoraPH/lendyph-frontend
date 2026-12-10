import { VALID_ID_OPTIONS } from "@/constants";
import { documentTypeLabel } from "@/lib/document-type";

/**
 * A member document in a picker, in words: a valid ID's type reads as the
 * member page reads it ("TIN ID", never "tin_id"), whether it came as the
 * document's label or its type; any other label as written, else the file
 * type in words. Pure, so it runs under `tsx --test`.
 */
export function documentPickerLabel(doc: { label?: string | null; type: string }): string {
  const idLabel = (key: string) => VALID_ID_OPTIONS.find((o) => o.value === key.trim().toLowerCase())?.label;
  const label = doc.label?.trim();
  if (label) return idLabel(label) ?? label;
  return idLabel(doc.type) ?? documentTypeLabel(doc.type);
}
