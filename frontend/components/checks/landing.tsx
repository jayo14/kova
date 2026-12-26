"use client";

import { useState } from "react";
import { joinWaitlist } from "@/lib/api/checks";
import { card, field, Frame, primaryButton, quietButton } from "./frame";
import { LinkForm } from "./link-form";
import { ProductPreview, Reveal } from "./motion";

const STEPS = [
  ["Paste your link", "No account, no setup and nothing to install."],
  ["Watch Kova use it", "It opens your pages and tries your forms the way a visitor would."],
  ["Fix what broke", "Plain English, a screenshot, and a prompt to paste into your AI builder."],
];

const BUILDERS = ["Lovable", "Bolt", "Replit", "v0", "Cursor"];

const bento =
  "group h-full rounded-3xl border border-[#2A170D]/10 bg-white/70 p-6 backdrop-blur transition duration-300 hover:-translate-y-1 hover:border-[#8A3513]/30 hover:shadow-xl hover:shadow-[#8A3513]/10";

const PLANS = [
  { id: null, name: "Free", price: "$0", note: "Early access", points: ["1 app", "Full check with screenshots", "Daily re-checks included for now"] },
  { id: "builder", name: "Builder", price: "$19", note: "Coming soon", points: ["For a product with paying users", "Daily re-checks and email alerts"] },
  { id: "studio", name: "Studio", price: "$59", note: "Coming soon", points: ["For agencies", "Up to 10 client apps"] },
] as const;

export function Landing() {
  return (
    <Frame links={[["How it works", "#how"], ["What you get", "#get"], ["Pricing", "#pricing"]]}>
      <section className="relative isolate pt-14 text-center sm:pt-24">
        <div aria-hidden="true" className="pointer-events-none absolute -top-24 left-1/2 -z-10 h-[44rem] w-screen -translate-x-1/2 overflow-hidden">
          <div className="hero-grid absolute inset-0" />
          <div className="aurora absolute left-[12%] top-10 size-96 rounded-full bg-[#D58A56]/30 blur-3xl" />
          <div className="aurora absolute right-[10%] top-40 size-80 rounded-full bg-[#8A3513]/20 blur-3xl [animation-delay:-7s]" />
        </div>

        <p className="rise inline-flex items-center gap-2 rounded-full border border-[#2A170D]/10 bg-white/70 px-4 py-1.5 text-sm font-medium backdrop-blur">
          <span className="relative flex size-2">
            <span className="absolute inline-flex size-full rounded-full bg-green-500 opacity-75 motion-safe:animate-ping" />
            <span className="relative inline-flex size-2 rounded-full bg-green-600" />
          </span>
          Free during early access
        </p>
        <h1 className="rise mx-auto mt-6 max-w-4xl font-heading text-5xl font-bold leading-[1.05] tracking-tight [animation-delay:90ms] sm:text-7xl">
          Know your app <em className="shimmer font-serif font-normal">still works.</em>
        </h1>
        <p className="rise mx-auto mt-6 max-w-xl text-lg text-[#6B5646] [animation-delay:180ms]">
          Built it with AI? Kova uses it like a customer would and tells you what is broken before
          they do.
        </p>
        <div className="rise mt-9 [animation-delay:270ms]"><LinkForm /></div>
        <p className="rise mt-4 text-sm text-[#6B5646] [animation-delay:340ms]">
          No account needed. Kova only reads your pages until you prove the app is yours and allow more.
        </p>
        <div className="rise mt-14 [animation-delay:450ms]"><ProductPreview /></div>
      </section>

      <section aria-label="Built for AI-made apps" className="mt-16">
        <p className="text-center text-sm font-medium text-[#6B5646]">For apps built with</p>
        <div className="marquee mt-4 overflow-hidden">
          <div className="marquee-track flex w-max">
            {[0, 1].map((copy) => (
              <ul key={copy} aria-hidden={copy === 1} className="flex shrink-0 gap-16 pr-16">
                {[...BUILDERS, ...BUILDERS].map((name, index) => (
                  <li key={index} className="font-heading text-2xl font-bold text-[#2A170D]/35">{name}</li>
                ))}
              </ul>
            ))}
          </div>
        </div>
      </section>

      <section id="how" className="mt-28 scroll-mt-24">
        <Reveal><h2 className="text-center font-heading text-3xl font-bold sm:text-4xl">How it works</h2></Reveal>
        <div className="mt-10 grid gap-4 sm:grid-cols-3">
          {STEPS.map(([title, text], index) => (
            <Reveal key={title} delay={index * 120}>
              <div className={bento}>
                <span className="flex size-10 items-center justify-center rounded-2xl bg-gradient-to-br from-[#D58A56] to-[#8A3513] font-bold text-white transition group-hover:scale-110">
                  {index + 1}
                </span>
                <h3 className="mt-5 font-heading text-xl font-bold">{title}</h3>
                <p className="mt-2 text-sm text-[#6B5646]">{text}</p>
              </div>
            </Reveal>
          ))}
        </div>
      </section>

      <section id="get" className="mt-28 scroll-mt-24">
        <Reveal><h2 className="text-center font-heading text-3xl font-bold sm:text-4xl">What you get</h2></Reveal>
        <div className="mt-10 grid gap-4 sm:grid-cols-5">
          <Reveal className="sm:col-span-3">
            <div className={bento}>
              <h3 className="font-heading text-xl font-bold">The fix, written for you</h3>
              <p className="mt-2 text-sm text-[#6B5646]">Copy it, paste it into your AI builder, then check again.</p>
              <pre className="mt-5 overflow-hidden whitespace-pre-wrap rounded-2xl bg-[#2A170D] p-4 font-mono text-xs leading-6 text-[#F1E7D8]">
                {"Something is broken in my live app.\n\nProblem: Pressing 'Create account' causes a server error.\n\nFind the cause and fix it."}
                <span className="ml-1 inline-block h-3 w-1.5 bg-[#D58A56] motion-safe:animate-pulse" />
              </pre>
            </div>
          </Reveal>
          <Reveal delay={120} className="sm:col-span-2">
            <div className={bento}>
              <h3 className="font-heading text-xl font-bold">A heads-up when it breaks</h3>
              <p className="mt-2 text-sm text-[#6B5646]">Turn on daily checks and Kova emails you when something stops working.</p>
              <div className="mt-5 rounded-2xl border border-[#2A170D]/10 bg-white p-4 shadow-lg transition duration-500 group-hover:-rotate-2">
                <p className="text-xs text-[#6B5646]">Kova · now</p>
                <p className="mt-1 text-sm font-semibold">Something broke on your app</p>
                <p className="mt-1 text-xs text-[#6B5646]">These worked before and do not now…</p>
              </div>
            </div>
          </Reveal>
          <Reveal className="sm:col-span-5">
            <div className={`${bento} flex flex-wrap items-center justify-between gap-4`}>
              <div>
                <h3 className="font-heading text-xl font-bold">A straight answer</h3>
                <p className="mt-2 text-sm text-[#6B5646]">For your pages, sign up, log in, contact, subscribe and search.</p>
              </div>
              <div className="flex flex-wrap gap-2 text-sm font-semibold">
                <span className="rounded-full bg-green-100 px-4 py-1.5 text-green-800">Works</span>
                <span className="rounded-full bg-red-100 px-4 py-1.5 text-red-800">Broken</span>
                <span className="rounded-full bg-amber-100 px-4 py-1.5 text-amber-900">Needs your help</span>
              </div>
            </div>
          </Reveal>
        </div>
      </section>

      <section id="pricing" className="mt-28 scroll-mt-24">
        <Reveal><h2 className="text-center font-heading text-3xl font-bold sm:text-4xl">Pricing</h2></Reveal>
        <div className="mt-6 grid gap-4 sm:grid-cols-3">
          {PLANS.map((plan, index) => (
            <Reveal key={plan.name} delay={index * 120}>
            <div className={`${card} flex h-full flex-col transition duration-300 hover:-translate-y-1 hover:shadow-xl ${plan.id ? "" : "ring-2 ring-[#8A3513]"}`}>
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
            </Reveal>
          ))}
        </div>
      </section>

      <Reveal className="mt-28">
        <section className="relative overflow-hidden rounded-[2rem] bg-[#2A170D] px-6 py-16 text-center text-[#FBF7F0]">
          <div aria-hidden="true" className="aurora absolute -top-24 left-1/3 size-80 rounded-full bg-[#D58A56]/35 blur-3xl" />
          <h2 className="relative font-heading text-3xl font-bold sm:text-5xl">Find out before your customers do.</h2>
          <a href="#app-url" className="relative mt-8 inline-flex rounded-full bg-[#FBF7F0] px-7 py-3 font-semibold text-[#2A170D] transition hover:scale-105">
            Check my app
          </a>
        </section>
      </Reveal>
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
