import { notFound } from "next/navigation";
import { DocArticle, docMetadata } from "@/components/docs/doc-article";
import { getDocBySlug } from "@/lib/docs";

const load = () => getDocBySlug(["index"]);

export async function generateMetadata() {
  const doc = await load();
  return doc ? docMetadata(doc) : {};
}

export default async function DocsIndexPage() {
  const doc = await load();
  if (!doc) notFound();
  return <DocArticle doc={doc} />;
}
