/**
 * The page to go to after signing in, only if it is on this site. A prefix check
 * is not enough: browsers read "/\evil.com" and "/<tab>/evil.com" as another host.
 */
export function safeRedirect(target: string | null | undefined, fallback = "/apps"): string {
  if (!target?.startsWith("/")) return fallback;
  const here = "http://kova.invalid";
  const url = new URL(target, here);
  return url.origin === here ? url.pathname + url.search + url.hash : fallback;
}
