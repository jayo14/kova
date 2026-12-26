"use client";

import { ThemeToggle } from "@/components/theme/theme-toggle";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { sessionToken } from "@/lib/api/checks";
import { Explorer } from "./explorer";
import { Hero } from "./hero";
import { HowItWorks } from "./how-it-works";
import { Reveal, useScrollProgress } from "./motion";
import { PlanCard, PLANS } from "./plans";

const BUILDERS = ["Lovable", "Bolt", "Replit", "v0", "Cursor"];

const STATEMENT =
  "You built it in a weekend. Real people use it every day. If checkout breaks on a Tuesday, who tells you?";

const QUESTIONS = [
  ["Do I need to know how to code?", "No. You paste a link, and anything broken comes with a prompt you paste into the tool that built your app."],
  ["Could it mess up my app?", "To begin with Kova only reads your pages and uses search. After you show the app is yours and allow it, it sends your forms and opens your checkout. It never pays or deletes anything."],
  ["How do I show an app is mine?", "Kova gives you a short line to add to your home page. Paste it into your AI builder, publish, and run the check again."],
  ["Does it prove my whole app works?", "No. It covers what is listed on your results page, and says so when it cannot tell."],
  ["Which apps can it check?", "Web apps with a public link, however they were built."],
];

const NAV = [["How it works", "#how"], ["What it checks", "#checks"], ["Pricing", "#pricing"]];

const heading = "font-heading text-4xl font-bold leading-[1.05] tracking-[-0.03em] sm:text-6xl";
const accent = "font-serif font-normal italic text-accent-ink";

function startCheck() {
  const input = document.getElementById("app-url");
  input?.scrollIntoView({ block: "center" });
  input?.focus({ preventScroll: true });
}

export function Landing() {
  return (
    <div className="overflow-x-clip bg-paper text-ink">
      <Nav />
      <main>
        <Hero />
        <Builders />
        <Statement />

        <section id="how" className="mx-auto max-w-6xl scroll-mt-24 px-5">
          <Reveal>
            <h2 className={`${heading} text-center`}>From link to <span className={accent}>answer.</span></h2>
          </Reveal>
          <div className="mt-10"><HowItWorks /></div>
        </section>

        <section id="checks" className="mx-auto mt-28 max-w-6xl scroll-mt-24 px-3 sm:px-5">
          <Reveal>
            <h2 className={`${heading} mb-12 px-2 sm:max-w-2xl`}>The parts that lose you <span className={accent}>customers.</span></h2>
          </Reveal>
          <Reveal><Explorer /></Reveal>
        </section>

        <Pricing />
        <Questions />
        <Closing />
      </main>
    </div>
  );
}

function Nav() {
  const [signedIn, setSignedIn] = useState(false);
  // Read the cookie after mount so server and browser render the same HTML.
  useEffect(() => {
    const timer = setTimeout(() => setSignedIn(Boolean(sessionToken())), 0);
    return () => clearTimeout(timer);
  }, []);

  return (
    <header className="fixed inset-x-0 top-4 z-30 px-3">
      <div className="rise mx-auto flex max-w-3xl items-center justify-between rounded-full border border-ink/10 bg-surface/90 py-2 pl-6 pr-2 shadow-[0_10px_30px_-18px_rgba(42,23,13,0.4)] backdrop-blur">
        <Link href="/" className="font-heading text-2xl font-bold tracking-tight">
          Kova<span className="text-clay">.</span>
        </Link>
        <nav className="hidden gap-7 text-sm font-medium text-mut md:flex">
          {NAV.map(([label, href]) => <a key={href} href={href} className="transition hover:text-ink">{label}</a>)}
        </nav>
        <div className="flex items-center gap-1">
          <ThemeToggle />
          <Link href={signedIn ? "/apps" : "/auth/login"} className="rounded-full px-4 py-2 text-sm font-medium hover:bg-sand">
            {signedIn ? "My apps" : "Sign in"}
          </Link>
          <button type="button" onClick={startCheck} className="rounded-full bg-ink px-5 py-2.5 text-sm font-semibold text-paper transition hover:bg-brand hover:text-cream">
            Try it
          </button>
        </div>
      </div>
    </header>
  );
}

function Builders() {
  return (
    <section aria-label="Works with apps from AI builders" className="mx-auto mt-16 max-w-4xl px-5">
      <p className="text-center text-sm font-medium text-mut">For apps made with</p>
      <div className="marquee mt-5 overflow-hidden">
        <div className="marquee-track flex w-max">
          {[0, 1].map((copy) => (
            <ul key={copy} aria-hidden={copy === 1} className="flex shrink-0 gap-20 pr-20">
              {[...BUILDERS, ...BUILDERS].map((name, index) => (
                <li key={index} className="font-heading text-2xl font-bold text-ink/30">{name}</li>
              ))}
            </ul>
          ))}
        </div>
      </div>
    </section>
  );
}

/** A sentence that darkens word by word as it is scrolled through. */
function Statement() {
  const ref = useScrollProgress<HTMLParagraphElement>(0.85, 0.3);
  const words = STATEMENT.split(" ");
  return (
    <section className="mx-auto max-w-4xl px-5 py-32 sm:py-48">
      <p ref={ref} className="text-center font-heading text-3xl font-bold leading-snug tracking-tight [--p:0] sm:text-5xl sm:leading-[1.25]">
        {words.map((word, index) => (
          <span key={index} style={{ opacity: `clamp(0.14, calc(var(--p) * ${words.length} - ${index}), 1)` }}>
            {word}{" "}
          </span>
        ))}
      </p>
    </section>
  );
}

function Pricing() {
  return (
    <section id="pricing" className="mx-auto mt-32 max-w-6xl scroll-mt-24 px-3 sm:px-5">
      <Reveal>
        <h2 className={`${heading} text-center`}>Start free. <span className={accent}>Stay calm.</span></h2>
      </Reveal>
      <div className="mt-12 grid gap-4 md:grid-cols-3">
        {PLANS.map((plan, index) => (
          <Reveal key={plan.name} delay={index * 100}>
            <PlanCard plan={plan} onStart={startCheck} />
          </Reveal>
        ))}
      </div>
    </section>
  );
}

function Questions() {
  return (
    <section className="mx-auto mt-32 grid max-w-6xl gap-10 px-5 lg:grid-cols-[1fr_1.5fr]">
      <Reveal>
        <h2 className={heading}>Fair <span className={accent}>questions.</span></h2>
      </Reveal>
      <div className="space-y-3">
        {QUESTIONS.map(([question, answer], index) => (
          <Reveal key={question} delay={index * 60}>
            <details className="faq group rounded-3xl bg-surface px-6 py-5" name="faq">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-semibold [&::-webkit-details-marker]:hidden">
                {question}
                <span aria-hidden="true" className="flex size-8 shrink-0 items-center justify-center rounded-full bg-sand text-xl transition duration-300 group-open:rotate-45">+</span>
              </summary>
              <p className="mt-3 max-w-xl leading-relaxed text-mut">{answer}</p>
            </details>
          </Reveal>
        ))}
      </div>
    </section>
  );
}

function Closing() {
  return (
    <section className="mt-32 px-3 pb-3 sm:px-5 sm:pb-5">
      <div className="mx-auto max-w-[88rem] overflow-hidden rounded-[2.5rem] bg-night text-cream">
        <div className="grid lg:grid-cols-2">
          <div className="flex flex-col justify-center p-8 py-16 sm:p-16">
            <Reveal>
              <h2 className={heading}>Sleep well. <span className="font-serif font-normal italic text-clay">Kova&apos;s looking.</span></h2>
              <button type="button" onClick={startCheck} className="mt-10 rounded-full bg-cream px-8 py-4 font-semibold text-night transition hover:scale-105">
                Check my app
              </button>
            </Reveal>
          </div>
          <div className="relative min-h-72 lg:min-h-[30rem]">
            <Image src="/landing/team.jpg" alt="Two people smiling over a laptop in a cafe" fill sizes="(max-width: 1024px) 100vw, 700px" className="object-cover object-[50%_65%]" />
          </div>
        </div>
        <footer className="border-t border-white/10 px-8 pt-8 sm:px-16">
          <div className="flex flex-wrap justify-between gap-4 text-sm text-cream/70">
            <nav className="flex flex-wrap gap-6">
              {NAV.map(([label, href]) => <a key={href} href={href} className="hover:text-white">{label}</a>)}
              <Link href="/auth/login" className="hover:text-white">Sign in</Link>
            </nav>
            <p>© {new Date().getFullYear()} Kova</p>
          </div>
          <p aria-hidden="true" className="mt-6 select-none text-center font-heading text-[28vw] font-bold leading-[0.8] tracking-tighter text-cream/10 xl:text-[22rem]">
            Kova.
          </p>
        </footer>
      </div>
    </section>
  );
}
