"use client";

import { useEffect, useState } from "react";
import type { DocHeading } from "@/lib/docs";

/** The last heading that has scrolled past the top bar is the one being read. */
function useCurrentHeading(headings: DocHeading[]) {
  const [current, setCurrent] = useState("");
  useEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      const atEnd = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4;
      const passed = headings.filter(({ id }) => (document.getElementById(id)?.getBoundingClientRect().top ?? Infinity) < 130);
      setCurrent((atEnd && window.scrollY > 0 ? headings.at(-1) : passed.at(-1))?.id ?? "");
    };
    const schedule = () => { frame ||= requestAnimationFrame(update); };
    schedule();
    window.addEventListener("scroll", schedule, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", schedule);
    };
  }, [headings]);
  return current;
}

export function DocsToc({ headings }: { headings: DocHeading[] }) {
  const current = useCurrentHeading(headings);
  return (
    <nav aria-labelledby="on-this-page" className="text-sm">
      <p id="on-this-page" className="mb-3 font-heading font-bold tracking-tight">On this page</p>
      <ul className="space-y-2">
        {headings.map(({ id, text, level }) => (
          <li key={id} className={level === 3 ? "pl-4" : ""}>
            <a
              href={`#${id}`}
              aria-current={current === id ? "location" : undefined}
              className={`block leading-snug transition-colors ${current === id ? "font-semibold text-accent-ink" : "text-mut hover:text-ink"}`}
            >
              {text}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/** The same list for narrow screens, folded away until it is wanted. */
export function DocsTocFold({ headings }: { headings: DocHeading[] }) {
  return (
    <details className="group mb-8 rounded-2xl bg-sand px-5 py-3.5 xl:hidden">
      <summary className="flex cursor-pointer list-none items-center justify-between font-semibold [&::-webkit-details-marker]:hidden">
        On this page
        <span aria-hidden="true" className="text-xl transition group-open:rotate-45">+</span>
      </summary>
      <ul className="space-y-2.5 pb-2 pt-4">
        {headings.filter(({ level }) => level === 2).map(({ id, text }) => (
          <li key={id}>
            <a
              href={`#${id}`}
              onClick={(event) => event.currentTarget.closest("details")?.removeAttribute("open")}
              className="text-mut hover:text-ink"
            >
              {text}
            </a>
          </li>
        ))}
      </ul>
    </details>
  );
}
