/** The public self-registration form (`src/app/(public)/register`). */
export const REGISTRATION_PATH = "/register";

/**
 * The link Members → All Members copies (ClickUp 14zfbg0fb7r): this site's own
 * public registration form. Each domain is its own deployment, with its own API
 * and database, so a registration sent from it is saved under this subscriber
 * only, pending, and follows the usual review and approval.
 */
export function registrationLink(origin: string): string {
  return `${origin.replace(/\/+$/, "")}${REGISTRATION_PATH}`;
}
