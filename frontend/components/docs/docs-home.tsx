import Link from "next/link";
import type { DocNavigationGroup, DocPage } from "@/lib/docs";
import { DocFooter, DocStructuredData } from "./doc-article";
import { DocContent } from "./doc-content";
import { SearchButton } from "./docs-search";

/* One block for each kind of reader. The links come from the menu, so they cannot go stale. */
const READERS: Record<string, { tone: string; says: string }> = {
  "Check your app": { tone: "bg-sand text-ink", says: "No code. Paste a link, read the results, fix what broke." },
  "Build with the API": { tone: "bg-night text-cream", says: "Start checks from a script, define flows, gate your pipeline." },
  "Run it yourself": { tone: "bg-clay text-[#2A170D]", says: "Open source. One script on your machine, or your own servers." },
};

export function DocsHome({ doc, navigation }: { doc: DocPage; navigation: DocNavigationGroup[] }) {
  return (
    <article>
      <DocStructuredData doc={doc} />
      <header className="rounded-[2rem] bg-brand p-6 pt-16 text-cream sm:p-10 sm:pt-28 lg:rounded-[2.5rem]">
        <h1 className="font-heading text-5xl font-bold leading-[0.95] tracking-[-0.04em] sm:text-7xl">
          Kova <em className="font-serif font-normal tracking-[-0.02em]">documentation</em>
        </h1>
        <p className="mt-5 max-w-xl text-lg leading-relaxed text-cream/85">{doc.description}</p>
        <div className="mt-8 max-w-xl"><SearchButton large /></div>
      </header>

      <div className="mt-3 grid gap-3 xl:grid-cols-3">
        {navigation.filter(({ group }) => READERS[group]).map(({ group, pages }) => (
          <section key={group} className={`rounded-[2rem] p-6 sm:p-8 ${READERS[group].tone}`}>
            <h2 className="font-heading text-3xl font-bold leading-none tracking-[-0.03em]">{group}</h2>
            <p className="mt-3 leading-relaxed opacity-80">{READERS[group].says}</p>
            <ul className="mt-6 space-y-3 font-semibold">
              {pages.filter((page) => page.slug !== "index").map((page) => (
                <li key={page.slug}>
                  <Link href={page.href} className="underline decoration-current/30 underline-offset-4 transition hover:decoration-current">{page.title}</Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>

      <div className="mx-auto mt-14 max-w-3xl">
        <DocContent html={doc.contentHtml} />
        <DocFooter doc={doc} />
      </div>
    </article>
  );
}
