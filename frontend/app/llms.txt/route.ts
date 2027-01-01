import { PLANS } from "@/components/checks/content";
import { getDocsNavigation } from "@/lib/docs";
import { COMPANY, REPOSITORY, url } from "@/lib/seo";

export const dynamic = "force-static";

/** A plain summary for AI tools: https://llmstxt.org */
export function GET() {
  const docs = getDocsNavigation().map(
    (group) =>
      `## ${group.group}\n\n${group.pages.map((page) => `- [${page.title}](${url(page.href)}): ${page.description ?? ""}`).join("\n")}`,
  );
  const plans = PLANS.map((plan) => `- ${plan.name}, ${plan.price} a month (${plan.note.toLowerCase()}): ${plan.points.join("; ")}`);

  const text = `# Kova

> Kova is a free web app that checks whether a live web app still works. Paste a link, and it uses the app in a real browser the way a customer would: it opens pages and tries sign-up, login, forms and checkout. It reports what works, what is broken, and a prompt to paste into the AI tool that built the app.

It is made by ${COMPANY.name} (${COMPANY.url}), for people who build apps with tools such as Lovable, Bolt, Replit, v0, Cursor and Base44, and for anyone with a public web app. No account is needed for a first check.

## What it checks

- With only a link: the home page, up to eight pages linked from it, and search.
- Once the owner adds a tag to their home page and agrees: checkout, sign-up, login, contact and newsletter forms, up to three forms per check.
- A failure is tried a second time before it is reported as broken.
- It never pays, never enters a card, and never submits a delete form.
- It does not prove that a whole app is correct. It covers what its results page lists.

## Plans

${plans.join("\n")}

## Main pages

- [Kova](${url("/")}): check an app from its link, see how it works, and compare plans.
- [About Kova](${url("/about")}): what Kova is, what it is not, and where its code lives.
- [Privacy policy](${url("/privacy")}): what Kova keeps, who handles it, and how to delete it.
- [Terms of service](${url("/terms")}): which apps may be checked and what Kova does not promise.
- [All documentation in one file](${url("/llms-full.txt")}). Any documentation page is also available as Markdown: add .md to its address.
- [Source code](${REPOSITORY}): MIT licence, can be self-hosted.

${docs.join("\n\n")}
`;
  return new Response(text, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
}
