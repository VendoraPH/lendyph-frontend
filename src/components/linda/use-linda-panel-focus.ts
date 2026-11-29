"use client";

import { useEffect, useRef, type KeyboardEvent, type RefObject } from "react";
import { isTabbable, nextTabIndex } from "@/lib/focus-wrap";
import { lindaDialogFocusTarget, lindaFocusSamplePoints } from "@/lib/linda-panel";

/** The floating "Ask Linda" button; focus returns to it when Linda closes or is minimized. */
export const LINDA_FAB_ID = "linda-fab";

/** Everything that might take focus; `isTabbable` then drops what can't. */
const FOCUS_CANDIDATES = "a[href], button, input, select, textarea, [tabindex]";

/**
 * The elements Tab can reach inside `container`, in order. A disabled button
 * can keep tabindex="0" (Base UI's does), so disabled, aria-disabled, hidden
 * and inert elements are read explicitly rather than trusted to the selector.
 */
function tabbables(container: HTMLElement): HTMLElement[] {
  return Array.from(container.querySelectorAll<HTMLElement>(FOCUS_CANDIDATES)).filter((el) =>
    isTabbable({
      tabIndex: el.tabIndex,
      disabled: el.matches(":disabled") || el.getAttribute("aria-disabled") === "true",
      hidden: el.closest("[hidden], [inert]") !== null || el.getClientRects().length === 0,
    }),
  );
}

/**
 * Tab and Shift+Tab move through `container` only, wrapping at both ends.
 * Every Tab is handled here rather than left to the browser, so focus cannot
 * slip out past an element the browser and this list disagree about.
 */
function wrapTab(e: KeyboardEvent<HTMLElement>, container: HTMLElement) {
  e.preventDefault();
  const items = tabbables(container);
  const current = items.indexOf(document.activeElement as HTMLElement);
  const next = nextTabIndex(items.length, current, e.shiftKey);
  if (next >= 0) items[next].focus();
}

/** Whether `el`, outside the panel, sits at least partly under it on screen. */
function hiddenUnderPanel(el: HTMLElement, panel: HTMLElement): boolean {
  const points = lindaFocusSamplePoints(el.getBoundingClientRect(), {
    width: window.innerWidth,
    height: window.innerHeight,
  });
  return points.some(({ x, y }) => {
    const top = document.elementFromPoint(x, y);
    return top !== null && panel.contains(top);
  });
}

/**
 * Focus for Linda's panel.
 *
 * - `modal` (phones, where the panel covers the screen): focus moves to the
 *   question box (`composerRef`), as it does on desktop, or to the panel
 *   while the box isn't there. Tab stays inside the panel, and everything
 *   beside it in the app shell is inert, so nothing hidden behind it can be
 *   reached.
 * - Desktop (not `modal`): the pop-up covers the page's right edge while the
 *   page stays usable. When Tab (or anything else) moves focus to a page
 *   control at least partly under the pop-up, Linda is minimized, keeping the
 *   conversation, so focus never lands out of sight. Focus stays on that
 *   control. A popover opened over the pop-up (the header's menus) is on top,
 *   so it's never "under" Linda.
 * - Closing or minimizing hands focus back to the floating button when it was
 *   in the panel.
 *   Otherwise it would drop to the page as the panel turns inert. The button
 *   shows again in the same render that closes the panel, so it is there by
 *   the time this runs. Expanding to the dialog moves focus into the dialog
 *   first, so nothing here takes it back.
 *
 * Returns the panel's keydown handler for the Tab wrap.
 */
export function useLindaPanelFocus(
  panelRef: RefObject<HTMLElement | null>,
  composerRef: RefObject<HTMLElement | null>,
  open: boolean,
  modal: boolean,
  minimize: () => void,
) {
  useEffect(() => {
    const panel = panelRef.current;
    if (!open || modal || !panel) return;
    let frame = 0;
    const onFocusIn = (e: FocusEvent) => {
      const target = e.target;
      if (!(target instanceof HTMLElement) || panel.contains(target)) return;
      // After the browser has scrolled the control into view.
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        if (document.activeElement === target && hiddenUnderPanel(target, panel)) minimize();
      });
    };
    document.addEventListener("focusin", onFocusIn);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("focusin", onFocusIn);
    };
  }, [open, modal, panelRef, minimize]);

  useEffect(() => {
    const panel = panelRef.current;
    if (!modal || !panel) return;
    const behind = Array.from(panel.parentElement?.children ?? []).filter(
      (el): el is HTMLElement => el !== panel && el instanceof HTMLElement && !el.inert,
    );
    for (const el of behind) el.inert = true;
    lindaDialogFocusTarget(composerRef.current, panel).focus({ preventScroll: true });
    return () => {
      for (const el of behind) el.inert = false;
    };
  }, [modal, panelRef, composerRef]);

  const wasOpen = useRef(open);
  useEffect(() => {
    if (wasOpen.current && !open) {
      const active = document.activeElement;
      if (!active || active === document.body || panelRef.current?.contains(active)) {
        document.getElementById(LINDA_FAB_ID)?.focus();
      }
    }
    wasOpen.current = open;
  }, [open, panelRef]);

  return (e: KeyboardEvent<HTMLElement>) => {
    if (modal && e.key === "Tab" && panelRef.current) wrapTab(e, panelRef.current);
  };
}
