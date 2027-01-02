/**
 * The signed-in person's own password, asked again before an action the server
 * checks it for (voiding a payment).
 */
import { getErrorMessage, httpStatusOf, looksHuman, validationErrors } from "@/lib/api-error";

/**
 * What the server said about the password: refused (422 on `password`), or too
 * many wrong ones (429). Null when the failure is about something else.
 */
export function ownPasswordRefusal(err: unknown): string | null {
  if (httpStatusOf(err) === 429) return getErrorMessage(err);
  const words = validationErrors(err)?.password?.[0];
  if (words === undefined) return null;
  return looksHuman(words) ? words : "The password is incorrect.";
}

/**
 * Null once the action went through, or the server's words when it refused the
 * password. Any other failure is thrown on, for the screen's own handling.
 */
export function passwordAnswer(sent: Promise<unknown>): Promise<string | null> {
  return sent.then(
    () => null,
    (err: unknown) => {
      const refusal = ownPasswordRefusal(err);
      if (refusal === null) throw err;
      return refusal;
    },
  );
}
