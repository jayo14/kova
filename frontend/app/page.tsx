import { PLANS, QUESTIONS } from "@/components/checks/content";
import { Landing } from "@/components/checks/landing";
import { JsonLd } from "@/components/shared/json-ld";
import { ORGANIZATION, PAGES_UPDATED, pageMetadata, REPOSITORY, siteGraph, SITE_URL, url, webPage } from "@/lib/seo";

const title = "Kova: Check That Your AI-Built App Still Works, Free";
const description =
  "Paste your app's link. Kova tries sign-up, login, forms and checkout in a real browser, then tells you what broke and how to fix it.";

export const metadata = pageMetadata({ title, description, path: "/" });

export default function Home() {
  const free = PLANS[0];
  return (
    <>
      <JsonLd
        graph={[
          ...siteGraph(),
          { ...webPage({ path: "/", name: title, description, updated: PAGES_UPDATED }), about: { "@id": `${SITE_URL}/#app` } },
          {
            "@type": "SoftwareApplication",
            "@id": `${SITE_URL}/#app`,
            name: "Kova",
            url: SITE_URL,
            description,
            applicationCategory: "DeveloperApplication",
            operatingSystem: "Web browser",
            publisher: ORGANIZATION,
            image: url("/logo.png"),
            sameAs: [REPOSITORY],
            // Only the plan people can have today. Add the others when they open.
            offers: { "@type": "Offer", name: free.name, price: free.price.slice(1), priceCurrency: "USD", url: url("/#pricing") },
          },
          {
            "@type": "FAQPage",
            "@id": `${SITE_URL}/#faq`,
            isPartOf: { "@id": `${SITE_URL}#webpage` },
            mainEntity: QUESTIONS.map(([name, text]) => ({
              "@type": "Question",
              name,
              acceptedAnswer: { "@type": "Answer", text },
            })),
          },
        ]}
      />
      <Landing />
    </>
  );
}
