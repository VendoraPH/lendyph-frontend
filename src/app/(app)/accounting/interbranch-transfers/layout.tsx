import type { ReactNode } from "react";
import { notFound } from "next/navigation";
import { env } from "@/config/env";

/**
 * Interbranch Transfers is off unless NEXT_PUBLIC_ENABLE_MULTI_BRANCH is set at build time (the
 * ceiling). The site's runtime switch (`multi_branch`) is checked by the app shell's gate.
 */
export default function InterbranchTransfersLayout({ children }: { children: ReactNode }) {
  if (!env.features.multiBranch) notFound();
  return children;
}
