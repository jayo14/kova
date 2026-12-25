"use client";

import { useState } from "react";
import { joinWaitlist } from "@/lib/api/checks";
import { card, field, Frame, primaryButton, quietButton } from "./frame";
import { LinkForm } from "./link-form";

const STEPS = [
  ["Paste your link", "No account, no setup and nothing to install."],
  ["Watch Kova use it", "It opens your pages and tries your forms the way a visitor would."],
  ["Fix what broke", "Plain English, a screenshot, and a prompt to paste into your AI builder."],
];

const PLANS = [
  { id: null, name: "Free", price: "$0", note: "Early access", points: ["1 app", "Full check with screenshots", "Daily re-checks included for now"] },
  { id: "builder", name: "Builder", price: "$19", note: "Coming soon", points: ["For a product with paying users", "Daily re-checks and email alerts"] },
  { id: "studio", name: "Studio", price: "$59", note: "Coming soon", points: ["For agencies", "Up to 10 client apps"] },
] as const;

export function Landing() {
  return (
    <Frame>
      <section className="py-12 text-center sm:py-20">
        <h1 className="mx-auto max-w-3xl font-heading text-4xl font-bold tracking-tight sm:text-6xl">
          Know your app <em className="font-serif font-normal text-[#8A3513]">still works.</em>
        </h1>
        <p className="mx-auto mt-5 max-w-xl text-lg text-[#6B5646]">
          Built it with Lovable, Bolt, Replit, v0 or Cursor? Kova uses it like a customer would and tells
          you what is broken before they do.
        </p>
        <div className="mt-8"><LinkForm /></div>
        <p className="mt-3 text-sm text-[#6B5646]">
          Kova only reads your pages until you allow it to submit forms. It never deletes or pays for anything.
        </p>
      </section>

      <section aria-label="How it works" className="grid gap-4 sm:grid-cols-3">
        {STEPS.map(([title, text], index) => (
          <div key={title} className={card}>
            <p className="text-sm font-semibold text-[#D58A56]">{index + 1}</p>
            <h2 className="mt-1 font-heading text-xl font-bold">{title}</h2>
            <p className="mt-1 text-sm text-[#6B5646]">{text}</p>
          </div>
        ))}
      </section>

      <section id="pricing" className="mt-20">
        <h2 className="text-center font-heading text-3xl font-bold">Pricing</h2>
        <div className="mt-6 grid gap-4 sm:grid-cols-3">
          {PLANS.map((plan) => (
            <div key={plan.name} className={`${card} flex flex-col`}>
              <p className="text-xs font-semibold uppercase tracking-wide text-[#8A3513]">{plan.note}</p>
              <h3 className="mt-1 font-heading text-xl font-bold">{plan.name}</h3>
              <p className="mt-2 text-3xl font-bold">{plan.price}<span className="text-sm font-normal text-[#6B5646]"> / month</span></p>
              <ul className="mt-3 flex-1 space-y-1 text-sm text-[#6B5646]">
                {plan.points.map((point) => <li key={point}>• {point}</li>)}
              </ul>
              <div className="mt-4">
                {plan.id ? (
                  <Waitlist plan={plan.id} />
                ) : (
                  <a href="#app-url" className={`${primaryButton} w-full`}>Check my app</a>
                )}
              </div>
            </div>
          ))}
        </div>
      </section>
    </Frame>
  );
}

function Waitlist({ plan }: { plan: "builder" | "studio" }) {
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "joined">("idle");
  const [error, setError] = useState<string | null>(null);

  if (state === "joined") return <p role="status" className="text-sm font-medium text-green-700">You are on the list.</p>;
  if (!open) {
    return <button type="button" className={`${quietButton} w-full`} onClick={() => setOpen(true)}>Join the waiting list</button>;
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
      <button type="submit" disabled={state === "sending"} className={`${primaryButton} w-full`}>Join</button>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
    </form>
  );
}
