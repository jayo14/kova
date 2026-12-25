import Cookies from "js-cookie";

export type UserMetadata = { name?: string; onboarding_step?: number };
export type User = { id: string; email: string; name?: string; user_metadata?: UserMetadata };
export type Session = { access_token: string; user: User };

export type JwtPayload = {
  sub?: string;
  id?: string;
  email?: string;
  name?: string;
  user_metadata?: UserMetadata;
  exp?: number;
};

let _cachedUser: User | null = null;
let _cachedToken: string | null = null;
let _cachedUserExpiresAt = 0;
let _lastRateLimitedAt = 0;
let _inFlightUserPromise: Promise<{ data: { user: User | null }; error: Error | null }> | null = null;
const USER_CACHE_TTL_MS = 60_000;
const RATE_LIMIT_BACKOFF_MS = 30_000;

function toError(err: unknown): Error {
  return err instanceof Error ? err : new Error(String(err));
}

function parseJwtPayload(token: string): JwtPayload | null {
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return null;
    const base64Url = parts[1];
    const base64 = base64Url.replace(/-/g, "+").replace(/_/g, "/");
    const jsonPayload = decodeURIComponent(
      atob(base64)
        .split("")
        .map((c) => "%" + ("00" + c.charCodeAt(0).toString(16)).slice(-2))
        .join("")
    );
    return JSON.parse(jsonPayload);
  } catch {
    return null;
  }
}

export class CustomAuthClient {
  private listeners: Array<(event: string, session: Session | null) => void> = [];
  
  public auth = {
    getUser: async () => {
      let token;
      if (typeof window !== "undefined") {
        token = Cookies.get("access_token");
      }
      
      if (!token) {
        _cachedUser = null;
        _cachedToken = null;
        return { data: { user: null }, error: null };
      }

      // 1. Fast in-memory cache hit
      if (_cachedUser && _cachedToken === token && Date.now() < _cachedUserExpiresAt) {
        return { data: { user: _cachedUser }, error: null };
      }

      // 2. If recently rate-limited (HTTP 429), avoid spamming backend and decode locally
      if (Date.now() - _lastRateLimitedAt < RATE_LIMIT_BACKOFF_MS) {
        if (_cachedUser && _cachedToken === token) {
          return { data: { user: _cachedUser }, error: null };
        }
        const payload = parseJwtPayload(token);
        if (payload && (payload.sub || payload.id)) {
          const fallbackUser: User = {
            id: payload.sub || payload.id || "",
            email: payload.email || "",
            name: payload.user_metadata?.name || payload.name || undefined,
          };
          _cachedUser = fallbackUser;
          _cachedToken = token;
          _cachedUserExpiresAt = Date.now() + USER_CACHE_TTL_MS;
          return { data: { user: fallbackUser }, error: null };
        }
      }

      // 3. Deduplicate concurrent in-flight requests
      if (_inFlightUserPromise) {
        return _inFlightUserPromise;
      }

      _inFlightUserPromise = (async () => {
        try {
          const res = await fetch("/api/v1/auth/me", {
            headers: { Authorization: `Bearer ${token}` }
          });
          if (!res.ok) {
            if (res.status === 429) {
              _lastRateLimitedAt = Date.now();
            }
            // If rate-limited or transient network error, fall back to cached user or decoded JWT payload
            if (_cachedUser && _cachedToken === token) {
              return { data: { user: _cachedUser }, error: null };
            }
            const payload = parseJwtPayload(token);
            if (payload && (payload.sub || payload.id)) {
              const fallbackUser: User = {
                id: payload.sub || payload.id || "",
                email: payload.email || "",
                name: payload.user_metadata?.name || payload.name || undefined,
              };
              _cachedUser = fallbackUser;
              _cachedToken = token;
              _cachedUserExpiresAt = Date.now() + USER_CACHE_TTL_MS;
              return { data: { user: fallbackUser }, error: null };
            }
            return { data: { user: null }, error: new Error("Not logged in") };
          }
          const user = (await res.json()) as User;
          _cachedUser = user;
          _cachedToken = token;
          _cachedUserExpiresAt = Date.now() + USER_CACHE_TTL_MS;
          return { data: { user }, error: null };
        } catch (err) {
          // Fall back to decoded JWT token if offline or transient fetch failure
          const payload = parseJwtPayload(token);
          if (payload && (payload.sub || payload.id)) {
            const fallbackUser: User = {
              id: payload.sub || payload.id || "",
              email: payload.email || "",
              name: payload.user_metadata?.name || payload.name || undefined,
            };
            return { data: { user: fallbackUser }, error: null };
          }
          return { data: { user: null }, error: toError(err) };
        }
      })().finally(() => {
        _inFlightUserPromise = null;
      });

      return _inFlightUserPromise;
    },
    
    getSession: async () => {
      let token;
      if (typeof window !== "undefined") {
        token = Cookies.get("access_token");
      }
      if (!token) return { data: { session: null }, error: null };
      
      try {
        // Fast path: if token matches cached user, return immediately without network
        if (_cachedUser && _cachedToken === token && Date.now() < _cachedUserExpiresAt) {
          return { data: { session: { access_token: token, user: _cachedUser } }, error: null };
        }
        const { data: { user } } = await this.auth.getUser();
        if (!user) {
          // If token exists, don't drop session on transient user fetch error
          const payload = parseJwtPayload(token);
          if (payload && (payload.sub || payload.id)) {
            const fallbackUser: User = {
              id: payload.sub || payload.id || "",
              email: payload.email || "",
              name: payload.name || undefined,
            };
            return { data: { session: { access_token: token, user: fallbackUser } }, error: null };
          }
          return { data: { session: null }, error: null };
        }
        return { data: { session: { access_token: token, user } }, error: null };
      } catch (err) {
        return { data: { session: null }, error: toError(err) };
      }
    },
    
    signInWithPassword: async ({ email, password }: { email: string; password: string }) => {
      try {
        const res = await fetch("/api/v1/auth/login", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email, password })
        });
        const data = await res.json();
        if (!res.ok) return { data: { user: null }, error: new Error(data.detail || "Login failed") };
        
        Cookies.set("access_token", data.access_token, { expires: 7, path: '/' });
        this.notify(data.session);
        return { data: { user: data.user, session: { access_token: data.access_token, user: data.user } }, error: null };
      } catch (err) {
        return { data: { user: null }, error: toError(err) };
      }
    },
    
    signUp: async ({ email, password, options }: { email: string; password: string; options?: { data?: { name?: string } } }) => {
      try {
        const res = await fetch("/api/v1/auth/register", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email, password, name: options?.data?.name })
        });
        const data = await res.json();
        if (!res.ok) return { data: { user: null }, error: new Error(data.detail || "Registration failed") };
        
        Cookies.set("access_token", data.access_token, { expires: 7, path: '/' });
        this.notify(data.session);
        return { data: { user: data.user, session: { access_token: data.access_token, user: data.user } }, error: null };
      } catch (err) {
        return { data: { user: null }, error: toError(err) };
      }
    },
    
    signOut: async () => {
      _cachedUser = null;
      _cachedToken = null;
      _cachedUserExpiresAt = 0;
      Cookies.remove("access_token", { path: '/' });
      this.notify(null);
      return { error: null };
    },
    
    onAuthStateChange: (callback: (event: string, session: Session | null) => void) => {
      this.listeners.push(callback);
      return {
        data: {
          subscription: { unsubscribe: () => {
            this.listeners = this.listeners.filter(cb => cb !== callback);
          }}
        }
      };
    },

    resetPasswordForEmail: async (email: string, options?: unknown) => {
      try {
        const res = await fetch("/api/v1/auth/reset-password", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email })
        });
        if (!res.ok) return { data: { user: null }, error: new Error("Failed to send reset email") };
        return { data: { user: null }, error: null };
      } catch (err) {
        return { data: { user: null }, error: toError(err) };
      }
    },
    
    confirmPasswordReset: async (resetToken: string, password: string) => {
      try {
        const res = await fetch("/api/v1/auth/reset-password/confirm", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ token: resetToken, new_password: password }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) return { error: new Error(data.detail || "Failed to reset password") };
        return { error: null };
      } catch (err) {
        return { error: toError(err) };
      }
    },

    updateUser: async (attrs: {
      password?: string;
      currentPassword?: string;
      email?: string;
      data?: Record<string, string>;
    }) => {
      const token = typeof window !== "undefined" ? Cookies.get("access_token") : undefined;
      if (!token) {
        return { data: { user: null }, error: new Error("Not authenticated") };
      }

      try {
        if (attrs.password) {
          const res = await fetch("/api/v1/auth/change-password", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({ new_password: attrs.password, current_password: attrs.currentPassword }),
          });
          const data = await res.json().catch(() => ({}));
          if (!res.ok) {
            return { data: { user: null }, error: new Error(data.detail || "Failed to update password") };
          }
          // The old token stopped working with the old password.
          if (data.access_token) {
            Cookies.set("access_token", data.access_token, { expires: 7, path: "/" });
          }
        }

        if (attrs.email || attrs.data?.name) {
          const res = await fetch("/api/v1/auth/me", {
            method: "PATCH",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${Cookies.get("access_token")}`,
            },
            body: JSON.stringify({
              name: attrs.data?.name,
              email: attrs.email,
              current_password: attrs.currentPassword,
            }),
          });
          const data = await res.json().catch(() => ({}));
          if (!res.ok) {
            const detail = typeof data.detail === "string" ? data.detail : "Failed to update profile";
            return { data: { user: null }, error: new Error(detail) };
          }
          Cookies.set("access_token", data.access_token, { expires: 7, path: "/" });
          _cachedUser = null;
        }

        const { data } = await this.auth.getUser();
        return { data: { user: data.user }, error: null };
      } catch (err) {
        return { data: { user: null }, error: toError(err) };
      }
    },
    
    deleteUser: async () => {
      let token = "";
      if (typeof window !== "undefined") {
        token = Cookies.get("access_token") || "";
      }
      if (!token) return { data: { user: null }, error: new Error("Not logged in") };
      try {
        const res = await fetch("/api/v1/auth/me", {
          method: "DELETE",
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!res.ok) {
          const data = await res.json().catch(() => ({}));
          return { data: { user: null }, error: new Error(data.detail || "Failed to delete account") };
        }
        Cookies.remove("access_token", { path: "/" });
        this.notify(null);
        return { data: { user: null }, error: null };
      } catch (err) {
        return { data: { user: null }, error: toError(err) };
      }
    },

    refreshSession: async () => {
      return await this.auth.getSession();
    },
    
    admin: {
      deleteUser: async (id?: string) => {
        return await this.auth.deleteUser();
      }
    }
  };

  private notify(session: Session | null) {
    this.listeners.forEach(cb => cb("SIGNED_IN", session));
  }
}

export function createClient() {
  return new CustomAuthClient();
}
