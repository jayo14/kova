"use client";

import { useEffect, useRef } from "react";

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
    }, { threshold: 0.12 });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={ref} className={`reveal ${className}`} style={{ transitionDelay: `${delay}ms` }}>
      {children}
    </div>
  );
}

/**
 * Writes how far an element has travelled up the screen (0 to 1) into its
 * --p CSS variable, so styles can follow the scroll without re-rendering.
 */
export function useScrollProgress<T extends HTMLElement>(from = 0.9, to = 0.3) {
  const ref = useRef<T>(null);

  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      element.style.setProperty("--p", "1");
      return;
    }
    let frame = 0;
    const update = () => {
      frame = 0;
      const height = window.innerHeight;
      const travelled = (height * from - element.getBoundingClientRect().top) / (height * (from - to));
      element.style.setProperty("--p", String(Math.min(1, Math.max(0, travelled))));
    };
    const schedule = () => {
      frame ||= requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
    };
  }, [from, to]);

  return ref;
}
