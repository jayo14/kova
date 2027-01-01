import { getAllDocs, getDocMarkdown } from "@/lib/docs";

/** The whole documentation in one file, for AI tools. */
export const dynamic = "force-static";

export const GET = () =>
  new Response(getAllDocs().map((page) => getDocMarkdown(page.slug)).join("\n---\n\n"), {
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
