"use client";

import { useEffect, useRef, useState } from "react";

const STEPS = [
  {
    title: "Paste your link",
    text: "That is the whole setup. No account, no scripts and nothing added to your computer.",
    visual: <PasteVisual />,
  },
  {
    title: "Watch Kova use it",
    text: "It opens your pages, your checkout and your forms in a real browser, and shows each answer as soon as it is proven.",
    visual: <ChecksVisual />,
  },
  {
    title: "Fix what broke",
    text: "Each problem comes in plain English with a prompt to paste into the AI tool that built your app.",
    visual: <FixVisual />,
  },
  {
    title: "Stop worrying about it",
    text: "Turn on daily checks, and Kova emails you when something that worked stops working.",
    visual: <EmailVisual />,
  },
];

const panel = "flex aspect-square w-full items-center justify-center rounded-[2rem] p-6 sm:p-10";
const TONES = ["bg-clay", "bg-sand", "bg-brand", "bg-night"];

export function HowItWorks() {
  const [active, setActive] = useState(0);
  const items = useRef<(HTMLLIElement | null)[]>([]);

  useEffect(() => {
    // The step crossing the middle of the screen is the one being read.
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) setActive(Number((entry.target as HTMLElement).dataset.step));
        }
      },
      { rootMargin: "-49% 0px -49% 0px" },
    );
    items.current.forEach((item) => item && observer.observe(item));
    return () => observer.disconnect();
  }, []);

  return (
    <div className="grid gap-12 lg:grid-cols-2">
      <div className="hidden lg:block">
        <div className="sticky top-[max(6rem,calc(50vh-17rem))]">
          <div className={`relative ${panel} ${TONES[active]} transition-colors duration-700`}>
            {STEPS.map((step, index) => (
              <div
                key={step.title}
                aria-hidden={active !== index}
                className={`absolute inset-10 flex items-center justify-center transition-all duration-500 ${
                  active === index ? "opacity-100" : "pointer-events-none translate-y-8 scale-95 opacity-0"
                }`}
              >
                {step.visual}
              </div>
            ))}
          </div>
        </div>
      </div>

      <ol>
        {STEPS.map((step, index) => (
          <li
            key={step.title}
            data-step={index}
            ref={(element) => { items.current[index] = element; }}
            className="flex flex-col justify-center py-10 lg:min-h-[75vh] lg:py-0"
          >
            <div className={`${panel} ${TONES[index]} mb-6 lg:hidden`}>{step.visual}</div>
            <div className={`transition-opacity duration-500 ${active === index ? "" : "lg:opacity-30"}`}>
              <span className="font-serif text-5xl italic text-accent-ink">{index + 1}</span>
              <h3 className="mt-3 font-heading text-3xl font-bold tracking-tight sm:text-4xl">{step.title}</h3>
              <p className="mt-3 max-w-md text-lg leading-relaxed text-mut">{step.text}</p>
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}

const sheet = "w-full max-w-sm rounded-3xl bg-surface p-5 text-ink shadow-[0_30px_60px_-30px_rgba(42,23,13,0.6)]";

function PasteVisual() {
  return (
    <div className="w-full max-w-sm rounded-full bg-surface p-2 pl-5 shadow-[0_30px_60px_-30px_rgba(42,23,13,0.6)]">
      <div className="flex items-center justify-between gap-2">
        <span className="font-mono text-sm text-ink">
          sunnybakes.example<span className="ml-0.5 motion-safe:animate-pulse">|</span>
        </span>
        <span className="shrink-0 whitespace-nowrap rounded-full bg-ink px-4 py-2.5 text-sm font-semibold text-paper">Check my app</span>
      </div>
    </div>
  );
}

function ChecksVisual() {
  const rows = [
    ["Your app loads", "Works", "bg-green-100 text-green-800 dark:bg-green-950 dark:text-green-300"],
    ["Your pages open", "Works", "bg-green-100 text-green-800 dark:bg-green-950 dark:text-green-300"],
    ["People can pay you", "Broken", "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300"],
    ["People can log in", "Needs your help", "bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200"],
  ];
  return (
    <ul className="w-full max-w-sm space-y-3">
      {rows.map(([title, status, tone]) => (
        <li key={title} className="flex items-center justify-between gap-3 rounded-2xl bg-surface px-4 py-3.5 text-sm font-semibold text-ink shadow-sm">
          {title}
          <span className={`shrink-0 rounded-full px-3 py-1 text-xs font-bold ${tone}`}>{status}</span>
        </li>
      ))}
    </ul>
  );
}

function FixVisual() {
  return (
    <div className={sheet}>
      <p className="text-xs font-semibold uppercase tracking-widest text-accent-ink">Fix prompt</p>
      <p className="mt-3 font-mono text-[13px] leading-6">
        Something is broken in my live app.<br /><br />
        Problem: Pressing “Buy now” causes a server error.<br /><br />
        Find the cause and fix it.
      </p>
      <p className="mt-4 rounded-full bg-sand py-2.5 text-center text-sm font-semibold">Copy</p>
    </div>
  );
}

function EmailVisual() {
  return (
    <div className={sheet}>
      <div className="flex items-center gap-3">
        <span className="flex size-10 items-center justify-center rounded-full bg-brand font-heading font-bold text-cream">K</span>
        <div>
          <p className="text-sm font-semibold">Kova</p>
          <p className="text-xs text-mut">to you</p>
        </div>
      </div>
      <p className="mt-4 font-heading text-lg font-bold">Something broke on your app</p>
      <p className="mt-1 text-sm text-mut">These worked before and do not now:</p>
      <p className="mt-2 rounded-2xl bg-sand p-3 text-sm">Pressing “Buy now” causes a server error.</p>
    </div>
  );
}
