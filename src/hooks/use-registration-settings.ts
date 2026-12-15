// src/hooks/use-registration-settings.ts
import { useEffect, useState } from "react";
import { registrationService } from "@/services/registration.service";

/**
 * Whether the public membership form may go on with no valid ID (LLMP-5, MCC
 * only; GET /registration/settings). Until the site answers, or when it can't
 * be read, an ID stays required: approving a registration with none is
 * refused on every other site.
 */
export function useValidIdOptionalForRegistration(): boolean {
  const [optional, setOptional] = useState(false);

  useEffect(() => {
    let cancelled = false;
    registrationService
      .settings()
      .then((settings) => {
        if (!cancelled) setOptional(settings?.valid_id_optional === true);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  return optional;
}
