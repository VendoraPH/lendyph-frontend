import { cn } from "@/lib/utils";

/**
 * Linda's panel layout (`LindaPanel`).
 *
 * - Phones: the open panel covers the screen (a modal dialog); closed, it's
 *   gone.
 * - From `md`: a side pop-up fixed over the page's right edge. It starts below
 *   the app header (`h-14`, header.tsx), so Logout, notifications, the branch
 *   picker and the theme toggle stay visible and clickable while Linda is open
 *   (Linda Final QA, 2026-11-29). It slides in and out, and it never takes a
 *   width in the page's row, so the page and the sidebar don't move when Linda
 *   opens (Arvin, 2026-11-17). Closed, it's off screen and invisible, so it
 *   can't be seen or reached.
 */
export function lindaPanelClass(open: boolean): string {
  return cn(
    "flex-col overflow-hidden bg-background outline-none",
    open ? "fixed inset-0 z-50 flex" : "hidden",
    "md:fixed md:top-14 md:bottom-0 md:right-0 md:left-auto md:z-50 md:flex md:w-[min(28rem,90vw)] md:border-l md:border-border md:shadow-2xl md:duration-300 md:ease-in-out",
    // Visibility changes at once on open, so the composer can take focus as the
    // panel slides in, and only after the slide on close.
    open
      ? "md:visible md:translate-x-0 md:transition-transform"
      : "md:invisible md:translate-x-full md:transition-[transform,visibility]",
  );
}

/**
 * Where focus lands as Linda opens on a phone, where her panel is a
 * full-screen dialog: the question box, as on desktop, so the user can type at
 * once (Linda Final QA, 2026-11-29). The dialog itself takes it only while the
 * box isn't there. Esc still closes Linda and focus still goes back to the
 * floating button (`useLindaPanelFocus`).
 */
export function lindaDialogFocusTarget<T>(composer: T | null | undefined, dialog: T): T {
  return composer ?? dialog;
}

export interface LindaRect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/**
 * Where to look for Linda over a control that just took focus: its centre and
 * its four corners (1 px in), kept to those inside the window. If the top
 * element at any of them is the desktop pop-up, the control is at least partly
 * hidden under Linda, and she is minimized so focus never lands out of sight
 * (WCAG 2.4.11). A control off screen, or with no size, has no points.
 */
export function lindaFocusSamplePoints(
  rect: LindaRect,
  viewport: { width: number; height: number },
): { x: number; y: number }[] {
  if (rect.right - rect.left <= 0 || rect.bottom - rect.top <= 0) return [];
  const inset = (a: number, b: number) => (b - a > 2 ? [a + 1, b - 1] : [(a + b) / 2, (a + b) / 2]);
  const [l, r] = inset(rect.left, rect.right);
  const [t, b] = inset(rect.top, rect.bottom);
  const points = [
    { x: (rect.left + rect.right) / 2, y: (rect.top + rect.bottom) / 2 },
    { x: l, y: t },
    { x: r, y: t },
    { x: l, y: b },
    { x: r, y: b },
  ];
  return points.filter((p) => p.x >= 0 && p.y >= 0 && p.x < viewport.width && p.y < viewport.height);
}
