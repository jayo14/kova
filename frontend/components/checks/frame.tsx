"use client";

import { AppShell } from "@/components/shell/app-shell";

export const card = "rounded-[2rem] bg-surface p-6 sm:p-8";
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
      <div className="mx-auto w-full max-w-6xl px-3 pb-24 pt-3 sm:px-5">{children}</div>
    </AppShell>
  );
}

/** The heading every dashboard screen opens with. */
export function PageTitle({ children, action }: { children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4 px-2 pb-8 pt-10 sm:pt-14">
      <h1 className="font-heading text-5xl font-bold leading-[0.95] tracking-[-0.04em] [&_em]:font-serif [&_em]:font-normal [&_em]:tracking-[-0.02em] [&_em]:text-accent-ink sm:text-7xl">
        {children}
      </h1>
      {action}
    </div>
  );
}
