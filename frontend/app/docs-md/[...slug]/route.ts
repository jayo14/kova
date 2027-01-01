import { getAllDocs, getDocMarkdown } from "@/lib/docs";

/** Served at /docs/<page>.md; see the rewrite in next.config. */
export const dynamic = "force-static";
export const dynamicParams = false;

export const generateStaticParams = () => getAllDocs().map((page) => ({ slug: page.slug.split("/") }));

export async function GET(_: Request, { params }: { params: Promise<{ slug: string[] }> }) {
  const markdown = getDocMarkdown((await params).slug.join("/"));
  if (!markdown) return new Response("Not found", { status: 404 });
  return new Response(markdown, { headers: { "Content-Type": "text/markdown; charset=utf-8" } });
}
