"use client";

import Link from "next/link";
import { useState } from "react";
import { MaterialIcon } from "@/components/shared/material-icon";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import type { DocNavigationGroup } from "@/lib/docs";
import { COMPANY, REPOSITORY } from "@/lib/seo";
import { DocsNav } from "./docs-nav";
import { DocsSearchProvider, SearchButton } from "./docs-search";

export function DocsShell({ navigation, children }: { navigation: DocNavigationGroup[]; children: React.ReactNode }) {
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <DocsSearchProvider navigation={navigation}>
      <div className="min-h-svh bg-paper text-ink">
        <a href="#content" className="sr-only z-50 rounded-full bg-ink px-5 py-3 text-paper focus:not-sr-only focus:fixed focus:left-4 focus:top-3">
          Skip to content
        </a>
        <header className="sticky top-0 z-40 bg-paper/95 backdrop-blur">
          <div className="mx-auto flex h-16 max-w-[90rem] items-center gap-3 px-4 sm:px-6">
            <button
              type="button"
              onClick={() => setMenuOpen(true)}
              aria-label="Open the documentation menu"
              className="-ml-2 flex size-10 items-center justify-center rounded-full hover:bg-sand lg:hidden"
            >
              <MaterialIcon name="menu" size={22} />
            </button>
            <div className="flex items-baseline gap-2 lg:w-60">
              <Link href="/" className="font-heading text-2xl font-bold tracking-tight">Kova<span className="text-clay">.</span></Link>
              <Link href="/docs" className="font-serif text-xl italic text-accent-ink">docs</Link>
            </div>
            <div className="ml-auto w-auto sm:mx-auto sm:w-full sm:max-w-md">
              <div className="hidden sm:block"><SearchButton /></div>
              <div className="w-40 sm:hidden"><SearchButton /></div>
            </div>
            <nav aria-label="Main" className="flex items-center gap-1 text-sm font-medium">
              <a href={REPOSITORY} className="hidden rounded-full px-3 py-2 text-mut hover:bg-sand hover:text-ink md:block">GitHub</a>
              <ThemeToggle />
              <Link href="/" className="hidden whitespace-nowrap rounded-full bg-ink px-5 py-2.5 font-semibold text-paper transition hover:bg-brand hover:text-cream md:block">
                Check my app
              </Link>
            </nav>
          </div>
        </header>

        <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
          <SheetContent side="left" className="w-[85%] max-w-sm overflow-y-auto bg-paper p-5">
            <SheetHeader className="p-0 pb-4">
              <SheetTitle className="font-heading text-2xl font-bold">Documentation</SheetTitle>
              <SheetDescription className="sr-only">Every page, by subject</SheetDescription>
            </SheetHeader>
            <DocsNav navigation={navigation} onNavigate={() => setMenuOpen(false)} />
            <div className="mt-8 flex flex-col gap-3 border-t border-ink/10 px-3 pt-5 text-sm font-medium">
              <Link href="/">Check my app</Link>
              <a href={REPOSITORY}>GitHub</a>
            </div>
          </SheetContent>
        </Sheet>

        <div className="mx-auto flex max-w-[90rem] px-4 sm:px-6">
          <aside className="sticky top-16 hidden h-[calc(100svh-4rem)] w-64 shrink-0 overflow-y-auto py-8 pr-6 lg:block">
            <DocsNav navigation={navigation} />
          </aside>
          <main id="content" className="min-w-0 flex-1 pb-24 pt-4 lg:pl-8 lg:pt-8">{children}</main>
        </div>

        <footer className="border-t border-ink/10">
          <div className="mx-auto flex max-w-[90rem] flex-wrap justify-between gap-4 px-4 py-8 text-sm text-mut sm:px-6">
            <p>© {new Date().getFullYear()} Kova, by <a href={COMPANY.url} className="hover:text-ink">{COMPANY.name}</a></p>
            <nav aria-label="Footer" className="flex flex-wrap gap-5">
              <Link href="/about" className="hover:text-ink">About</Link>
              <Link href="/status" className="hover:text-ink">Status</Link>
              <Link href="/privacy" className="hover:text-ink">Privacy</Link>
              <Link href="/terms" className="hover:text-ink">Terms</Link>
            </nav>
          </div>
        </footer>
      </div>
    </DocsSearchProvider>
  );
}
