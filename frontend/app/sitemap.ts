import type { MetadataRoute } from "next";
import { getAllDocsFlatList } from "@/lib/docs";
import { PAGES_UPDATED, url } from "@/lib/seo";

/** Only pages meant to be found. Dates are when the words changed, not when the site was built. */
export default function sitemap(): MetadataRoute.Sitemap {
  return [
    ...["/", "/about", "/privacy", "/terms"].map((path) => ({ url: url(path), lastModified: PAGES_UPDATED })),
    ...getAllDocsFlatList().map((page) => ({ url: url(page.href), lastModified: page.updated })),
  ];
}
