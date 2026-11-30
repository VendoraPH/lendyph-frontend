import { CircleCheck, CirclePause, TriangleAlert, type LucideIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import type { LiveSendingState, LiveSendingStatus } from "@/types/reminder";

interface Tone {
  icon: LucideIcon;
  className: string;
}

const NEUTRAL: Tone = {
  icon: CirclePause,
  className: "border-slate-200 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-500/15 dark:text-slate-300",
};

const TONES: Record<LiveSendingState, Tone> = {
  on: {
    icon: CircleCheck,
    className: "border-green-200 bg-green-100 text-green-700 dark:border-green-800 dark:bg-green-500/15 dark:text-green-400",
  },
  off: NEUTRAL,
  key_missing: {
    icon: TriangleAlert,
    className: "border-amber-200 bg-amber-100 text-amber-800 dark:border-amber-800 dark:bg-amber-500/15 dark:text-amber-400",
  },
};

/** The tone for a state; a state this screen doesn't know yet reads neutral. */
export function liveSendingTone(state: string): Tone {
  return Object.hasOwn(TONES, state) ? TONES[state as LiveSendingState] : NEUTRAL;
}

/**
 * Whether this deployment really sends text messages, in the server's own
 * words (`live_sending.label`), styled by its state: on positive, off neutral,
 * a missing key a warning. Nothing shows when an older server leaves it out.
 */
export function LiveSendingBadge({ status, className }: { status: LiveSendingStatus | null | undefined; className?: string }) {
  if (!status?.label) return null;
  const tone = liveSendingTone(status.state);
  const Icon = tone.icon;
  return (
    <Badge
      variant="outline"
      data-state={status.state}
      className={cn("h-auto border text-left whitespace-normal", tone.className, className)}
    >
      <Icon aria-hidden="true" />
      {status.label}
    </Badge>
  );
}
