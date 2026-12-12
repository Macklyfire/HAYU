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
 * Why `position: fixed` + saved scroll offset: `overflow: hidden` alone
 * still allows iOS Safari to scroll the body behind the overlay and
 * causes a layout jump when the lock is released. Pinning the body with
 * `position: fixed; top: -scrollY` prevents both; the saved offset is
 * restored on unlock so the page returns to the exact same position.
 *
 * Cleanup guarantee: `useBodyScrollLock` releases the lock in its
 * effect cleanup, so an unexpected unmount (route change, crash
 * boundary, conditional render removal) can never leave the body
 * permanently frozen.
 */

let lockCount = 0;
let savedScrollY = 0;
let savedOverflow = "";
let savedPosition = "";
let savedTop = "";
let savedWidth = "";

const applyLock = () => {
  if (typeof document === "undefined") return;
  const body = document.body;
  if (!body) return;
  savedScrollY = window.scrollY;
  savedOverflow = body.style.overflow;
  savedPosition = body.style.position;
  savedTop = body.style.top;
  savedWidth = body.style.width;
  body.style.overflow = "hidden";
  body.style.position = "fixed";
  body.style.top = `-${savedScrollY}px`;
  body.style.width = "100%";
  /* CSS hook: lets dashboard panels (progress bars, estimate amounts)
     lift above the backdrop dim and stay scrollable while locked. */
  body.classList.add("modal-open");
};

const releaseLock = () => {
  if (typeof document === "undefined") return;
  const body = document.body;
  if (!body) return;
  body.style.overflow = savedOverflow;
  body.style.position = savedPosition;
  body.style.top = savedTop;
  body.style.width = savedWidth;
  body.classList.remove("modal-open");
  window.scrollTo(0, savedScrollY);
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
