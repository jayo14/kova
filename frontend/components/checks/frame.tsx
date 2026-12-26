"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { sessionToken } from "@/lib/api/checks";

export const card = "rounded-2xl border border-[#2A170D]/10 bg-white p-5 shadow-sm";
export const primaryButton =
  "inline-flex items-center justify-center rounded-full bg-[#8A3513] px-5 py-2.5 text-sm font-semibold text-[#FBF7F0] transition hover:bg-[#6E2A0F] disabled:cursor-not-allowed disabled:opacity-50";
export const quietButton =
  "inline-flex items-center justify-center rounded-full border border-[#2A170D]/15 bg-white px-4 py-2 text-sm font-medium text-[#2A170D] transition hover:border-[#8A3513]/40";
export const field =
  "w-full rounded-xl border border-[#2A170D]/15 bg-white px-4 py-2.5 text-base text-[#2A170D] outline-none focus:border-[#8A3513] focus:ring-2 focus:ring-[#8A3513]/20";

/** Header and page width shared by every screen a new user sees. */
export function Frame({ children, links = [] }: { children: React.ReactNode; links?: [string, string][] }) {
  const [signedIn, setSignedIn] = useState(false);
  // Read the cookie after mount so server and browser render the same HTML.
  useEffect(() => {
    const timer = setTimeout(() => setSignedIn(Boolean(sessionToken())), 0);
    return () => clearTimeout(timer);
  }, []);

  return (
    <div className="min-h-screen overflow-x-clip bg-[#FBF7F0] text-[#2A170D]">
      <header className="sticky top-0 z-20 border-b border-[#2A170D]/5 bg-[#FBF7F0]/70 backdrop-blur-xl">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-5 py-4">
        <Link href="/" className="font-heading text-2xl font-bold tracking-tight">
          Kova<span className="text-[#D58A56]">.</span>
        </Link>
        <nav className="flex items-center gap-4 text-sm font-medium text-[#6B5646] sm:gap-6">
          {links.map(([label, href]) => (
            <a key={href} href={href} className="hidden hover:text-[#8A3513] sm:inline">{label}</a>
          ))}
          {signedIn ? (
            <>
              <Link href="/apps" className="hover:text-[#8A3513]">My apps</Link>
              <Link href="/settings" className="hover:text-[#8A3513]">Account</Link>
            </>
          ) : (
            <Link href="/auth/login" className="hover:text-[#8A3513]">Sign in</Link>
          )}
        </nav>
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-5 pb-24">{children}</main>
    </div>
  );
}
