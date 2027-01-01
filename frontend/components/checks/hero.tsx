"use client";

import Image from "next/image";
import Link from "next/link";
import { LinkForm } from "./link-form";
import { useScrollProgress } from "./motion";

/** The promise stays put on the left while a taller photo scrolls past it. */
export function Hero() {
  const photo = useScrollProgress<HTMLDivElement>(0.02, -0.5);

  return (
    <section className="grid gap-3 p-3 lg:grid-cols-[1.15fr_1fr]">
      <div className="flex flex-col justify-end rounded-[2rem] bg-brand p-6 pt-32 text-cream sm:p-10 sm:pt-36 lg:sticky lg:top-3 lg:h-[calc(100svh-1.5rem)] lg:min-h-[36rem] lg:self-start lg:rounded-[2.5rem] xl:p-14">
        <h1 className="font-heading text-[11vw] lg:text-[clamp(3.1rem,6.1vw,7rem)] font-bold leading-[0.9] tracking-[-0.045em]">
          Know your app <em className="block font-serif font-normal tracking-[-0.03em]">still works.</em>
        </h1>
        <p className="mt-6 max-w-md text-lg leading-relaxed text-cream/85">
          Kova uses your app the way a customer would, and tells you what broke before they have to.
        </p>
        <div className="mt-8 max-w-xl"><LinkForm /></div>
        <p className="mt-4 text-sm text-cream/80">
          Free during early access. No account, nothing to install. By starting, you accept the{" "}
          <Link href="/terms" className="underline underline-offset-4 hover:text-cream">terms</Link>.
        </p>
      </div>

      <div ref={photo} className="relative h-[34rem] overflow-hidden rounded-[2rem] bg-night [--p:0] lg:h-[116svh] lg:min-h-[43rem] lg:rounded-[2.5rem]">
        <Image
          src="/landing/hero.jpg"
          alt="A shop owner in a striped apron checking her tablet behind the counter"
          fill
          sizes="(max-width: 1024px) 100vw, 1100px"
          preload
          fetchPriority="high"
          className="object-cover object-[30%_50%]"
          style={{ transform: "scale(calc(1 + var(--p) * 0.08))" }}
        />
        <div role="group" aria-label="Example results" className="absolute inset-x-4 bottom-4 lg:bottom-auto lg:left-auto lg:right-6 lg:top-[max(26rem,calc(100svh-12rem))] lg:w-[21rem]">
          <div className="floating rounded-3xl bg-surface p-5 shadow-[0_20px_50px_-20px_rgba(42,23,13,0.55)]">
            <div className="flex items-center justify-between gap-3">
              <span className="font-semibold">People can pay you</span>
              <span className="rounded-full bg-red-100 px-3 py-1 text-xs font-bold text-red-800 dark:bg-red-950 dark:text-red-300">Broken</span>
            </div>
            <p className="mt-2 text-sm text-mut">Pressing “Buy now” causes a server error.</p>
            <p className="mt-4 border-t border-ink/10 pt-3 text-xs text-mut">Example result</p>
          </div>
        </div>
      </div>
    </section>
  );
}
