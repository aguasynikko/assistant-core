// Login error page (app/login-error): when a login round-trip fails (e.g. "State cookie was missing"
// after the back button or a second tab), start a fresh login and come back to the page it began on.

// Where to return after the fresh login: a path on this site only (never another site, never back into
// next-auth's own routes). `value` is next-auth's callback-url cookie; `site` is this site's origin.
export function returnPath(value: string | undefined, site: string): string {
  if (!value) return "/";
  let url: URL;
  try {
    url = new URL(value, site);
  } catch {
    return "/";
  }
  if (url.origin !== new URL(site).origin) return "/";
  if (!value.startsWith("/") && !/^https?:\/\//i.test(value)) return "/";
  if (url.pathname.startsWith("/api/")) return "/";
  return url.pathname + url.search;
}

// Retry automatically at most once a minute, so a broken login never loops between the pages.
// `lastRetry` is the time (ms) of the previous automatic retry, as stored in sessionStorage.
export const AUTO_RETRY_KEY = "login-auto-retry";

export function shouldAutoRetry(lastRetry: string | null, now: number): boolean {
  const last = Number(lastRetry);
  return !lastRetry || !Number.isFinite(last) || now - last > 60_000;
}
