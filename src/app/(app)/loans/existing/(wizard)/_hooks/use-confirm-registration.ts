import { useRef } from "react";
import { useRouter } from "next/navigation";
import { useSubmitPhase } from "@/hooks/use-submit-phase";
import { mintIdempotencyKey } from "@/lib/idempotency-key";
import { notifySuccess } from "@/lib/notify";
import { existingLoanRegistrationService } from "@/services/existing-loan-registration.service";
import { savedMessage } from "../../_lib/next-number";
import { keyAfterFailure, keyForAttempt } from "../_lib/confirm-attempt";

/**
 * Confirm & Save: one `Idempotency-Key` per attempt (kept for a retry after a
 * lost answer, dropped on any refusal, so a used key is never sent again),
 * under the save-once lock. Success opens the new loan's page and the button
 * stays busy until it does; a 409 or 422 frees it and goes to `onFailed`,
 * which shows the server's sentence on its field or beside the buttons.
 */
export function useConfirmRegistration(id: number, onFailed: (err: unknown) => void) {
  const router = useRouter();
  const lock = useSubmitPhase();
  const keyRef = useRef<string | null>(null);

  function confirm(body: { in_opening_balances?: boolean; confirm_duplicate?: true }) {
    if (!lock.canStart()) return;
    const key = keyForAttempt(keyRef.current, () => mintIdempotencyKey());
    keyRef.current = key;
    lock.move("start");
    existingLoanRegistrationService
      .confirm(id, body, key)
      .then((res) => {
        lock.move("success");
        keyRef.current = null;
        // The number the server assigned, which may differ from the preview.
        notifySuccess(res.data.display_number ? savedMessage(res.data.display_number, "registered") : res.message);
        router.push(`/loans/${res.data.id}`);
      })
      .catch((err: unknown) => {
        keyRef.current = keyAfterFailure(key, err);
        onFailed(err);
      })
      .finally(() => lock.move("settled"));
  }

  return { busy: lock.phase !== "idle", confirm };
}
