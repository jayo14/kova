"use client";

import Image from "next/image";
import { LinkForm } from "./link-form";
import { useScrollProgress } from "./motion";

export function Hero() {
  // Starts already part of the way, and opens up to full width as you scroll.
  const photo = useScrollProgress<HTMLDivElement>(0.75, 0.1);

  return (
    <section className="px-3 pt-28 sm:px-5">
      <div className="mx-auto max-w-4xl text-center">
        <h1 className="rise font-heading text-[2.9rem] font-bold leading-[0.98] tracking-[-0.035em] sm:text-[4.75rem]">
          Know your app <br /><em className="font-serif font-normal tracking-[-0.02em] text-accent-ink">still works.</em>
        </h1>
        <p className="rise mx-auto mt-5 max-w-lg text-lg leading-relaxed text-mut [animation-delay:100ms]">
          Kova uses your app the way a customer would, and tells you what broke before they have to.
        </p>
        <div className="rise mt-6 [animation-delay:200ms]"><LinkForm /></div>
        <p className="rise mt-4 text-sm text-mut [animation-delay:280ms]">
          Free during early access. No account, nothing to install.
        </p>
      </div>

      <div ref={photo} className="rise mx-auto mt-8 max-w-[88rem] [--p:0] [animation-delay:360ms]">
        <div
          className="relative h-[30rem] overflow-hidden rounded-[2rem] bg-night sm:h-[42rem] sm:rounded-[2.5rem]"
          style={{ transform: "scale(calc(0.9 + var(--p) * 0.1))" }}
        >
          <Image
            src="/landing/hero.jpg"
            alt="A shop owner in a striped apron checking her tablet behind the counter"
            fill
            sizes="(max-width: 1440px) 100vw, 1408px"
            loading="eager"
            fetchPriority="high"
            className="object-cover object-[38%_75%]"
            style={{ transform: "scale(calc(1.12 - var(--p) * 0.12))" }}
          />

          <div aria-label="Example results" role="group" className="absolute inset-x-4 bottom-4 sm:inset-x-auto sm:bottom-8 sm:right-8 sm:w-[21rem]">
            <FloatingCard delay="0.9s" className="hidden sm:block">
              <Row title="Your pages open" status="Works" />
            </FloatingCard>
            <FloatingCard delay="1.25s" className="mt-3">
              <Row title="People can pay you" status="Broken" />
              <p className="mt-2 text-sm text-mut">Pressing “Buy now” causes a server error.</p>
              <div className="mt-3 rounded-full bg-ink py-2.5 text-center text-sm font-semibold text-paper">
                Copy fix prompt
              </div>
            </FloatingCard>
            <p className="mt-2 text-center text-xs font-medium text-white/90 drop-shadow">Example results</p>
          </div>
        </div>
      </div>
    </section>
  );
}

function FloatingCard({ children, delay, className = "" }: { children: React.ReactNode; delay: string; className?: string }) {
  return (
    <div className={`rise ${className}`} style={{ animationDelay: delay }}>
      <div className="floating rounded-3xl bg-surface p-4 text-left shadow-[0_20px_50px_-20px_rgba(42,23,13,0.55)]">
        {children}
      </div>
    </div>
  );
}

function Row({ title, status }: { title: string; status: "Works" | "Broken" }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-sm font-semibold">{title}</span>
      <span className={`rounded-full px-3 py-1 text-xs font-bold ${status === "Works" ? "bg-green-100 text-green-800 dark:bg-green-950 dark:text-green-300" : "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300"}`}>
        {status}
      </span>
    </div>
  );
}
