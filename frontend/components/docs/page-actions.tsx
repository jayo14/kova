"use client";

import { useState } from "react";
import { MaterialIcon } from "@/components/shared/material-icon";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";

/** Take this page to an AI tool, as Markdown. */
export function PageActions({ markdown, address }: { markdown: string; address: string }) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");

  async function copy() {
    try {
      const response = await fetch(markdown);
      if (!response.ok) throw new Error();
      await navigator.clipboard.writeText(await response.text());
      setState("copied");
    } catch {
      setState("failed");
    }
    setTimeout(() => setState("idle"), 2500);
  }

  const question = encodeURIComponent(`Read ${address} and help me with it.`);
  const choices = [
    ["View as Markdown", markdown],
    ["Ask Claude about this page", `https://claude.ai/new?q=${question}`],
    ["Ask ChatGPT about this page", `https://chatgpt.com/?q=${question}`],
  ];

  return (
    <div className="inline-flex items-center rounded-full border border-ink/15 bg-surface text-sm font-semibold">
      <button type="button" onClick={copy} className="rounded-l-full py-2 pl-4 pr-3 hover:text-accent-ink">
        <span aria-live="polite">{{ idle: "Copy page", copied: "Copied as Markdown", failed: "Could not copy" }[state]}</span>
      </button>
      <DropdownMenu>
        <DropdownMenuTrigger aria-label="More ways to use this page" className="flex items-center border-l border-ink/15 py-2 pl-1.5 pr-2.5 hover:text-accent-ink">
          <MaterialIcon name="expand_more" size={18} />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-60">
          {choices.map(([label, href]) => (
            <DropdownMenuItem key={label} render={<a href={href} target="_blank" rel="noreferrer" />}>{label}</DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
