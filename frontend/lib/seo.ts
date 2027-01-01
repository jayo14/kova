import type { Metadata } from "next";

/** The one public address. Set NEXT_PUBLIC_SITE_URL when Kova gets its own domain. */
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || "https://kova-x.vercel.app").replace(/\/$/, "");
export const SITE_NAME = "Kova";
/** Who makes and runs Kova. */
export const COMPANY = {
  name: "Mika Labs",
  url: "https://mika-labs.pxxl.pro",
  contact: "https://mika-labs.pxxl.pro/#contact",
};
export const REPOSITORY = "https://github.com/jayo14/kova";

/** When the words on the marketing pages last changed. Update it with them. */
export const PAGES_UPDATED = "2027-01-01";

export const url = (path: string) => `${SITE_URL}${path === "/" ? "" : path}`;

/** Everything a public page needs in its head: title, description, canonical and share card. */
export function pageMetadata({ title, description, path, type = "website" }: {
  title: string;
  description: string;
  path: string;
  type?: "website" | "article";
}): Metadata {
  const image = { url: "/og.png", width: 1200, height: 630, alt: "Kova: know your app still works" };
  return {
    title: { absolute: title },
    description,
    alternates: { canonical: url(path) },
    openGraph: { title, description, url: url(path), siteName: SITE_NAME, locale: "en_US", type, images: [image] },
    twitter: { card: "summary_large_image", title, description, images: [image.url] },
  };
}

// The same @id that the company uses for itself on its own site.
export const ORGANIZATION = { "@id": `${COMPANY.url}/#organization` };
const WEBSITE = { "@id": `${SITE_URL}/#website` };

/** The facts every page repeats, linked to the page's own by @id. */
export function siteGraph() {
  return [
    {
      "@type": "Organization",
      ...ORGANIZATION,
      name: COMPANY.name,
      url: COMPANY.url,
      logo: { "@type": "ImageObject", url: `${COMPANY.url}/logo.png`, width: 512, height: 512 },
    },
    { "@type": "WebSite", ...WEBSITE, name: SITE_NAME, url: SITE_URL, inLanguage: "en", publisher: ORGANIZATION },
  ];
}

export function webPage({ path, name, description, updated, type = "WebPage" }: {
  path: string;
  name: string;
  description: string;
  updated: string;
  type?: string;
}) {
  return {
    "@type": type,
    "@id": `${url(path)}#webpage`,
    url: url(path),
    name,
    description,
    inLanguage: "en",
    dateModified: updated,
    isPartOf: WEBSITE,
    publisher: ORGANIZATION,
  };
}

export function breadcrumbs(path: string, trail: [name: string, path: string][]) {
  return {
    "@type": "BreadcrumbList",
    "@id": `${url(path)}#breadcrumb`,
    itemListElement: trail.map(([name, at], index) => ({
      "@type": "ListItem",
      position: index + 1,
      name,
      item: url(at),
    })),
  };
}
