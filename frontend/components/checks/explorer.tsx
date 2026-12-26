"use client";

import Image from "next/image";
import { useState } from "react";

const OWNER = "Needs your ownership tag";

const CHECKS = [
  { name: "Payments", does: "Presses your buy button and waits for checkout.", tells: "Whether people can still pay you. Kova never enters a card or pays.", needs: OWNER },
  { name: "Links", does: "Opens the pages linked from your home page.", tells: "Which ones show an error or come up blank.", needs: "Runs straight away" },
  { name: "Sign up", does: "Creates a test account with made-up details.", tells: "Whether a new person can actually get in.", needs: OWNER },
  { name: "Log in", does: "Signs in with a test account you give it.", tells: "Whether your existing users can come back.", needs: OWNER },
  { name: "Contact", does: "Sends a test message through your form.", tells: "Whether messages go anywhere, or vanish.", needs: OWNER },
  { name: "Subscribe", does: "Adds a made-up address to your list.", tells: "Whether people can join your waiting list or newsletter.", needs: OWNER },
  { name: "Search", does: "Types a search and presses go.", tells: "Whether search answers or falls over.", needs: "Runs straight away" },
];

/** Pick a part of an app to see what Kova does with it. */
export function Explorer() {
  const [selected, setSelected] = useState(0);
  const check = CHECKS[selected];

  return (
    <div className="grid gap-4 lg:grid-cols-[1.25fr_1fr]">
      <div className="flex flex-col rounded-[2rem] bg-[#F1E7D8] p-6 sm:p-10">
        <div role="tablist" aria-label="What Kova checks" className="flex flex-wrap gap-2">
          {CHECKS.map((item, index) => (
            <button
              key={item.name}
              type="button"
              role="tab"
              aria-selected={index === selected}
              onClick={() => setSelected(index)}
              className={`rounded-full px-4 py-2 text-sm font-semibold transition duration-300 ${
                index === selected ? "bg-[#2A170D] text-[#FBF7F0]" : "bg-white/70 hover:bg-white"
              }`}
            >
              {item.name}
            </button>
          ))}
        </div>
        <div key={check.name} role="tabpanel" className="rise mt-auto pt-16">
          <p className="font-heading text-3xl font-bold leading-tight tracking-tight sm:text-4xl">{check.does}</p>
          <p className="mt-4 text-lg text-[#6B5646]">You learn: {check.tells.charAt(0).toLowerCase() + check.tells.slice(1)}</p>
          <p className="mt-6 inline-block rounded-full bg-white px-4 py-1.5 text-sm font-medium">{check.needs}</p>
        </div>
      </div>
      <div className="relative min-h-80 overflow-hidden rounded-[2rem] lg:min-h-[34rem]">
        <Image
          src="/landing/counter.jpg"
          alt="A cafe owner working on a laptop at the counter"
          fill
          sizes="(max-width: 1024px) 100vw, 500px"
          className="object-cover transition duration-700 hover:scale-105"
        />
      </div>
    </div>
  );
}
