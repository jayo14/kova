"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { sessionToken } from "@/lib/api/checks";

export const card = "rounded-[2rem] bg-white p-6 shadow-[0_18px_40px_-32px_rgba(42,23,13,0.45)] sm:p-8";
export const sandCard = "rounded-[2rem] bg-[#F1E7D8] p-6 sm:p-8";
export const primaryButton =
  "inline-flex items-center justify-center whitespace-nowrap rounded-full bg-[#8A3513] px-6 py-3 text-sm font-semibold text-[#FBF7F0] transition hover:bg-[#6E2A0F] disabled:cursor-not-allowed disabled:opacity-50";
export const quietButton =
  "inline-flex items-center justify-center whitespace-nowrap rounded-full border border-[#2A170D]/15 bg-white px-5 py-2.5 text-sm font-semibold text-[#2A170D] transition hover:border-[#8A3513]/50 disabled:opacity-50";
export const field =
  "w-full rounded-2xl border border-[#2A170D]/15 bg-white px-4 py-3 text-base text-[#2A170D] outline-none focus:border-[#8A3513] focus:ring-2 focus:ring-[#8A3513]/20";

const navLink = "rounded-full px-4 py-2 transition hover:bg-[#F1E7D8] hover:text-[#2A170D]";

/** Header and page width shared by every screen a new user sees. */
export function Frame({ children }: { children: React.ReactNode }) {
  const [signedIn, setSignedIn] = useState(false);
  // Read the cookie after mount so server and browser render the same HTML.
  useEffect(() => {
    const timer = setTimeout(() => setSignedIn(Boolean(sessionToken())), 0);
    return () => clearTimeout(timer);
  }, []);

  return (
    <div className="light-only min-h-screen overflow-x-clip bg-[#FBF7F0] text-[#2A170D]">
      <header className="sticky top-3 z-20 px-3">
        <div className="mx-auto flex max-w-5xl items-center justify-between rounded-full bg-white/90 py-2 pl-6 pr-2 shadow-[0_12px_30px_-20px_rgba(42,23,13,0.5)] backdrop-blur">
          <Link href="/" className="font-heading text-2xl font-bold tracking-tight">
            Kova<span className="text-[#D58A56]">.</span>
          </Link>
          <nav className="flex items-center gap-1 text-sm font-semibold text-[#6B5646]">
            {signedIn ? (
              <>
                <Link href="/apps" className={navLink}>My apps</Link>
                <Link href="/settings" className={navLink}>Account</Link>
              </>
            ) : (
              <Link href="/auth/login" className={navLink}>Sign in</Link>
            )}
          </nav>
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-4 pb-24 pt-6">{children}</main>
    </div>
  );
}
