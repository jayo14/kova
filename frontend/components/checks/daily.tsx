"use client";

import Image from "next/image";
import { Reveal, useScrollProgress } from "./motion";
import { heading } from "./type";

/** The photo opens up to full width as it is scrolled to. */
export function Daily() {
  const photo = useScrollProgress<HTMLDivElement>(0.9, 0.1);

  return (
    <section className="mt-32 px-3 sm:mt-44">
      <div ref={photo} className="[--p:0]">
        <div
          className="relative flex min-h-[46rem] flex-col justify-between overflow-hidden rounded-[2rem] bg-night p-6 text-cream sm:p-10 lg:min-h-[52rem] lg:rounded-[2.5rem] xl:p-14"
          style={{ transform: "scale(calc(0.88 + var(--p) * 0.12))" }}
        >
          <div className="absolute inset-y-0 right-0 w-full lg:w-1/2">
            <Image
              src="/landing/counter.jpg"
              alt="A woman at a cafe counter with her laptop, looking out of the window"
              fill
              sizes="(max-width: 1024px) 100vw, 850px"
              className="object-cover object-[50%_60%] max-lg:opacity-35"
            />
          </div>
          <Reveal className="relative lg:max-w-[46%]">
            <h2 className={heading}>Then it checks again <em className="font-serif font-normal">tomorrow.</em></h2>
            <p className="mt-6 max-w-sm text-lg leading-relaxed text-cream/85">
              Turn on daily checks, and Kova emails you when something that worked stops working.
            </p>
          </Reveal>
          <Reveal className="relative w-full max-w-sm" delay={120}>
            <div className="rounded-3xl bg-surface p-5 text-ink shadow-[0_30px_60px_-30px_rgba(0,0,0,0.6)]">
              <div className="flex items-center gap-3">
                <span aria-hidden="true" className="flex size-10 items-center justify-center rounded-full bg-brand font-heading font-bold text-cream">K</span>
                <p className="text-sm font-semibold">Kova <span className="block text-xs font-normal text-mut">to you</span></p>
              </div>
              <p className="mt-4 font-heading text-xl font-bold tracking-tight">Something broke on Sunny Bakes</p>
              <p className="mt-1 text-sm text-mut">Pressing “Buy now” causes a server error.</p>
              <p className="mt-4 border-t border-ink/10 pt-3 text-xs text-mut">Example email</p>
            </div>
          </Reveal>
        </div>
      </div>
    </section>
  );
}
