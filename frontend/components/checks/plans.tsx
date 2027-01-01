"use client";

import { useState } from "react";
import { joinWaitlist } from "@/lib/api/checks";
import { PLANS } from "./content";
import { field } from "./frame";

export function PlanCard({ plan, email, onStart }: { plan: (typeof PLANS)[number]; email?: string; onStart: () => void }) {
  const current = !plan.id;
  return (
    <div className={`flex h-full flex-col rounded-[2rem] p-8 transition duration-300 hover:-translate-y-1.5 ${current ? "bg-night text-cream" : "bg-sand"}`}>
          <div className="flex items-center justify-between">
            <h3 className="font-heading text-xl font-bold">{plan.name}</h3>
            <span className={`rounded-full px-3 py-1 text-xs font-semibold ${current ? "bg-clay text-night" : "bg-surface"}`}>{plan.note}</span>
          </div>
          <p className="mt-8 font-heading text-6xl font-bold tracking-tight">
            {plan.price}<span className="text-base font-normal opacity-60"> /month</span>
          </p>
          <ul className="mt-8 flex-1 space-y-3 text-sm">
            {plan.points.map((point) => (
              <li key={point} className="flex items-center gap-3">
                <span aria-hidden="true" className={current ? "text-clay" : "text-accent-ink"}>✓</span>
                {point}
              </li>
            ))}
          </ul>
          <div className="mt-8">
            {plan.id ? (
              <Waitlist plan={plan.id} defaultEmail={email} />
            ) : (
              <button type="button" onClick={onStart} className="w-full rounded-full bg-cream py-3 text-sm font-semibold text-night transition hover:bg-surface">
                Check my app
              </button>
            )}
          </div>
        </div>
  );
}

function Waitlist({ plan, defaultEmail = "" }: { plan: "builder" | "studio"; defaultEmail?: string }) {
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState(defaultEmail);
  const [state, setState] = useState<"idle" | "sending" | "joined">("idle");
  const [error, setError] = useState<string | null>(null);
  const button = "w-full rounded-full bg-surface py-3 text-sm font-semibold transition hover:bg-ink hover:text-paper";

  if (state === "joined") return <p role="status" className="py-3 text-center text-sm font-semibold text-green-800 dark:text-green-400">You are on the list.</p>;
  if (!open) {
    return <button type="button" className={button} onClick={() => setOpen(true)}>Join the waiting list</button>;
  }
  return (
    <form
      className="space-y-2"
      onSubmit={async (event) => {
        event.preventDefault();
        setState("sending");
        setError(null);
        try {
          await joinWaitlist(email, plan);
          setState("joined");
        } catch (problem) {
          setError((problem as Error).message);
          setState("idle");
        }
      }}
    >
      <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" aria-label="Email" className={field} />
      <button type="submit" disabled={state === "sending"} className={button}>Join</button>
      {error && <p role="alert" className="text-sm text-red-700 dark:text-red-400">{error}</p>}
    </form>
  );
}
