"use client";

import { useEffect, useRef, useState } from "react";
import { card, quietButton } from "./frame";

/** An example of a check, so a visitor sees what they get before pasting a link. */

const APP = "sunnybakes.example";

const CHECKS = [
  { key: "pages", title: "Your pages open", trying: "Opening your links", target: "Menu & prices" },
  { key: "signup", title: "People can sign up", trying: "Creating a test account", target: "Create account" },
  { key: "contact", title: "Your contact form sends", trying: "Sending a test message", target: "Send message" },
] as const;

type Key = (typeof CHECKS)[number]["key"];

const PROBLEMS: Record<Key, { button: string; summary: string; steps: string[] }> = {
  pages: {
    button: "A dead link",
    summary: "The 'Menu & prices' link leads to a page that does not exist.",
    steps: ["Open the home page", "Press 'Menu & prices'"],
  },
  signup: {
    button: "Sign up",
    summary: "Pressing 'Create account' causes a server error.",
    steps: ["Open the sign up page", "Fill in the form", "Press 'Create account'"],
  },
  contact: {
    button: "Contact form",
    summary: "Nothing happens when you press 'Send message'.",
    steps: ["Open the contact page", "Fill in the form", "Press 'Send message'"],
  },
};

const DONE = CHECKS.length;
const STEP_MS = 1100;

function samplePrompt(key: Key): string {
  const { summary, steps } = PROBLEMS[key];
  return [
    `Something is broken in my live app at https://${APP}.`,
    "",
    `Problem: ${summary}`,
    "",
    "How to reproduce:",
    ...steps.map((step, index) => `${index + 1}. ${step}`),
    "",
    "Find the cause and fix it. Do not change anything that is unrelated to this problem.",
  ].join("\n");
}

export function HeroDemo() {
  const [broken, setBroken] = useState<Key>("signup");
  const [step, setStep] = useState(0);
  const [seen, setSeen] = useState(false);
  const [copied, setCopied] = useState(false);
  const root = useRef<HTMLDivElement>(null);

  // Wait until the demo is on screen, so phone visitors do not miss it.
  useEffect(() => {
    const observer = new IntersectionObserver(
      ([entry]) => entry.isIntersecting && setSeen(true),
      { threshold: 0.3 },
    );
    if (root.current) observer.observe(root.current);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!seen || step >= DONE) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const timer = setTimeout(() => setStep(still ? DONE : step + 1), still ? 0 : STEP_MS);
    return () => clearTimeout(timer);
  }, [seen, step]);

  function breakIt(key: Key) {
    setBroken(key);
    setStep(0);
    setCopied(false);
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(samplePrompt(broken));
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  const done = step >= DONE;
  const current = CHECKS[Math.min(step, DONE - 1)];

  return (
    <div ref={root} className={`${card} text-left shadow-lg`}>
      <p className="text-sm font-semibold">Try it on an example app. What should go wrong?</p>
      <div className="mt-2 flex flex-wrap gap-2">
        {CHECKS.map(({ key }) => (
          <button
            key={key}
            type="button"
            aria-pressed={broken === key}
            onClick={() => breakIt(key)}
            className={`rounded-full border px-3 py-1.5 text-sm font-medium transition ${
              broken === key
                ? "border-[#8A3513] bg-[#8A3513] text-[#FBF7F0]"
                : "border-[#2A170D]/15 bg-white hover:border-[#8A3513]/50"
            }`}
          >
            {PROBLEMS[key].button}
          </button>
        ))}
      </div>

      <div className="mt-4 overflow-hidden rounded-xl border border-[#2A170D]/10">
        <div className="flex items-center gap-1.5 bg-[#F1E7D8] px-3 py-2">
          {[0, 1, 2].map((dot) => <span key={dot} className="size-2 rounded-full bg-[#2A170D]/20" />)}
          <span className="ml-2 font-mono text-xs text-[#6B5646]">{APP}</span>
        </div>
        <div className="flex items-center justify-between gap-3 px-4 py-3" aria-hidden="true">
          <span className="text-sm font-semibold">Sunny Bakes</span>
          <span
            className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
              done ? "bg-red-100 text-red-800 ring-2 ring-red-300" : "bg-[#8A3513] text-white ring-4 ring-[#D58A56]/40 motion-safe:animate-pulse"
            }`}
          >
            {done ? PROBLEMS[broken].steps.at(-1)?.replace(/^Press '|'$/g, "") : current.target}
          </span>
        </div>
        <p role="status" className="border-t border-[#2A170D]/10 px-4 py-2 text-xs text-[#6B5646]">
          {done ? "Kova has finished: 1 thing is broken." : `Kova is using the app: ${current.trying.toLowerCase()}…`}
        </p>
      </div>

      <ul className="mt-3 space-y-1.5">
        {CHECKS.map((check, index) => {
          const finished = index < step;
          const failed = finished && check.key === broken;
          return (
            <li key={check.key} className="flex items-center justify-between gap-3 text-sm">
              <span className={finished ? "" : "text-[#6B5646]/60"}>{check.title}</span>
              <span
                className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                  !finished ? "text-[#6B5646]/60" : failed ? "bg-red-100 text-red-800" : "bg-green-100 text-green-800"
                }`}
              >
                {!finished ? (index === step ? "Trying…" : "Waiting") : failed ? "Broken" : "Works"}
              </span>
            </li>
          );
        })}
      </ul>

      {/* Height is reserved so the page does not jump when the answer arrives. */}
      <div className="mt-3 min-h-44">
        {done && (
          <div className="rounded-xl bg-[#FBF7F0] p-3 motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-2">
            <p className="text-sm font-medium">{PROBLEMS[broken].summary}</p>
            <button type="button" onClick={copy} className={`${quietButton} mt-2`}>
              {copied ? "Copied. Paste it into your AI builder" : "Copy fix prompt"}
            </button>
            <p className="mt-2 text-xs text-[#6B5646]">
              With daily checks on, you get an email when something that worked stops working.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
