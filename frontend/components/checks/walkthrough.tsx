"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";

const STEPS = [
  { title: "Paste your link.", text: "That is the whole setup. Kova opens your app in a real browser." },
  { title: "It looks around.", text: "It loads your home page and follows the links, like someone visiting for the first time." },
  { title: "It tries to buy.", text: "Once you have shown the app is yours, it presses your buy button. It never enters a card or pays." },
  { title: "It makes sure.", text: "A failure is tried a second time before Kova calls it broken." },
  { title: "You get the fix.", text: "Copy the prompt, paste it into the tool that built your app, and check again." },
];

// Where Kova's pointer rests in the example shop at each step.
const POINTER = [
  "left-[88%] top-[9%]",
  "left-[51%] top-[23%] sm:left-[72%] sm:top-[20%]",
  "left-[84%] top-[81%]",
  "left-[84%] top-[81%]",
  "left-[86%] top-[92%]",
];

const FIX_PROMPT = `Something is broken in my live app at https://sunnybakes.example.

Problem: Pressing 'Buy now' causes a server error.
Page: https://sunnybakes.example/menu

How to reproduce:
1. Open https://sunnybakes.example/menu
2. Press 'Buy now'

Find the cause and fix it. Do not change anything that is unrelated to this problem.`;

const ease = "transition-all duration-700 ease-out motion-reduce:transition-none";

/** Scrolling walks Kova through an example shop until something breaks. */
export function Walkthrough() {
  const [active, setActive] = useState(0);
  const marks = useRef<(HTMLDivElement | null)[]>([]);

  useEffect(() => {
    // The mark crossing the middle of the screen is the step being read.
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) setActive(Number((entry.target as HTMLElement).dataset.step));
        }
      },
      { rootMargin: "-49% 0px -49% 0px" },
    );
    marks.current.forEach((mark) => mark && observer.observe(mark));
    return () => observer.disconnect();
  }, []);

  return (
    <section id="how" aria-labelledby="how-title" className="relative mx-3 scroll-mt-0 rounded-[2rem] bg-sand lg:rounded-[2.5rem]">
      <h2 id="how-title" className="sr-only">How does Kova check an app?</h2>
      <div aria-hidden="true" className="absolute inset-0 flex flex-col">
        {STEPS.map((step, index) => (
          <div key={step.title} data-step={index} ref={(element) => { marks.current[index] = element; }} className="flex-1" />
        ))}
      </div>
      <div className="h-[420vh]">
        <div className="sticky top-0 mx-auto flex h-svh max-w-[84rem] flex-col justify-center gap-7 px-4 pb-6 pt-24 sm:px-10 [@media(max-height:700px)]:max-lg:gap-4 lg:grid lg:grid-cols-[1fr_1.35fr] lg:items-center lg:gap-16 lg:py-24">
          <ol className="order-2 lg:order-1 lg:space-y-5">
            {STEPS.map((step, index) => {
              const on = active === index;
              return (
                <li key={step.title} className={`${ease} ${on ? "" : "max-lg:sr-only lg:opacity-35"}`}>
                  <h3 className="font-heading text-4xl font-bold leading-none tracking-[-0.035em] xl:text-5xl">{step.title}</h3>
                  <div className={`grid ${ease} ${on ? "grid-rows-[1fr]" : "lg:grid-rows-[0fr]"}`}>
                    <p className="max-w-sm overflow-hidden text-lg leading-relaxed text-mut"><span className="block pt-3">{step.text}</span></p>
                  </div>
                </li>
              );
            })}
          </ol>
          <div className="order-1 lg:order-2"><ExampleShop step={active} /></div>
        </div>
      </div>
    </section>
  );
}

function ExampleShop({ step }: { step: number }) {
  const results = [
    { title: "Your app loads", status: "Works", from: 1 },
    { title: "Your pages open", status: "Works", from: 2 },
    { title: "People can pay you", status: "Broken", from: 3 },
  ];

  return (
    <div aria-hidden="true">
      <div className="relative h-[clamp(15rem,calc(100svh-25rem),21rem)] overflow-hidden rounded-[1.75rem] bg-surface shadow-[0_40px_80px_-50px_rgba(42,23,13,0.6)] sm:h-[clamp(15rem,calc(100svh-25rem),27rem)] lg:h-[clamp(18rem,calc(100svh-15rem),31rem)]">
        <div className="flex h-14 items-center justify-between gap-3 px-3">
          <span className="min-w-0 flex-1 truncate rounded-full bg-paper px-4 py-2 font-mono text-xs sm:text-sm">
            sunnybakes.example{step >= 2 && "/menu"}
          </span>
          <span className={`rounded-full px-4 py-2 text-xs font-semibold ${ease} ${step === 0 ? "bg-brand text-cream" : "bg-paper text-mut"}`}>
            {step === 0 ? "Check my app" : "Kova is using it"}
          </span>
        </div>

        <div className="relative flex h-[calc(100%-3.5rem)] flex-col border-t border-ink/10">
          <div className="flex items-center justify-between px-5 py-4 sm:px-7 [@media(max-height:700px)]:max-lg:hidden">
            <span className="font-serif text-2xl italic">Sunny Bakes</span>
            <span className="flex gap-4 text-xs font-medium sm:text-sm">
              <span className={`rounded-full px-2 ${ease} ${step === 1 ? "bg-clay/40" : ""}`}>Menu</span>
              <span>About</span>
              <span>Contact</span>
            </span>
          </div>
          <div className="grid min-h-0 flex-1 grid-cols-2 gap-5 px-5 pb-5 sm:gap-8 sm:px-7 sm:pb-7 [@media(max-height:700px)]:max-lg:pt-5">
            <div className="relative overflow-hidden rounded-2xl">
              <Image src="/landing/loaves.jpg" alt="" fill sizes="(max-width: 1024px) 50vw, 360px" className="object-cover" />
            </div>
            <div className="flex flex-col justify-end">
              <p className="font-heading text-2xl font-bold leading-none tracking-tight sm:text-4xl">Cinnamon loaf</p>
              <p className="mt-2 text-mut">$12</p>
              <p className={`mt-4 rounded-full bg-ink py-3 text-center text-sm font-semibold text-paper ${ease} ${step === 2 ? "scale-95" : ""}`}>Buy now</p>
            </div>
          </div>

          <div className={`absolute inset-0 flex flex-col items-center justify-center bg-surface ${ease} ${step === 3 ? "opacity-100" : "opacity-0"}`}>
            <p className="font-heading text-7xl font-bold tracking-tighter sm:text-8xl">500</p>
            <p className="mt-2 text-mut">Internal server error</p>
          </div>

          <div className={`absolute inset-0 flex flex-col bg-night p-5 text-cream sm:p-7 ${ease} ${step === 4 ? "" : "translate-y-full"}`}>
            <p className="min-h-0 flex-1 overflow-hidden whitespace-pre-line font-mono text-[11px] leading-[1.55] sm:text-[13px] sm:leading-6">{FIX_PROMPT}</p>
            <p className="mt-3 self-end rounded-full bg-cream px-5 py-2.5 text-sm font-semibold text-night">Copy fix prompt</p>
          </div>
        </div>

        <div className={`absolute z-10 ${ease} ${POINTER[step]}`}>
          <svg width="26" height="26" viewBox="0 0 24 24" className="fill-clay stroke-night" strokeWidth="1.5" strokeLinejoin="round">
            <path d="M4 3l16 7-7 2.5L10 20z" />
          </svg>
        </div>
      </div>

      <ul className="relative mt-3 grid grid-cols-3 gap-2 sm:gap-3">
        {results.map((result) => {
          const known = step >= result.from;
          const broken = result.status === "Broken";
          return (
            <li key={result.title} className={`rounded-2xl p-3 text-xs font-semibold sm:px-4 sm:text-sm ${ease} ${!known ? "bg-surface/40 text-mut" : broken ? "bg-red-800 text-white" : "bg-surface"}`}>
              {result.title}
              <span className={`block font-normal ${known && broken ? "text-white/90" : "text-mut"}`}>{known ? result.status : "Not tried yet"}</span>
            </li>
          );
        })}
      </ul>
      <p className="mt-3 text-center text-xs text-mut">Example shop and results</p>
    </div>
  );
}
