"use client";

import { useRouter } from "next/navigation";
import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { MaterialIcon } from "@/components/shared/material-icon";
import { Command, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { DocNavigationGroup, DocSection } from "@/lib/docs";

const OpenSearch = createContext<() => void>(() => {});
const SHOWN = 12;

/** Sections holding every word that was typed, the closest matches first. */
function search(sections: DocSection[], words: string[]): DocSection[] {
  const phrase = words.join(" ");
  return sections
    .map((section) => {
      const title = `${section.page} ${section.heading}`.toLowerCase();
      const text = section.text.toLowerCase();
      if (!words.every((word) => title.includes(word) || text.includes(word))) return { section, score: 0 };
      const inTitle = words.filter((word) => title.includes(word)).length;
      return { section, score: 1 + inTitle * 4 + (title.includes(phrase) ? 6 : 0) + (text.includes(phrase) ? 2 : 0) };
    })
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, SHOWN)
    .map(({ section }) => section);
}

/** The words around the first match, with the matches marked. */
function Snippet({ text, words }: { text: string; words: string[] }) {
  const lowered = text.toLowerCase();
  const first = Math.min(...words.map((word) => lowered.indexOf(word)).filter((index) => index >= 0), text.length);
  // Start and end between words.
  const start = first < 40 ? 0 : text.indexOf(" ", first - 40) + 1;
  const end = text.length <= start + 140 ? text.length : text.lastIndexOf(" ", start + 140);
  const shown = `${start > 0 ? "… " : ""}${text.slice(start, end)}${end < text.length ? " …" : ""}`;
  const pattern = new RegExp(`(${words.map((word) => word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})`, "gi");
  return (
    <span className="line-clamp-2 text-sm text-mut">
      {shown.split(pattern).map((part, index) =>
        index % 2 ? <mark key={index} className="bg-clay/35 text-ink">{part}</mark> : part)}
    </span>
  );
}

export function DocsSearchProvider({ navigation, children }: { navigation: DocNavigationGroup[]; children: React.ReactNode }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [sections, setSections] = useState<DocSection[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const typing = (event.target as HTMLElement).closest?.("input, textarea, select, [contenteditable]");
      if ((event.key.toLowerCase() === "k" && (event.metaKey || event.ctrlKey)) || (event.key === "/" && !typing)) {
        event.preventDefault();
        setOpen(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // The index is only worth downloading for someone who searches.
  useEffect(() => {
    if (!open || sections) return;
    fetch("/docs-search")
      .then((response) => (response.ok ? response.json() : Promise.reject()))
      .then((found) => { setSections(found); setFailed(false); })
      .catch(() => setFailed(true));
  }, [open, sections]);

  const words = useMemo(() => query.toLowerCase().split(/\s+/).filter(Boolean), [query]);
  const results = useMemo(() => (words.length && sections ? search(sections, words) : []), [sections, words]);

  function change(next: boolean) {
    setOpen(next);
    if (!next) setQuery("");
  }

  function go(href: string) {
    change(false);
    router.push(href);
  }

  const item = "flex cursor-pointer items-start gap-3 rounded-xl px-3 py-3 data-[selected=true]:bg-sand";

  return (
    <OpenSearch.Provider value={() => setOpen(true)}>
      {children}
      <Dialog open={open} onOpenChange={change}>
        <DialogContent showCloseButton={false} className="top-[12vh] max-w-[calc(100%-1.5rem)] translate-y-0 overflow-hidden rounded-[1.75rem] p-0 sm:max-w-2xl">
          <DialogHeader className="sr-only">
            <DialogTitle>Search the documentation</DialogTitle>
            <DialogDescription>Type to search, use the arrow keys to move, and press Enter to open.</DialogDescription>
          </DialogHeader>
          {/* Results are already ranked, so the list must not filter them again. */}
          <Command shouldFilter={false} loop className="p-2">
            <CommandInput value={query} onValueChange={setQuery} placeholder="Search the documentation" />
            <CommandList className="max-h-[60vh] p-1">
              {!words.length && navigation.flatMap(({ group, pages }) => pages.map((page) => (
                <CommandItem key={page.slug} value={page.href} onSelect={() => go(page.href)} className={item}>
                  <span className="flex-1 font-medium">{page.title}</span>
                  <span className="text-sm text-mut">{group}</span>
                </CommandItem>
              )))}
              {results.map((section) => (
                <CommandItem key={section.href} value={section.href} onSelect={() => go(section.href)} className={item}>
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold">{section.heading || section.page}</span>
                    {section.heading && <span className="block text-sm text-accent-ink">{section.page}</span>}
                    <Snippet text={section.text} words={words} />
                  </span>
                </CommandItem>
              ))}
              {words.length > 0 && !results.length && (
                <p role="status" className="px-3 py-10 text-center text-mut">
                  {failed ? "Search could not load. Check your connection and try again."
                    : sections ? `Nothing found for “${query.trim()}”. Try fewer or simpler words.` : "Loading…"}
                </p>
              )}
            </CommandList>
          </Command>
        </DialogContent>
      </Dialog>
    </OpenSearch.Provider>
  );
}

export function SearchButton({ large = false }: { large?: boolean }) {
  const open = useContext(OpenSearch);
  return (
    <button
      type="button"
      onClick={open}
      className={`flex w-full items-center gap-3 rounded-full bg-surface text-left text-mut transition hover:text-ink ${
        large ? "px-6 py-4 text-lg text-[#6B5646] shadow-[0_20px_50px_-30px_rgba(42,23,13,0.6)] dark:text-mut" : "border border-ink/10 px-4 py-2 text-sm"
      }`}
    >
      <MaterialIcon name="search" size={large ? 22 : 18} />
      <span className="flex-1 truncate">Search the documentation</span>
      <kbd className="hidden rounded-md bg-sand px-2 py-0.5 font-mono text-xs text-mut sm:block">/</kbd>
    </button>
  );
}
