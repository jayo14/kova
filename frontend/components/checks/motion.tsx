"use client";

import { useEffect, useRef, useState } from "react";

/** Slides its content in when it is scrolled to. */
export function Reveal({ children, delay = 0, className = "" }: {
  children: React.ReactNode;
  delay?: number;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const element = ref.current;
    // Anything already on screen stays put, so nothing flashes on load.
    if (!element || element.getBoundingClientRect().top < window.innerHeight) return;
    element.classList.add("reveal-hidden");
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      element.classList.remove("reveal-hidden");
      observer.disconnect();
    }, { threshold: 0.15 });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={ref} className={`reveal ${className}`} style={{ transitionDelay: `${delay}ms` }}>
      {children}
    </div>
  );
}

const CHECKS = [
  { title: "Your app loads", status: "Works" },
  { title: "Your pages open", status: "Works" },
  { title: "People can sign up", status: "Broken" },
  { title: "Your contact form sends", status: "Works" },
];
// One step per check, then the answer stays up for a few beats before replaying.
const LAST_STEP = CHECKS.length + 4;

/** A looping picture of a check in progress, using an example app. */
export function ProductPreview() {
  const [tick, setTick] = useState(0);

  useEffect(() => {
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const timer = setInterval(
      () => setTick((now) => (still ? CHECKS.length : (now + 1) % LAST_STEP)),
      1100,
    );
    return () => clearInterval(timer);
  }, []);

  const done = tick >= CHECKS.length;

  return (
    <figure className="relative mx-auto max-w-4xl text-left">
      <div aria-hidden="true" className="absolute -inset-6 -z-10 rounded-[2.5rem] bg-gradient-to-r from-[#D58A56]/30 via-[#8A3513]/20 to-[#D58A56]/30 blur-3xl" />
      <div className="overflow-hidden rounded-2xl border border-white/60 bg-white/80 shadow-2xl shadow-[#8A3513]/15 backdrop-blur-xl">
        <div className="flex items-center gap-1.5 border-b border-[#2A170D]/10 px-4 py-3">
          <span className="size-2.5 rounded-full bg-[#FF5F57]" />
          <span className="size-2.5 rounded-full bg-[#FEBC2E]" />
          <span className="size-2.5 rounded-full bg-[#28C840]" />
          <span className="mx-auto rounded-md bg-[#F1E7D8] px-6 py-1 font-mono text-xs text-[#6B5646]">sunnybakes.example</span>
        </div>
        <div className="grid sm:grid-cols-[1.1fr_1fr]">
          <div aria-hidden="true" className="relative hidden space-y-3 bg-gradient-to-br from-[#FBF7F0] to-[#F1E7D8] p-6 sm:block">
            <div className="h-3 w-24 rounded-full bg-[#2A170D]/70" />
            <div className="h-6 w-4/5 rounded-lg bg-[#2A170D]/15" />
            <div className="h-6 w-3/5 rounded-lg bg-[#2A170D]/15" />
            <div className="space-y-2 pt-3">
              <div className="h-9 rounded-lg border border-[#2A170D]/10 bg-white" />
              <div className="h-9 rounded-lg border border-[#2A170D]/10 bg-white" />
              <div className={`h-9 rounded-lg transition-colors duration-500 ${done ? "bg-red-500" : "bg-[#8A3513]"}`} />
            </div>
            <svg
              viewBox="0 0 24 24"
              className="absolute size-6 drop-shadow-md transition-all duration-700 ease-out"
              style={{ left: `${[30, 55, 45, 70][Math.min(tick, 3)]}%`, top: `${[18, 42, 80, 66][Math.min(tick, 3)]}%` }}
            >
              <path d="M5 3l14 8-6 1.5L10 19z" fill="#2A170D" stroke="white" strokeWidth="1.5" />
            </svg>
          </div>
          <div className="min-h-72 p-5">
            <p className="font-heading text-lg font-bold">{done ? "1 thing is broken" : "Kova is using your app…"}</p>
            <div className="mt-2 h-1 overflow-hidden rounded-full bg-[#F1E7D8]">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#D58A56] to-[#8A3513] transition-all duration-700"
                style={{ width: `${(Math.min(tick, CHECKS.length) / CHECKS.length) * 100}%` }}
              />
            </div>
            <ul className="mt-4 space-y-2">
              {CHECKS.map((check, index) => (
                <li
                  key={check.title}
                  className={`flex items-center justify-between gap-2 rounded-xl border border-[#2A170D]/10 bg-white px-3 py-2 text-sm transition-all duration-500 ${
                    index < tick ? "translate-y-0 opacity-100" : "translate-y-2 opacity-0"
                  }`}
                >
                  {check.title}
                  <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${check.status === "Broken" ? "bg-red-100 text-red-800" : "bg-green-100 text-green-800"}`}>
                    {check.status}
                  </span>
                </li>
              ))}
            </ul>
            <div className={`mt-3 rounded-full bg-[#2A170D] py-2 text-center text-xs font-semibold text-[#FBF7F0] transition-all duration-500 ${done ? "opacity-100" : "translate-y-2 opacity-0"}`}>
              Copy fix prompt
            </div>
          </div>
        </div>
      </div>
      <figcaption className="mt-3 text-center text-xs text-[#6B5646]">An example check</figcaption>
    </figure>
  );
}
