/**
 * Seamless in-app navigation between the Personal Portfolio (`/`) and the
 * Project Management System (`/pms`) without a full page reload.
 *
 * `navigateSpa` pushes the new path onto the history stack and notifies
 * React Router (via a synthetic `popstate` event, which BrowserRouter
 * listens to) so the entry router in `src/App.tsx` re-renders the correct
 * view instantly. Browser Back/Forward keep working because every switch
 * is a real history entry.
 */
export function navigateSpa(path: string): void {
  if (typeof window === "undefined") return;
  const target = path.startsWith("/") ? path : `/${path}`;
  if (window.location.pathname === target) {
    window.scrollTo({ top: 0, behavior: "smooth" });
    return;
  }
  window.history.pushState({}, "", target);
  window.dispatchEvent(new PopStateEvent("popstate"));
  /* Land at the top of the newly shown view (portfolio hero / PMS login
     portal) instead of carrying over the previous page's scroll offset. */
  window.scrollTo({ top: 0, behavior: "auto" });
}

/** True when the current path belongs to the PMS portal (`/pms` or `/pms/*`). */
export function isPmsPath(pathname: string): boolean {
  return pathname === "/pms" || pathname.startsWith("/pms/");
}
