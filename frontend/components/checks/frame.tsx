"use client";

import { AppShell } from "@/components/shell/app-shell";

export const card = "rounded-[2rem] bg-surface p-6 shadow-[0_18px_40px_-32px_rgba(42,23,13,0.45)] sm:p-8";
export const sandCard = "rounded-[2rem] bg-sand p-6 sm:p-8";
export const primaryButton =
  "inline-flex items-center justify-center whitespace-nowrap rounded-full bg-brand px-6 py-3 text-sm font-semibold text-cream transition hover:bg-brand-hover disabled:cursor-not-allowed disabled:opacity-50";
export const quietButton =
  "inline-flex items-center justify-center whitespace-nowrap rounded-full border border-ink/15 bg-surface px-5 py-2.5 text-sm font-semibold text-ink transition hover:border-brand/50 disabled:opacity-50";
export const field =
  "w-full rounded-2xl border border-ink/15 bg-surface px-4 py-3 text-base text-ink outline-none focus:border-brand focus:ring-2 focus:ring-brand/20";

/** Every screen about your apps sits in the dashboard. */
export function Frame({ children }: { children: React.ReactNode }) {
  return (
    <AppShell>
      <div className="mx-auto w-full max-w-5xl px-4 pb-24 pt-6">{children}</div>
    </AppShell>
  );
}
