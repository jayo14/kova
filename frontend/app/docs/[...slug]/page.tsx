import { notFound } from "next/navigation";
import { DocArticle, docMetadata } from "@/components/docs/doc-article";
import { getAllDocSlugs, getDocBySlug } from "@/lib/docs";

interface DocPageProps {
  params: Promise<{
    slug: string[];
  }>;
}

export async function generateStaticParams() {
  return getAllDocSlugs().filter(([first]) => first !== "index").map((slug) => ({ slug }));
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
