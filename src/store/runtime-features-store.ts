import { create } from "zustand";
import type { ServerFeatures } from "@/lib/runtime-features";
import { modulesService } from "@/services/modules.service";

/** Reads the site's switches: `modulesService.features`; tests pass their own. */
export type FetchFeatures = () => Promise<ServerFeatures>;

interface RuntimeFeaturesState {
  /** The last switches the site sent; null until one arrives (each build flag stands). */
  server: ServerFeatures | null;
  /** Asks the site again; a failure keeps the last answer (or the build flags). */
  load: () => Promise<void>;
}

/**
 * The runtime feature source. Not persisted: the (app) layout loads it after
 * sign-in and again when the window regains focus, like Menu Visibility.
 */
export function createRuntimeFeaturesStore(fetchFeatures: FetchFeatures) {
  let inFlight: Promise<void> | null = null;

  return create<RuntimeFeaturesState>()((set) => ({
    server: null,
    load: () => {
      if (inFlight) return inFlight;
      inFlight = fetchFeatures()
        .then(
          (server) => set({ server }),
          () => undefined,
        )
        .finally(() => {
          inFlight = null;
        });
      return inFlight;
    },
  }));
}

export const useRuntimeFeaturesStore = createRuntimeFeaturesStore(() => modulesService.features());
