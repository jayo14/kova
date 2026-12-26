"use client";

import { useState } from "react";
import Link from "next/link";
import { Input } from "@/components/ui/input";
import { AuthError, AuthShell, authField, authLabel, authLink, authSubmit } from "@/components/auth/auth-shell";
import { createClient } from "@/lib/auth/client";
import { formatAuthError } from "@/lib/auth/errors";

export function ForgotPasswordContent() {
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [status, setStatus] = useState<"idle" | "submitting">("idle");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || status === "submitting") return;

    setStatus("submitting");
    setError(null);

    const cleanEmail = email.trim();

    try {
      const supabase = createClient();
      const { error: authError } = await supabase.auth.resetPasswordForEmail(cleanEmail, {
        redirectTo: `${window.location.origin}/auth/reset-password`,
      });

      if (authError) {
        setError(formatAuthError(authError));
        setStatus("idle");
        return;
      }

      setSent(true);
    } catch (err) {
      setError(formatAuthError(err));
      setStatus("idle");
    }
  };

  if (sent) {
    return (
      <AuthShell title="Check your" accent="email." text={<>We sent a password reset link to <strong>{email}</strong>.</>}>
        <p className="text-sm text-[#6B5646]">
          Nothing arrived?{" "}
          <button
            type="button"
            onClick={() => {
              setSent(false);
              setEmail("");
              setStatus("idle");
            }}
            className={authLink}
          >
            Try again
          </button>
        </p>
        <p className="mt-4 text-sm"><Link href="/auth/login" className={authLink}>Back to sign in</Link></p>
      </AuthShell>
    );
  }

  return (
    <AuthShell title="Forgot your" accent="password?" text="Enter your email and we will send you a link to reset it.">
      <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="email" className={authLabel}>Email</label>
            <Input
              id="email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              autoComplete="email"
              disabled={status === "submitting"}
              className={authField}
              required
            />
          </div>
        <AuthError message={error} />
        <button type="submit" disabled={status === "submitting"} className={authSubmit}>
          {status === "submitting" ? "Sending…" : "Send reset link"}
        </button>
      </form>
      <p className="mt-6 text-sm"><Link href="/auth/login" className={authLink}>Back to sign in</Link></p>
    </AuthShell>
  );
}
