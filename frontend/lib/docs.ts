import fs from "fs";
import path from "path";
import { Marked } from "marked";
import { createHighlighter, type Highlighter } from "shiki";
import { REPOSITORY, url } from "@/lib/seo";

export interface DocHeading {
  id: string;
  text: string;
  level: number;
}

export interface DocLink {
  title: string;
  href: string;
}

export interface DocPage {
  slug: string;
  title: string;
  /** For search results, where the short title says too little. */
  seoTitle?: string;
  description?: string;
  group: string;
  updated: string;
  contentHtml: string;
  headings: DocHeading[];
  editUrl: string;
  prev?: DocLink;
  next?: DocLink;
}

export interface DocNavigationItem extends DocLink {
  slug: string;
  description?: string;
  updated: string;
}

export interface DocNavigationGroup {
  group: string;
  pages: DocNavigationItem[];
}

/** One searchable piece of a page: what is under a heading. */
export interface DocSection {
  page: string;
  group: string;
  heading: string;
  href: string;
  text: string;
}

const DOCS_DIRECTORY = path.join(process.cwd(), "content/docs");
/** For pages written before dates were kept. */
const FIRST_PUBLISHED = "2026-10-30";
const LANGUAGES = ["bash", "powershell", "json", "http", "yaml", "dockerfile", "python", "javascript", "html", "toml"];
const LABELS: Record<string, string> = {
  bash: "Terminal", powershell: "PowerShell", json: "JSON", http: "HTTP", yaml: "YAML",
  dockerfile: "Dockerfile", python: "Python", javascript: "JavaScript", html: "HTML", toml: "TOML",
};

export const docHref = (slug: string) => (slug === "index" ? "/docs" : `/docs/${slug}`);
/** The same page as plain Markdown, for people and tools that want to copy it. */
export const markdownHref = (slug: string) => `${docHref(slug)}.md`;

interface Frontmatter {
  title?: string;
  seoTitle?: string;
  description?: string;
  /** The day the words last changed, as YYYY-MM-DD. */
  updated?: string;
}

function readDoc(slug: string): { data: Frontmatter; body: string } | null {
  const file = path.join(DOCS_DIRECTORY, `${slug}.mdx`);
  if (!file.startsWith(DOCS_DIRECTORY + path.sep) || !fs.existsSync(file)) return null;
  const raw = fs.readFileSync(file, "utf-8").replace(/\r\n/g, "\n");
  const match = raw.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
  const data: Record<string, string> = {};
  for (const line of match?.[1].split("\n") ?? []) {
    const colon = line.indexOf(":");
    if (colon > 0) data[line.slice(0, colon).trim()] = line.slice(colon + 1).trim().replace(/^(["'])(.*)\1$/, "$2");
  }
  // The page shows the title itself, and a page has one main heading.
  return { data, body: (match?.[2] ?? raw).replace(/^\s*# [^\n]*\n/, "").trim() };
}

export function getDocsNavigation(): DocNavigationGroup[] {
  const config = JSON.parse(fs.readFileSync(path.join(DOCS_DIRECTORY, "navigation.json"), "utf-8"));
  return config.map(({ group, pages }: { group: string; pages: string[] }) => ({
    group,
    pages: pages.map((slug) => {
      const doc = readDoc(slug);
      // A misspelt entry stops the build instead of shipping a dead link.
      if (!doc) throw new Error(`navigation.json lists a page that does not exist: ${slug}`);
      return {
        slug,
        title: doc.data.title ?? slug,
        href: docHref(slug),
        description: doc.data.description,
        updated: doc.data.updated ?? FIRST_PUBLISHED,
      };
    }),
  }));
}

export const getAllDocs = (): DocNavigationItem[] => getDocsNavigation().flatMap((group) => group.pages);

/** Links in the files are relative to the file, which only works at some addresses. */
function absoluteTarget(target: string, slug: string): string {
  if (/^([/#]|[a-z][a-z+.-]*:)/i.test(target)) return target;
  const { pathname, hash } = new URL(target, `https://docs.invalid/docs/${slug}`);
  return docHref(pathname.replace(/^\/docs\//, "")) + hash;
}

const escapeHtml = (text: string) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const stripTags = (html: string) =>
  html.replace(/<[^>]+>/g, " ").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
const slugify = (text: string) => text.toLowerCase().replace(/[^\w\s-]/g, "").trim().replace(/\s+/g, "-");

let highlighter: Promise<Highlighter> | undefined;
const getHighlighter = () => (highlighter ??= createHighlighter({ themes: ["vesper"], langs: LANGUAGES }));

/** Code is coloured here, at build time, so the browser downloads no highlighter. */
function renderCode(code: string, info: string, shiki: Highlighter): string {
  const language = info.split(/\s/)[0];
  const label = info.match(/title="([^"]+)"/)?.[1] ?? LABELS[language] ?? "Text";
  const html = LANGUAGES.includes(language)
    ? shiki.codeToHtml(code, { lang: language, theme: "vesper", colorReplacements: { "#8b8b8b94": "#a89a8c" } })
    : `<pre tabindex="0"><code>${escapeHtml(code)}</code></pre>`;
  return `<figure class="doc-code"><figcaption><span>${escapeHtml(label)}</span><button type="button" data-copy>Copy</button></figcaption>${html}</figure>\n`;
}

function renderMarkdown(body: string, slug: string, shiki: Highlighter) {
  const headings: DocHeading[] = [];
  const used = new Map<string, number>();
  let tabGroups = 0;

  const marked = new Marked({
    renderer: {
      heading({ tokens, depth }) {
        const html = this.parser.parseInline(tokens);
        const text = stripTags(html);
        const base = slugify(text);
        const seen = used.get(base) ?? 0;
        used.set(base, seen + 1);
        const id = seen ? `${base}-${seen + 1}` : base;
        if (depth === 2 || depth === 3) headings.push({ id, text, level: depth });
        return `<h${depth} id="${id}">${html}<a href="#${id}" class="doc-anchor" aria-label="Link to this section">#</a></h${depth}>\n`;
      },
      code: ({ text, lang }) => renderCode(text, lang ?? "", shiki),
      link({ href, title, tokens }) {
        const note = title ? ` title="${escapeHtml(title)}"` : "";
        return `<a href="${absoluteTarget(href, slug)}"${note}>${this.parser.parseInline(tokens)}</a>`;
      },
      codespan: ({ text }) =>
        /^(GET|POST|PUT|PATCH|DELETE)$/.test(text)
          ? `<code class="doc-method" data-method="${text}">${text}</code>`
          : `<code>${escapeHtml(text)}</code>`,
    },
  });
  const parse = (markdown: string) => marked.parse(markdown, { async: false }) as string;

  // Finished blocks wait here while the rest is parsed, or a blank line in their
  // code would be taken for the end of the block.
  const blocks: string[] = [];
  const hold = (html: string) => `<!--block-${blocks.push(html) - 1}-->\n\n`;

  const prepared = body
    .replace(/:::tabs\n([\s\S]*?)\n:::\/tabs/g, (_, inner: string) => {
      const group = `tabs-${++tabGroups}`;
      const tabs = [...inner.matchAll(/:::tab\[([^\]]+)\]\n([\s\S]*?)\n:::\/tab/g)];
      const buttons = tabs.map(([, label], i) =>
        `<button type="button" role="tab" id="${group}-tab-${i}" aria-controls="${group}-${i}" aria-selected="${i === 0}" tabindex="${i === 0 ? 0 : -1}">${label}</button>`);
      const panels = tabs.map(([, , content], i) =>
        `<div role="tabpanel" id="${group}-${i}" aria-labelledby="${group}-tab-${i}"${i ? " hidden" : ""}>${parse(content.trim()).trim()}</div>`);
      return hold(`<div class="doc-tabs" data-tabs><div role="tablist">${buttons.join("")}</div>${panels.join("")}</div>`);
    })
    .replace(/^> \[!(NOTE|TIP|WARNING)\]\n((?:>.*(?:\n|$))+)/gm, (_, type: string, inner: string) => {
      const label = type[0] + type.slice(1).toLowerCase();
      return hold(`<div class="doc-note" data-type="${type.toLowerCase()}" role="note"><strong>${label}</strong>${parse(inner.replace(/^> ?/gm, "")).trim()}</div>`);
    });

  const html = parse(prepared)
    .replace(/<!--block-(\d+)-->/g, (_, index: string) => blocks[Number(index)])
    .replace(/<table>/g, '<div class="doc-table" role="region" aria-label="Table" tabindex="0"><table>')
    .replace(/<\/table>/g, "</table></div>");
  return { html, headings };
}

export async function getDocBySlug(slugArray: string[]): Promise<DocPage | null> {
  const slug = slugArray.join("/");
  const groups = getDocsNavigation();
  const pages = groups.flatMap((group) => group.pages);
  const index = pages.findIndex((page) => page.slug === slug);
  const doc = index < 0 ? null : readDoc(slug);
  if (!doc) return null;

  const { html, headings } = renderMarkdown(doc.body, slug, await getHighlighter());
  return {
    slug,
    title: pages[index].title,
    seoTitle: doc.data.seoTitle,
    description: doc.data.description,
    group: groups.find((group) => group.pages.some((page) => page.slug === slug))!.group,
    updated: pages[index].updated,
    contentHtml: html,
    headings,
    editUrl: `${REPOSITORY}/edit/main/frontend/content/docs/${slug}.mdx`,
    prev: pages[index - 1],
    next: pages[index + 1],
  };
}

/** A page as Markdown that still makes sense away from this site. */
export function getDocMarkdown(slug: string): string | null {
  const page = getAllDocs().find((item) => item.slug === slug);
  const doc = page && readDoc(slug);
  if (!doc) return null;
  const body = doc.body
    .replace(/\]\(([^)\s]+)\)/g, (_, target: string) => {
      const absolute = absoluteTarget(target, slug);
      return `](${absolute.startsWith("/") ? url(absolute) : absolute})`;
    })
    .replace(/^:::\/?tabs?\n?$/gm, "")
    .replace(/^:::tab\[([^\]]+)\]$/gm, "**$1**\n")
    .replace(/\n{3,}/g, "\n\n");
  return `# ${page.title}\n\n${page.description ? `> ${page.description}\n\n` : ""}Source: ${url(page.href)}\n\n${body.trim()}\n`;
}

export async function getSearchIndex(): Promise<DocSection[]> {
  const shiki = await getHighlighter();
  return getDocsNavigation().flatMap(({ group, pages }) =>
    pages.flatMap((page) => {
      const { html } = renderMarkdown(readDoc(page.slug)!.body, page.slug, shiki);
      const clean = (part: string) =>
        stripTags(part.replace(/<figcaption>[\s\S]*?<\/figcaption>/g, "").replace(/<a [^>]*class="doc-anchor"[\s\S]*?<\/a>/g, ""));
      const [intro, ...rest] = html.split(/(?=<h[23] id=)/);
      return [
        { page: page.title, group, heading: "", href: page.href, text: `${page.description ?? ""} ${clean(intro)}`.trim() },
        ...rest.map((part) => {
          const [, id, heading] = part.match(/^<h[23] id="([^"]+)">([\s\S]*?)<\/h[23]>/)!;
          return {
            page: page.title, group, heading: clean(heading), href: `${page.href}#${id}`,
            text: clean(part.replace(/^<h[23][\s\S]*?<\/h[23]>/, "")),
          };
        }),
      ];
    }),
  );
}
