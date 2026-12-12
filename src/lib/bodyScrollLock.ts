import { useEffect } from "react";

/**
 * Body scroll-lock utility for freeze overlays (modals / drawers).
 *
 * Why a counter: overlays can nest (e.g. a drawer opened from inside a
 * modal). A naive `overflow = 'hidden'` / `overflow = ''` pair would
 * unlock the body when the inner overlay closes even though the outer
 * one is still open. The counter only applies styles on the 0→1
 * transition and only resets them on the 1→0 transition.
 *
 * Why no `position: fixed` pinning: the app shells
 * (.gov-portal-main / .gov-workspace-main) are fixed-height flex rows
 * whose main column is the scroll container. Pinning the body with
 * `position: fixed` would collapse those containers and freeze every
 * tab. Instead the lock only:
 *   1. sets `overflow: hidden` on <html> so the window itself never
 *      scrolls (the internal containers still scroll freely), and
 *   2. adds the `modal-open` class to <body>, which lifts the page
 *      panels above the backdrop dim (see ExecutiveConsole.css) so
 *      progress bars and estimate amounts stay visible and scrollable
 *      while an overlay is open.
 *
 * Scroll-through forwarding: the backdrop covers the whole screen, so
 * wheel / touch / keyboard scroll gestures that land on the backdrop
 * (or on a non-scrollable part of the modal) would otherwise be
 * swallowed by the overlay. While locked, those gestures are forwarded
 * to the page's scroll container (.gov-workspace-main /
 * .gov-portal-main). Gestures over a genuinely scrollable element
 * inside the modal (modal body, table wraps, drawers) keep their
 * native behaviour; when that element reaches its scroll boundary the
 * gesture chains through to the page behind, like native scroll
 * chaining. Clicks stay blocked by the backdrop; only scrolling
 * passes through.
 *
 * Cleanup guarantee: `useBodyScrollLock` releases the lock in its
 * effect cleanup, so an unexpected unmount (route change, crash
 * boundary, conditional render removal) can never leave the body
 * permanently frozen. Escape/close handlers must NOT call
 * `setBodyOverflow(false)` directly — flipping the React state that
 * drives the hook releases the lock exactly once via cleanup, and a
 * manual call would double-decrement the counter and unlock the page
 * while an outer overlay is still open.
 */

let lockCount = 0;
let savedOverflow = "";

/** The page scroll container behind the overlay (workspace first). */
const findPageScroller = (): HTMLElement | null =>
  document.querySelector<HTMLElement>(".gov-workspace-main") ??
  document.querySelector<HTMLElement>(".gov-portal-main") ??
  (document.scrollingElement as HTMLElement | null);

const BACKDROP_SELECTOR =
  ".modal-backdrop, .spec-drawer-backdrop, .project-sidebar-scrim, .norms-sidebar-scrim";
const PANEL_SELECTOR = ".modal, .spec-drawer, .project-sidebar, .norms-sidebar";

/** True when the gesture target sits on a backdrop/scrim, not inside the panel it belongs to. */
const isOnBackdrop = (target: EventTarget | null): boolean => {
  if (!(target instanceof Element)) return false;
  if (!target.closest(BACKDROP_SELECTOR)) return false;
  /* Inside the modal/drawer/sidebar panel itself → not the backdrop. */
  return !target.closest(PANEL_SELECTOR);
};

/** True when `el` can still scroll in the direction of `dy` (px). */
const canScroll = (el: HTMLElement, dy: number): boolean => {
  if (dy === 0) return false;
  const style = window.getComputedStyle(el);
  const overflowY = style.overflowY;
  if (overflowY !== "auto" && overflowY !== "scroll" && overflowY !== "overlay") return false;
  const maxScroll = el.scrollHeight - el.clientHeight;
  if (maxScroll <= 1) return false;
  return dy > 0 ? el.scrollTop < maxScroll - 1 : el.scrollTop > 0;
};

/**
 * Walk from the gesture target up to (and including) the backdrop root;
 * true when some ancestor inside the overlay can natively consume a
 * scroll of `dy` px. When nothing can, the gesture chains through to
 * the page behind the overlay.
 */
const overlayCanConsume = (target: EventTarget | null, dy: number): boolean => {
  if (!(target instanceof Element)) return false;
  const backdrop = target.closest(BACKDROP_SELECTOR);
  let el: HTMLElement | null = target as HTMLElement;
  while (el) {
    if (canScroll(el, dy)) return true;
    if (backdrop && el === backdrop) break;
    el = el.parentElement;
  }
  return false;
};

/** Normalize a wheel delta to pixels (deltaMode: 0=px, 1=lines, 2=pages). */
const wheelDeltaPx = (e: WheelEvent, scroller: HTMLElement): number => {
  let dy = e.deltaY;
  if (e.deltaMode === 1) dy *= 16;
  else if (e.deltaMode === 2) dy *= scroller.clientHeight || window.innerHeight;
  return dy;
};

const onWheelForward = (e: WheelEvent) => {
  const scroller = findPageScroller();
  if (!scroller) return;
  const dy = wheelDeltaPx(e, scroller);
  if (dy === 0) return;
  /* Over a scrollable part of the modal → native scroll. Otherwise
     (on the backdrop, or the modal part under the cursor cannot
     scroll further that way) forward to the page behind. */
  if (!isOnBackdrop(e.target) && overlayCanConsume(e.target, dy)) return;
  scroller.scrollTop += dy;
  e.preventDefault();
};

let lastTouchY: number | null = null;

const onTouchStart = (e: TouchEvent) => {
  lastTouchY = e.touches[0]?.clientY ?? null;
};

const onTouchMove = (e: TouchEvent) => {
  const currentY = e.touches[0]?.clientY;
  if (currentY === undefined) return;
  if (lastTouchY === null) {
    lastTouchY = currentY;
    return;
  }
  const dy = lastTouchY - currentY;
  lastTouchY = currentY;
  if (dy === 0) return;
  const scroller = findPageScroller();
  if (!scroller) return;
  if (!isOnBackdrop(e.target) && overlayCanConsume(e.target, dy)) return;
  scroller.scrollTop += dy;
  e.preventDefault();
};

const onKeyForward = (e: KeyboardEvent) => {
  const target = e.target as HTMLElement | null;
  /* Never hijack typing, form controls, or button activation. */
  if (
    target &&
    (target.tagName === "INPUT" ||
      target.tagName === "TEXTAREA" ||
      target.tagName === "SELECT" ||
      target.isContentEditable)
  )
    return;
  if (e.metaKey || e.ctrlKey || e.altKey) return;

  const scroller = findPageScroller();
  if (!scroller) return;
  const page = scroller.clientHeight || window.innerHeight;
  let dy = 0;
  switch (e.key) {
    case "ArrowDown":
      dy = 48;
      break;
    case "ArrowUp":
      dy = -48;
      break;
    case "PageDown":
      dy = page * 0.9;
      break;
    case "PageUp":
      dy = -page * 0.9;
      break;
    case "Home":
      dy = -scroller.scrollHeight;
      break;
    case "End":
      dy = scroller.scrollHeight;
      break;
    case " ":
      /* Space activates a focused button/link natively — leave it. */
      if (target?.closest("button, a, [role='button']")) return;
      dy = e.shiftKey ? -page * 0.9 : page * 0.9;
      break;
    default:
      return;
  }
  /* Focus inside a scrollable part of the overlay → native scroll. */
  const active = document.activeElement;
  if (active && active !== document.body && overlayCanConsume(active, dy)) return;
  scroller.scrollTop += dy;
  e.preventDefault();
};

const applyLock = () => {
  if (typeof document === "undefined") return;
  const body = document.body;
  const html = document.documentElement;
  if (!body || !html) return;
  savedOverflow = html.style.overflow;
  html.style.overflow = "hidden";
  /* CSS hook: lets dashboard/workspace panels (progress bars, estimate
     amounts) lift above the backdrop dim and stay scrollable. */
  body.classList.add("modal-open");
  lastTouchY = null;
  window.addEventListener("wheel", onWheelForward, { passive: false });
  window.addEventListener("touchstart", onTouchStart, { passive: true });
  window.addEventListener("touchmove", onTouchMove, { passive: false });
  window.addEventListener("keydown", onKeyForward);
};

const releaseLock = () => {
  if (typeof document === "undefined") return;
  const body = document.body;
  const html = document.documentElement;
  if (!body || !html) return;
  html.style.overflow = savedOverflow;
  body.classList.remove("modal-open");
  lastTouchY = null;
  window.removeEventListener("wheel", onWheelForward);
  window.removeEventListener("touchstart", onTouchStart);
  window.removeEventListener("touchmove", onTouchMove);
  window.removeEventListener("keydown", onKeyForward);
};

/**
 * Lock/unlock body scroll. Safe to call from event handlers as well as
 * effects — calls are reference-counted, so overlapping overlays
 * compose correctly. Prefer the hook + state flip for closing; a
 * manual `setBodyOverflow(false)` must be paired with exactly one
 * prior `setBodyOverflow(true)` from the same owner.
 */
export function setBodyOverflow(shouldHide: boolean): void {
  if (shouldHide) {
    lockCount += 1;
    if (lockCount === 1) applyLock();
  } else {
    if (lockCount === 0) return; // already unlocked — never go negative
    lockCount -= 1;
    if (lockCount === 0) releaseLock();
  }
}

/** Current number of active body scroll locks (diagnostics/tests). */
export function bodyScrollLockCount(): number {
  return lockCount;
}

/**
 * React hook: locks body scroll while `active` is true and always
 * releases it on unmount or when `active` flips to false — including
 * unexpected unmounts. Pair with an Escape/close handler that flips
 * `active` to false so the reset happens immediately on close.
 */
export function useBodyScrollLock(active: boolean): void {
  useEffect(() => {
    if (!active) return;
    setBodyOverflow(true);
    return () => setBodyOverflow(false);
  }, [active]);
}
