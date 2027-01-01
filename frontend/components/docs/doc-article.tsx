import Link from "next/link";
import { CodeCopyManager } from "@/components/docs/code-copy";
import { DocsTabsInit } from "@/components/docs/docs-tabs";
import { DocsToc } from "@/components/docs/docs-toc";
import { JsonLd } from "@/components/shared/json-ld";
import { MaterialIcon } from "@/components/shared/material-icon";
import { docHref, type DocPage } from "@/lib/docs";
import { breadcrumbs, pageMetadata, siteGraph, SITE_URL, webPage } from "@/lib/seo";

export const docMetadata = (doc: DocPage) =>
  pageMetadata({
    title: doc.seoTitle || `${doc.title} | Kova Docs`,
    description: doc.description || `${doc.title}, in the Kova documentation.`,
    path: docHref(doc.slug),
    type: "article",
  });

export function DocArticle({ doc }: { doc: DocPage }) {
  const path = docHref(doc.slug);

  return (
    <div className="flex flex-col lg:flex-row items-start gap-10 xl:gap-16">
      <JsonLd
        graph={[
          ...siteGraph(),
          {
            ...webPage({ path, name: doc.title, description: doc.description ?? doc.title, updated: doc.updated, type: "TechArticle" }),
            headline: doc.title,
            author: { "@id": `${SITE_URL}/#organization` },
          },
          breadcrumbs(path, [["Home", "/"], ["Docs", "/docs"], ...(path === "/docs" ? [] : [[doc.title, path] as [string, string]])]),
        ]}
      />
      {/* Main Reading Column */}
      <article className="w-full min-w-0 max-w-3xl flex-1">
        {/* Breadcrumb Navigation */}
        <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs text-muted-foreground mb-4">
          <Link href="/docs" className="hover:text-foreground transition-colors">
            Docs
          </Link>
          <MaterialIcon name="chevron_right" size={14} className="opacity-50" />
          <span>{doc.group}</span>
          <MaterialIcon name="chevron_right" size={14} className="opacity-50" />
          <span className="text-foreground font-medium truncate">{doc.title}</span>
        </nav>

        {/* Page Header */}
        <header className="mb-8 border-b border-border/40 pb-6">
          <h1 className="font-heading text-3xl sm:text-4xl font-extrabold tracking-tight text-foreground">
            {doc.title}
          </h1>
          {doc.description && (
            <p className="mt-3 text-base text-muted-foreground leading-relaxed">
              {doc.description}
            </p>
          )}
          <p className="mt-3 text-sm text-muted-foreground">
            Last updated <time dateTime={doc.updated}>{new Date(`${doc.updated}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" })}</time>
          </p>
        </header>

        {/* Markdown Rendered Content */}
        <div
          className="doc-content prose prose-zinc dark:prose-invert max-w-none text-foreground/90 leading-relaxed text-sm sm:text-[15px] space-y-4"
          dangerouslySetInnerHTML={{ __html: doc.contentHtml }}
        />

        {/* Code copy manager + tabs interactivity */}
        <CodeCopyManager />
        <DocsTabsInit />

        {/* Previous & Next Footer Navigation Cards */}
        <nav aria-label="More documentation" className="mt-12 pt-6 border-t border-border/40 grid grid-cols-1 sm:grid-cols-2 gap-4">
          {doc.prev ? (
            <Link
              href={docHref(doc.prev.slug)}
              className="group flex flex-col p-4 rounded-xl border border-border/80 bg-secondary/20 hover:bg-secondary/50 hover:border-border transition-all"
            >
              <div className="flex items-center gap-1 text-[11px] font-medium text-muted-foreground group-hover:text-foreground">
                <MaterialIcon name="arrow_back" size={12} />
                <span>Previous</span>
              </div>
              <span className="mt-1 font-semibold text-sm text-foreground group-hover:text-primary transition-colors">
                {doc.prev.title}
              </span>
            </Link>
          ) : (
            <div />
          )}

          {doc.next ? (
            <Link
              href={docHref(doc.next.slug)}
              className="group flex flex-col items-end p-4 rounded-xl border border-border/80 bg-secondary/20 hover:bg-secondary/50 hover:border-border transition-all text-right"
            >
              <div className="flex items-center gap-1 text-[11px] font-medium text-muted-foreground group-hover:text-foreground">
                <span>Next</span>
                <MaterialIcon name="arrow_forward" size={12} />
              </div>
              <span className="mt-1 font-semibold text-sm text-foreground group-hover:text-primary transition-colors">
                {doc.next.title}
              </span>
            </Link>
          ) : null}
        </nav>
      </article>

      {/* Desktop Sticky Table of Contents on the Right */}
      <aside className="hidden lg:block w-48 xl:w-56 shrink-0 sticky top-20 self-start max-h-[calc(100vh-6rem)] overflow-y-auto pt-1 pl-1 border-l border-border/50">
        <DocsToc headings={doc.headings} />
      </aside>
    </div>
  );
}
