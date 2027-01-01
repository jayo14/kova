// The paste-a-link API. Calls are same-origin (see next.config rewrites), so a
// new install needs no CORS setup.
import Cookies from "js-cookie";

const GUEST_COOKIE = "kova_guest";
const SESSION_COOKIE = "access_token";

export type Status = "works" | "broken" | "needs_help";

export interface CheckResult {
  key: string;
  title: string;
  status: Status;
  summary: string;
  steps: string[];
  details: string[];
  needs: "permission" | "login" | "ownership" | null;
  page_url: string;
  fix_prompt: string | null;
  screenshot: string | null;
}

export interface Checkup {
  id: string;
  app_id: string;
  url: string;
  status: "queued" | "running" | "done" | "failed";
  current_step: string | null;
  live_frame: string | null;
  results: CheckResult[];
  error_message: string | null;
  finished_at: string | null;
  daily: boolean;
  allow_test_data: boolean;
  has_login: boolean;
  verify_tag: string | null;
  is_guest: boolean;
  email_alerts: boolean;
}

export interface WatchedApp {
  app_id: string;
  name: string;
  url: string;
  daily: boolean;
  checkup_id: string | null;
  checkup_status: Checkup["status"] | null;
  health: "works" | "broken" | "unknown";
  checked_at: string | null;
}

export class CheckError extends Error {
  constructor(message: string, public status: number) {
    super(message);
  }
}

export const sessionToken = () => Cookies.get(SESSION_COOKIE) ?? null;
export const guestToken = () => Cookies.get(GUEST_COOKIE) ?? null;
const token = () => sessionToken() ?? guestToken();

async function call<T>(path: string, body?: unknown, method = body ? "POST" : "GET"): Promise<T> {
  const auth = token();
  let response: Response;
  try {
    response = await fetch(`/api/v1/checks${path}`, {
      method,
      headers: {
        ...(body ? { "Content-Type": "application/json" } : {}),
        ...(auth ? { Authorization: `Bearer ${auth}` } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new CheckError("Cannot reach Kova. Check your connection and try again.", 0);
  }
  if (response.status === 204) return undefined as T;
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    const detail = data?.detail;
    const message =
      typeof detail === "string"
        ? detail
        : Array.isArray(detail)
          ? "Please check what you typed and try again."
          : "Something went wrong on our side. Please try again.";
    throw new CheckError(message, response.status);
  }
  return data as T;
}

export async function startCheck(url: string) {
  const started = await call<{ checkup_id: string; app_id: string; access_token: string | null }>("", { url });
  if (started.access_token) {
    // The server did not accept a session we had, so drop it and use the new one.
    Cookies.remove(SESSION_COOKIE, { path: "/" });
    Cookies.set(GUEST_COOKIE, started.access_token, { expires: 7, path: "/", sameSite: "lax" });
  }
  return started;
}

export const getCheckup = (id: string) => call<Checkup>(`/${encodeURIComponent(id)}`);

export const runAgain = (
  appId: string,
  options: { allow_test_data?: boolean; login?: { email: string; password: string } } = {},
) => call<{ checkup_id: string }>(`/apps/${appId}/run`, options, "POST");

export const setDaily = (appId: string, enabled: boolean) =>
  call<{ daily: boolean }>(`/apps/${appId}/daily`, { enabled });

export const removeApp = (appId: string) => call<void>(`/apps/${appId}`, undefined, "DELETE");

export const listApps = () =>
  call<{ apps: WatchedApp[]; email_alerts: boolean; is_guest: boolean }>("/apps");

export async function keepAccount(email: string, password: string) {
  const kept = await call<{ access_token: string }>("/keep", { email, password: password || null });
  Cookies.set(SESSION_COOKIE, kept.access_token, { expires: 7, path: "/", sameSite: "lax" });
  Cookies.remove(GUEST_COOKIE, { path: "/" });
}

/** After signing in, bring along anything checked before signing in. */
export async function adoptGuestApps() {
  const guest = guestToken();
  if (!guest || !sessionToken()) return;
  try {
    await call("/adopt", { guest_token: guest });
  } finally {
    Cookies.remove(GUEST_COOKIE, { path: "/" });
  }
}

export const joinWaitlist = (email: string, plan: "builder" | "studio") =>
  call("/waitlist", { email, plan });
