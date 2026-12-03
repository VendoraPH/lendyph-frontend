"use client";

import { Link2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useMenuVisibility } from "@/hooks/use-menu-visibility";
import { notifyInfo, notifySuccess } from "@/lib/notify";
import { registrationLink } from "../_lib/registration-link";

/**
 * Copies this site's public member registration link. Menu Visibility's
 * "Member Registration Link" switch hides only this button: the /register page
 * itself stays open, so links already shared keep working.
 *
 * It waits for Menu Visibility's first answer, so a hidden button never shows
 * for a moment. Where the browser can't write to the clipboard (an http page,
 * or permission refused), the link is shown to copy by hand instead.
 */
export function RegistrationLinkButton() {
  const { loaded, isHidden } = useMenuVisibility();
  if (!loaded || isHidden("members.registration_link")) return null;

  const copy = async () => {
    const link = registrationLink(window.location.origin);
    try {
      await navigator.clipboard.writeText(link);
      notifySuccess("Registration link copied successfully.", link);
    } catch {
      notifyInfo("Copy the registration link below.", link);
    }
  };

  return (
    <Button type="button" variant="outline" onClick={copy}>
      <Link2 aria-hidden="true" className="h-4 w-4" />
      Member Registration Link
    </Button>
  );
}
