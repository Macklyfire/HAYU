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
 * Why no `position: fixed` pinning anymore: the app shells
 * (.gov-portal-main / .gov-workspace-main) are now fixed-height flex
 * rows whose main column is the scroll container. Pinning the body
 * with `position: fixed` would collapse those containers and freeze
 * every tab. Instead the lock only:
 *   1. sets `overflow: hidden` on <html> so the window itself never
 *      scrolls (the internal containers still scroll freely), and
 *   2. adds the `modal-open` class to <body>, which lifts the
 *      dashboard panels above the backdrop dim (see
 *      ExecutiveConsole.css) so progress bars and estimate amounts
 *      stay visible and scrollable while an overlay is open.
 * The overlay backdrop still covers the screen and blocks clicks
 * outside the modal; only scrolling is allowed through.
 *
 * Cleanup guarantee: `useBodyScrollLock` releases the lock in its
 * effect cleanup, so an unexpected unmount (route change, crash
 * boundary, conditional render removal) can never leave the body
 * permanently frozen.
 */

let lockCount = 0;
let savedOverflow = "";

/**
 * Wheel forwarding: the modal backdrop covers the whole screen, so a
 * mouse wheel over the dimmed page would scroll the backdrop (which
 * has nothing to scroll) instead of the page behind it. While locked,
 * wheel events that land on the backdrop itself (not on the modal or
 * any inner scrollable element) are forwarded to the page's scroll
 * container (.gov-portal-main / .gov-workspace-main). Clicks stay
 * blocked by the backdrop; only scrolling passes through.
 */
const onWheelForward = (e: WheelEvent) => {
  const target = e.target as HTMLElement | null;
  if (!target || !target.classList?.contains("modal-backdrop")) return;
  const scroller =
    document.querySelector<HTMLElement>(".gov-workspace-main") ??
    document.querySelector<HTMLElement>(".gov-portal-main");
  if (!scroller) return;
  scroller.scrollTop += e.deltaY;
  e.preventDefault();
};

const applyLock = () => {
  if (typeof document === "undefined") return;
  const body = document.body;
  const html = document.documentElement;
  if (!body || !html) return;
  savedOverflow = html.style.overflow;
  html.style.overflow = "hidden";
  /* CSS hook: lets dashboard panels (progress bars, estimate amounts)
     lift above the backdrop dim and stay scrollable while locked. */
  body.classList.add("modal-open");
  window.addEventListener("wheel", onWheelForward, { passive: false });
};

const releaseLock = () => {
  if (typeof document === "undefined") return;
  const body = document.body;
  const html = document.documentElement;
  if (!body || !html) return;
  html.style.overflow = savedOverflow;
  body.classList.remove("modal-open");
  window.removeEventListener("wheel", onWheelForward);
};

/**
 * Lock/unlock body scroll. Safe to call from event handlers (close
 * buttons, Escape) as well as effects — calls are reference-counted,
 * so overlapping overlays compose correctly.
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
