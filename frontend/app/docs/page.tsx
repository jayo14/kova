import { notFound } from "next/navigation";
import { docMetadata } from "@/components/docs/doc-article";
import { DocsHome } from "@/components/docs/docs-home";
import { getDocBySlug, getDocsNavigation } from "@/lib/docs";

const load = () => getDocBySlug(["index"]);

export async function generateMetadata() {
  const doc = await load();
  return doc ? docMetadata(doc) : {};
}

export default async function DocsIndexPage() {
  const doc = await load();
  if (!doc) notFound();
  return <DocsHome doc={doc} navigation={getDocsNavigation()} />;
}
