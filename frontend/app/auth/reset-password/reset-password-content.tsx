"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { PasswordInput } from "@/components/ui/password-input";
import { AuthError, AuthShell, authField, authLabel, authLink, authSubmit } from "@/components/auth/auth-shell";
import { createClient } from "@/lib/auth/client";
import { formatAuthError } from "@/lib/auth/errors";

type Phase = "form" | "success" | "error";

export function ResetPasswordContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const resetToken = searchParams.get("token");

  const [phase, setPhase] = useState<Phase>(resetToken ? "form" : "error");
  const [error, setError] = useState<string | null>(
    resetToken ? null : "Invalid reset link. Please request a new one.",
  );
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [status, setStatus] = useState<"idle" | "submitting">("idle");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!password.trim() || status === "submitting") return;

    if (password.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }

    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setStatus("submitting");
    setError(null);

    const cleanPassword = password;
    setPassword("");
    setConfirmPassword("");

    try {
      const supabase = createClient();
      const { error: authError } = await supabase.auth.confirmPasswordReset(
        resetToken ?? "",
        cleanPassword,
      );

      if (authError) {
        setError(formatAuthError(authError));
        setStatus("idle");
        return;
      }

      setPhase("success");
    } catch (err: unknown) {
      setError(formatAuthError(err));
      setStatus("idle");
    }
  };

  if (phase === "error") {
    return (
      <AuthShell title="Link" accent="expired." text={error || "This reset link is invalid or has expired."}>
        <p className="text-sm"><Link href="/auth/forgot-password" className={authLink}>Request a new link</Link></p>
      </AuthShell>
    );
  }

  if (phase === "success") {
    return (
      <AuthShell title="Password" accent="updated." text="You can now sign in with your new password.">
        <button type="button" onClick={() => router.push("/auth/login")} className={authSubmit}>Sign in</button>
      </AuthShell>
    );
  }

  return (
    <AuthShell title="Set a new" accent="password." text="Choose one you have not used elsewhere.">
      <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="password" className={authLabel}>New password</label>
            <PasswordInput
              id="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="At least 8 characters"
              autoComplete="new-password"
              disabled={status === "submitting"}
              minLength={8}
              className={authField}
              required
            />
          </div>
          <div>
            <label htmlFor="confirmPassword" className={authLabel}>Confirm password</label>
            <PasswordInput
              id="confirmPassword"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              autoComplete="new-password"
              disabled={status === "submitting"}
              className={authField}
              required
            />
          </div>
        <AuthError message={error} />
        <button type="submit" disabled={status === "submitting"} className={authSubmit}>
          {status === "submitting" ? "Updating…" : "Update password"}
        </button>
      </form>
      <p className="mt-6 text-sm"><Link href="/auth/login" className={authLink}>Back to sign in</Link></p>
    </AuthShell>
  );
}
