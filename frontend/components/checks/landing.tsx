"use client";

import { useState } from "react";
import { joinWaitlist } from "@/lib/api/checks";
import { card, field, Frame, primaryButton, quietButton } from "./frame";
import { HeroDemo } from "./hero-demo";
import { LinkForm } from "./link-form";

const GAINS = [
  ["A straight answer", "Works, Broken or Needs your help for each thing Kova tried, with a picture of what it saw."],
  ["The fix, written for you", "Copy the prompt, paste it into Lovable, Bolt, Replit, v0 or Cursor, then check again."],
  ["Fewer surprises", "Turn on daily checks and Kova keeps trying your app after you have moved on."],
];

const PLANS = [
  { id: null, name: "Free", price: "$0", note: "Early access", points: ["1 app", "Full check with screenshots", "Daily re-checks included for now"] },
  { id: "builder", name: "Builder", price: "$19", note: "Coming soon", points: ["For a product with paying users", "Daily re-checks and email alerts"] },
  { id: "studio", name: "Studio", price: "$59", note: "Coming soon", points: ["For agencies", "Up to 10 client apps"] },
] as const;

export function Landing() {
  return (
    <Frame>
      <section className="grid items-center gap-10 py-8 sm:py-12 lg:grid-cols-2">
        <div className="text-center lg:text-left">
          <h1 className="font-heading text-4xl font-bold tracking-tight sm:text-5xl">
            Find what&apos;s broken in your app <em className="font-serif font-normal text-[#8A3513]">before your customers do.</em>
          </h1>
          <p className="mx-auto mt-5 max-w-xl text-lg text-[#6B5646] lg:mx-0">
            Paste your link. Kova uses your app like a customer would, shows you what works and what
            doesn&apos;t, and writes the message that gets it fixed.
          </p>
          <div className="mt-7"><LinkForm /></div>
          <p className="mt-3 text-sm font-medium">Free to try · No account · Nothing to install</p>
          <p className="mt-1 text-sm text-[#6B5646]">
            Kova only reads your pages until you allow it to submit forms. It never deletes or pays for anything.
          </p>
        </div>
        <HeroDemo />
      </section>

      <section aria-labelledby="gains" className="mt-6">
        <h2 id="gains" className="text-center font-heading text-3xl font-bold">What you get</h2>
        <div className="mt-6 grid gap-4 sm:grid-cols-3">
          {GAINS.map(([title, text]) => (
            <div key={title} className={card}>
              <h3 className="font-heading text-xl font-bold">{title}</h3>
              <p className="mt-1 text-sm text-[#6B5646]">{text}</p>
            </div>
          ))}
        </div>
        <p className="mt-4 text-center text-sm text-[#6B5646]">
          Kova looks for: home page and links, sign up, log in, contact, subscribe and search.
        </p>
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
