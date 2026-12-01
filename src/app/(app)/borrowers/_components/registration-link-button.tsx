"use client";

import { Link2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useMenuVisibility } from "@/hooks/use-menu-visibility";
import { notifyError, notifySuccess } from "@/lib/notify";

/** The public self-registration form. Each deployment is one subscriber, so its own origin files the application there. */
export const REGISTRATION_PATH = "/register";

/**
 * Copies the public member registration link. Menu Visibility's "Member
 * Registration Link" switch hides only this button: the /register page itself
 * stays open, so links already shared keep working.
 */
export function RegistrationLinkButton() {
  const { isHidden } = useMenuVisibility();
  if (isHidden("members.registration_link")) return null;

  const copy = () =>
    navigator.clipboard
      .writeText(`${window.location.origin}${REGISTRATION_PATH}`)
      .then(() => notifySuccess("Registration link copied successfully."))
      .catch((err) => notifyError(err, "Could not copy the registration link"));

  return (
    <Button type="button" variant="outline" onClick={copy}>
      <Link2 className="h-4 w-4" />
      Member Registration Link
    </Button>
  );
}
