"use client";

import { useEffect, useRef } from "react";

const TAB_KEY = "kova-docs-tab";

function showTab(tab: HTMLElement) {
  for (const other of tab.parentElement!.querySelectorAll<HTMLElement>("[role=tab]")) {
    const chosen = other === tab;
    other.setAttribute("aria-selected", String(chosen));
    other.tabIndex = chosen ? 0 : -1;
    document.getElementById(other.getAttribute("aria-controls")!)!.hidden = !chosen;
  }
}

/** Choosing "Windows" once chooses it everywhere, now and on the next page. */
function chooseEverywhere(root: HTMLElement, label: string) {
  for (const tab of root.querySelectorAll<HTMLElement>("[data-tabs] [role=tab]")) {
    if (tab.textContent === label) showTab(tab);
  }
}

/** The page's words, rendered on the server, with working copy buttons and tabs. */
export function DocContent({ html }: { html: string }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try {
      const label = localStorage.getItem(TAB_KEY);
      if (label) chooseEverywhere(ref.current!, label);
    } catch {
      // Storage is blocked: the first tab stays open.
    }
  }, [html]);

  async function onClick(event: React.MouseEvent) {
    const target = event.target as HTMLElement;
    const copy = target.closest<HTMLButtonElement>("[data-copy]");
    if (copy) {
      try {
        await navigator.clipboard.writeText(copy.closest("figure")!.querySelector("pre")!.textContent!.trimEnd());
        copy.textContent = "Copied";
      } catch {
        copy.textContent = "Select and copy by hand";
      }
      setTimeout(() => { copy.textContent = "Copy"; }, 2000);
      return;
    }
    const tab = target.closest<HTMLElement>("[data-tabs] [role=tab]");
    if (!tab) return;
    // Tabs above this one may change height, so keep this one where it was.
    const before = tab.getBoundingClientRect().top;
    chooseEverywhere(ref.current!, tab.textContent!);
    window.scrollBy({ top: tab.getBoundingClientRect().top - before, behavior: "instant" });
    try {
      localStorage.setItem(TAB_KEY, tab.textContent!);
    } catch {
      // The choice lasts for this page only.
    }
  }

  function onKeyDown(event: React.KeyboardEvent) {
    const tab = (event.target as HTMLElement).closest<HTMLElement>("[data-tabs] [role=tab]");
    const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
    if (!tab || !step) return;
    event.preventDefault();
    const tabs = [...tab.parentElement!.children] as HTMLElement[];
    const next = tabs[(tabs.indexOf(tab) + step + tabs.length) % tabs.length];
    next.click();
    next.focus();
  }

  return (
    <div
      ref={ref}
      className="doc-content"
      onClick={onClick}
      onKeyDown={onKeyDown}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
