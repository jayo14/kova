"use client";

import { ThemeToggle } from "@/components/theme/theme-toggle";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { sessionToken } from "@/lib/api/checks";
import { Coverage } from "./coverage";
import { Daily } from "./daily";
import { Hero } from "./hero";
import { Reveal, useScrollProgress } from "./motion";
import { accent, heading } from "./type";
import { PlanCard, PLANS } from "./plans";
import { Walkthrough } from "./walkthrough";

const BUILDERS = [
  ["Lovable", "/builders/lovable.svg"],
  ["Bolt", "/builders/bolt.svg"],
  ["Replit", "/builders/replit.png"],
  ["v0", "/builders/v0.png"],
  ["Cursor", "/builders/cursor.png"],
  ["Base44", "/builders/base44.png"],
];

const STATEMENT =
  "The home page loads, so everything looks fine. Meanwhile, nobody has been able to pay you since Tuesday.";

const QUESTIONS = [
  ["Do I need to know how to code?", "No. You paste a link, and anything broken comes with a prompt you paste into the tool that built your app."],
  ["Could it mess up my app?", "To begin with Kova only reads your pages and uses search. After you show the app is yours and allow it, it sends your forms and opens your checkout. It never pays or deletes anything."],
  ["How do I show an app is mine?", "Kova gives you a short line to add to your home page. Paste it into your AI builder, publish, and run the check again."],
  ["Does it prove my whole app works?", "No. It covers what is listed on your results page, and says so when it cannot tell."],
  ["Which apps can it check?", "Web apps with a public link, however they were built."],
];

const NAV = [["How it works", "#how"], ["What it checks", "#checks"], ["Pricing", "#pricing"]];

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
        <Statement />
        <Walkthrough />
        <Coverage />
        <Daily />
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
    <header className="fixed inset-x-0 top-6 z-30 px-6">
      <div className="mx-auto flex max-w-5xl items-center justify-between rounded-full border border-ink/10 bg-surface/90 py-2 pl-6 pr-2 shadow-[0_10px_30px_-18px_rgba(42,23,13,0.4)] backdrop-blur">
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

/** A sentence that darkens word by word as it is scrolled through. */
function Statement() {
  const ref = useScrollProgress<HTMLParagraphElement>(0.8, 0.25);
  const words = STATEMENT.split(" ");
  return (
    <section className="mx-auto max-w-[84rem] px-5 py-28 sm:px-10 sm:py-44">
      <p ref={ref} className="max-w-6xl text-balance font-heading text-[clamp(2.4rem,6vw,6rem)] font-bold leading-[1.02] tracking-[-0.04em] [--p:0]">
        {words.map((word, index) => (
          <span key={index} style={{ opacity: `clamp(0.16, calc(var(--p) * ${words.length} - ${index}), 1)` }}>
            {word}{" "}
          </span>
        ))}
      </p>
      <div className="mt-16 flex flex-wrap items-center gap-x-8 gap-y-4 sm:mt-24">
        <p className="text-mut">For apps made with</p>
        <ul className="flex flex-wrap gap-x-8 gap-y-4 font-heading text-2xl font-bold tracking-tight">
          {BUILDERS.map(([name, icon]) => (
            <li key={name} className="flex items-center gap-2.5">
              {/* On white, because some of these marks vanish on a dark page. */}
              <span className="flex size-9 items-center justify-center overflow-hidden rounded-xl bg-white p-1">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={icon} alt="" width={28} height={28} loading="lazy" className="size-full rounded-lg object-contain" />
              </span>
              {name}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

function Pricing() {
  return (
    <section id="pricing" className="mx-auto mt-32 max-w-[84rem] scroll-mt-28 px-3 sm:mt-44 sm:px-10">
      <Reveal>
        <h2 className={`${heading} px-2`}>Start free. <span className={`${accent} max-sm:block`}>Stay calm.</span></h2>
      </Reveal>
      <div className="mt-12 grid gap-3 md:grid-cols-3">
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
    <section className="mx-auto mt-32 grid max-w-[84rem] gap-10 px-5 sm:mt-44 sm:px-10 lg:grid-cols-[1fr_1.35fr]">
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
  const wordmark = useScrollProgress<HTMLParagraphElement>(1.1, 0.9);
  return (
    <section className="mt-32 p-3 sm:mt-44">
      <div className="grid gap-3 lg:grid-cols-[1fr_1.15fr]">
        <div className="relative min-h-[26rem] overflow-hidden rounded-[2rem] lg:min-h-[40rem] lg:rounded-[2.5rem]">
          <Image src="/landing/team.jpg" alt="Two people smiling over a laptop in a cafe" fill sizes="(max-width: 1024px) 100vw, 700px" className="object-cover object-[50%_80%]" />
        </div>
        <div className="flex flex-col justify-end rounded-[2rem] bg-clay p-6 pt-24 text-night sm:p-10 lg:rounded-[2.5rem] xl:p-14">
          <Reveal>
            <h2 className={heading}>Find out before <em className="block font-serif font-normal">they do.</em></h2>
            <button type="button" onClick={startCheck} className="mt-10 rounded-full bg-[#2A170D] px-8 py-4 font-semibold text-cream transition hover:scale-105">
              Check my app
            </button>
          </Reveal>
        </div>
      </div>
      <footer className="mt-3 overflow-hidden rounded-[2rem] bg-night px-6 pt-8 text-cream sm:px-10 lg:rounded-[2.5rem]">
        <div className="flex flex-wrap justify-between gap-4 text-sm text-cream/75">
          <nav aria-label="Footer" className="flex flex-wrap gap-6">
            {NAV.map(([label, href]) => <a key={href} href={href} className="hover:text-white">{label}</a>)}
            <Link href="/auth/login" className="hover:text-white">Sign in</Link>
          </nav>
          <p>© {new Date().getFullYear()} Kova</p>
        </div>
        <p
          ref={wordmark}
          aria-hidden="true"
          className="-mb-[0.06em] mt-10 select-none text-center font-heading text-[33vw] font-bold leading-[0.8] tracking-[-0.06em] [--p:0]"
        >
          <span className="inline-block" style={{ transform: "translateY(calc((1 - var(--p)) * 35%))" }}>Kova<span className="text-clay">.</span></span>
        </p>
      </footer>
    </section>
  );
}
