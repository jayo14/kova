"use client";

import { safeRedirect } from "@/lib/safe-redirect";
import { useState, useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { AuthError, AuthShell, authField, authLabel, authLink, authSubmit } from "@/components/auth/auth-shell";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { createClient } from "@/lib/auth/client";
import { formatAuthError } from "@/lib/auth/errors";
import {
  savePendingIntent,
  getPendingIntent,
  clearPendingIntent,
  getPendingIntentFromParams,
  buildExploreDestination,
} from "@/lib/auth/pending-intent";
import { resolveUserOrganization } from "@/lib/auth/organization";

export function SignupContent() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<"idle" | "submitting" | "success">("idle");

  // Save pending intent if provided in URL parameters
  useEffect(() => {
    const fromParams = getPendingIntentFromParams(searchParams);
    if (fromParams) {
      savePendingIntent(fromParams);
    }
  }, [searchParams]);

  // Build query string for login link to preserve intent and redirect
  const loginHref = (() => {
    const params = new URLSearchParams();
    const url = searchParams.get("url");
    const intent = searchParams.get("intent") || searchParams.get("workflow");
    const redirect = searchParams.get("redirect");

    if (url) params.set("url", url);
    if (intent) params.set("intent", intent);
    if (redirect) params.set("redirect", redirect);

    const qs = params.toString();
    return qs ? `/auth/login?${qs}` : "/auth/login";
  })();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !email.trim() || !password.trim() || status === "submitting") return;

    if (password.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }

    setStatus("submitting");
    setError(null);

    const cleanName = name.trim();
    const cleanEmail = email.trim();
    const cleanPassword = password;
    // Clear password immediately from component state
    setPassword("");

    try {
      const supabase = createClient();
      const { data, error: authError } = await supabase.auth.signUp({
        email: cleanEmail,
        password: cleanPassword,
        options: {
          data: { name: cleanName },
        },
      });

      if (authError) {
        setError(formatAuthError(authError));
        setStatus("idle");
        return;
      }

      if (data.user) {
        // Automatically provision workspace (e.g. John's Workspace)
        resolveUserOrganization(data.user);
      }

      setStatus("success");

      // Check for pending exploration intent
      const pendingIntent = getPendingIntent() || getPendingIntentFromParams(searchParams);
      if (pendingIntent) {
        clearPendingIntent();
        router.push(buildExploreDestination(pendingIntent));
        return;
      }

      // Check for custom redirect or default to onboarding
      const redirectParam = searchParams.get("redirect");
      if (redirectParam) {
        router.push(safeRedirect(redirectParam));
      } else {
        router.push("/apps");
      }
      router.refresh();
    } catch (err) {
      setError(formatAuthError(err));
      setStatus("idle");
    }
  };

  const isSubmitting = status === "submitting" || status === "success";

  return (
    <AuthShell title="Keep an eye on" accent="your app." text="An account keeps your results and lets Kova check every day.">
      <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="name" className={authLabel}>Name</label>
            <Input
              id="name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              autoComplete="name"
              disabled={isSubmitting}
              className={authField}
              required
            />
          </div>
          <div>
            <label htmlFor="email" className={authLabel}>Email</label>
            <Input
              id="email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              autoComplete="email"
              disabled={isSubmitting}
              className={authField}
              required
            />
          </div>
          <div>
            <label htmlFor="password" className={authLabel}>Password</label>
            <PasswordInput
              id="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="At least 8 characters"
              autoComplete="new-password"
              disabled={isSubmitting}
              minLength={8}
              className={authField}
              required
            />
          </div>
        <AuthError message={error} />
        <button type="submit" disabled={isSubmitting} className={authSubmit}>
          {isSubmitting ? "Creating your account…" : "Create account"}
        </button>
        <p className="text-center text-sm text-mut">
          By creating an account you accept the <Link href="/terms" className={authLink}>terms</Link> and{" "}
          <Link href="/privacy" className={authLink}>privacy policy</Link>.
        </p>
      </form>
      <p className="mt-6 text-sm text-mut">
        Already have an account? <Link href={loginHref} className={authLink}>Sign in</Link>
      </p>
    </AuthShell>
  );
}
