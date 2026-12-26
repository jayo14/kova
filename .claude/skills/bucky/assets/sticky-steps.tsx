"use client";

import { useEffect, useRef, useState } from "react";

export interface Step {
  title: string;
  text: string;
  /** A small drawing of this step, built from real product UI. */
  visual: React.ReactNode;
  /** Flat background class for the panel behind the drawing. */
  tone: string;
}

/** Numbered steps scroll on the right while a panel on the left changes to match. */
export function StickySteps({ steps }: { steps: Step[] }) {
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

  const panel = "flex aspect-square w-full items-center justify-center rounded-[2rem] p-6 sm:p-10";

  return (
    <div className="grid gap-12 lg:grid-cols-2">
      <div className="hidden lg:block">
        <div className="sticky top-[max(6rem,calc(50vh-17rem))]">
          <div className={`relative ${panel} ${steps[active].tone} transition-colors duration-700`}>
            {steps.map((step, index) => (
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
        {steps.map((step, index) => (
          <li
            key={step.title}
            data-step={index}
            ref={(element) => { items.current[index] = element; }}
            className="flex flex-col justify-center py-10 lg:min-h-[75vh] lg:py-0"
          >
            <div className={`${panel} ${step.tone} mb-6 lg:hidden`}>{step.visual}</div>
            <div className={`transition-opacity duration-500 ${active === index ? "" : "lg:opacity-30"}`}>
              <span className="text-5xl italic">{index + 1}</span>
              <h3 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl">{step.title}</h3>
              <p className="mt-3 max-w-md text-lg leading-relaxed opacity-80">{step.text}</p>
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}
