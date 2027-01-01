import { notFound } from "next/navigation";
import { DocArticle, docMetadata } from "@/components/docs/doc-article";
import { getAllDocs, getDocBySlug } from "@/lib/docs";

interface DocPageProps {
  params: Promise<{
    slug: string[];
  }>;
}

// Any other address is a 404 straight away.
export const dynamicParams = false;

export async function generateStaticParams() {
  return getAllDocs().filter(({ slug }) => slug !== "index").map(({ slug }) => ({ slug: slug.split("/") }));
}

export async function generateMetadata({ params }: DocPageProps) {
  const doc = await getDocBySlug((await params).slug);
  return doc ? docMetadata(doc) : { title: "Page not found | Kova Docs" };
}

export default async function DocPage({ params }: DocPageProps) {
  const doc = await getDocBySlug((await params).slug);
  if (!doc) notFound();
  return <DocArticle doc={doc} />;
}
