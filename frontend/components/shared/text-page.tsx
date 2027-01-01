import Link from "next/link";
import { JsonLd } from "@/components/shared/json-ld";
import { breadcrumbs, COMPANY, PAGES_UPDATED, siteGraph, webPage } from "@/lib/seo";

/** A public page that is mostly words, such as About. */
export function TextPage({ path, title, description, type, children }: {
  path: string;
  title: string;
  description: string;
  type?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-svh bg-paper text-ink">
      <JsonLd
        graph={[
          ...siteGraph(),
          webPage({ path, name: title, description, updated: PAGES_UPDATED, type }),
          breadcrumbs(path, [["Home", "/"], [title, path]]),
        ]}
      />
      <header className="mx-auto flex max-w-4xl items-center justify-between px-5 py-6 sm:px-8">
        <Link href="/" className="font-heading text-2xl font-bold tracking-tight">Kova<span className="text-clay">.</span></Link>
        <nav aria-label="Main" className="flex gap-5 text-sm font-medium text-mut">
          <Link href="/docs" className="hover:text-ink">Documentation</Link>
          <Link href="/" className="hover:text-ink">Check an app</Link>
        </nav>
      </header>
      <main className="mx-auto max-w-4xl px-5 pb-28 pt-12 sm:px-8 sm:pt-20">
        <h1 className="font-heading text-5xl font-bold leading-[0.95] tracking-[-0.04em] sm:text-7xl">{title}</h1>
        <p className="mt-5 text-sm text-mut">Last updated <time dateTime={PAGES_UPDATED}>1 January 2027</time></p>
        <div className="mt-12 max-w-2xl space-y-5 text-lg leading-relaxed text-mut [&_a]:font-medium [&_a]:text-accent-ink [&_a]:underline [&_a]:underline-offset-4 [&_h2]:pt-8 [&_h2]:font-heading [&_h2]:text-3xl [&_h2]:font-bold [&_h2]:tracking-[-0.03em] [&_h2]:text-ink [&_li]:ml-5 [&_li]:list-disc [&_ul]:space-y-2">
          {children}
        </div>
      </main>
      <footer className="mx-auto flex max-w-4xl flex-wrap justify-between gap-4 border-t border-ink/10 px-5 py-8 text-sm text-mut sm:px-8">
        <p>© {new Date().getFullYear()} Kova, by <a href={COMPANY.url} className="hover:text-ink">{COMPANY.name}</a></p>
        <nav aria-label="Footer" className="flex gap-5">
          <Link href="/about" className="hover:text-ink">About</Link>
          <Link href="/privacy" className="hover:text-ink">Privacy</Link>
          <Link href="/terms" className="hover:text-ink">Terms</Link>
        </nav>
      </footer>
    </div>
  );
}
