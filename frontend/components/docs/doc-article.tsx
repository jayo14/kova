import Link from "next/link";
import { JsonLd } from "@/components/shared/json-ld";
import { docHref, type DocPage, markdownHref } from "@/lib/docs";
import { breadcrumbs, ORGANIZATION, pageMetadata, REPOSITORY, siteGraph, url, webPage } from "@/lib/seo";
import { DocContent } from "./doc-content";
import { DocsToc, DocsTocFold } from "./docs-toc";
import { PageActions } from "./page-actions";

export const docMetadata = (doc: DocPage) =>
  pageMetadata({
    title: doc.seoTitle || `${doc.title} | Kova Docs`,
    description: doc.description || `${doc.title}, in the Kova documentation.`,
    path: docHref(doc.slug),
    type: "article",
  });

const longDate = (day: string) =>
  new Date(`${day}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

export function DocStructuredData({ doc }: { doc: DocPage }) {
  const path = docHref(doc.slug);
  const trail: [string, string][] = [["Home", "/"], ["Docs", "/docs"]];
  if (path !== "/docs") trail.push([doc.title, path]);
  return (
    <JsonLd
      graph={[
        ...siteGraph(),
        {
          ...webPage({ path, name: doc.title, description: doc.description ?? doc.title, updated: doc.updated, type: "TechArticle" }),
          headline: doc.title,
          author: ORGANIZATION,
        },
        breadcrumbs(path, trail),
      ]}
    />
  );
}

export function DocArticle({ doc }: { doc: DocPage }) {
  const path = docHref(doc.slug);

  return (
    <div className="flex gap-12">
      <DocStructuredData doc={doc} />
      <article className="mx-auto w-full min-w-0 max-w-3xl">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <nav aria-label="Breadcrumb" className="text-sm text-mut">
            <Link href="/docs" className="hover:text-ink">Docs</Link>
            <span aria-hidden="true" className="px-2 opacity-50">/</span>
            {doc.group}
          </nav>
          <PageActions markdown={markdownHref(doc.slug)} address={url(path)} />
        </div>
        <header className="mb-8 mt-8">
          <h1 className="text-balance font-heading text-4xl font-bold leading-[1] tracking-[-0.035em] sm:text-5xl">{doc.title}</h1>
          {doc.description && <p className="mt-4 text-lg leading-relaxed text-mut">{doc.description}</p>}
        </header>

        {doc.headings.length > 1 && <DocsTocFold headings={doc.headings} />}
        <DocContent html={doc.contentHtml} />

        <DocFooter doc={doc} />
      </article>

      {doc.headings.length > 1 && (
        <aside className="sticky top-16 hidden h-[calc(100svh-4rem)] w-56 shrink-0 overflow-y-auto py-8 xl:block">
          <DocsToc headings={doc.headings} />
        </aside>
      )}
    </div>
  );
}

export function DocFooter({ doc }: { doc: DocPage }) {
  const report = `${REPOSITORY}/issues/new?title=${encodeURIComponent(`Docs: ${doc.title}`)}&body=${encodeURIComponent(`Page: ${url(docHref(doc.slug))}\n\nWhat is wrong or missing?\n`)}`;
  return (
    <footer className="mt-16">
      <div className="flex flex-wrap justify-between gap-3 border-t border-ink/10 pt-5 text-sm text-mut">
        <p>Last updated <time dateTime={doc.updated}>{longDate(doc.updated)}</time></p>
        <p className="flex gap-5">
          <a href={report} className="hover:text-ink">Report a problem</a>
          <a href={doc.editUrl} className="hover:text-ink">Edit this page</a>
        </p>
      </div>
      <nav aria-label="Previous and next page" className="mt-8 grid gap-3 sm:grid-cols-2">
        {doc.prev ? <Turn link={doc.prev} label="Previous" /> : <span className="hidden sm:block" />}
        {doc.next && <Turn link={doc.next} label="Next" end />}
      </nav>
    </footer>
  );
}

function Turn({ link, label, end = false }: { link: { title: string; href: string }; label: string; end?: boolean }) {
  return (
    <Link href={link.href} className={`rounded-3xl bg-sand p-5 transition hover:bg-brand hover:text-cream ${end ? "sm:text-right" : ""}`}>
      <span className="block text-sm opacity-75">{label}</span>
      <span className="mt-1 block font-heading text-xl font-bold tracking-tight">{link.title}</span>
    </Link>
  );
}
