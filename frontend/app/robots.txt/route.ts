import { url } from "@/lib/seo";

export const dynamic = "force-static";

// A crawler obeys only the group that names it, so each group repeats the rule.
const RULES = "Allow: /\nDisallow: /api/";
const group = (...agents: string[]) => `${agents.map((agent) => `User-agent: ${agent}`).join("\n")}\n${RULES}`;

const ROBOTS = `# Private screens send "X-Robots-Tag: noindex" and are left crawlable on purpose,
# so that crawlers can see it.

# Everyone, including Googlebot and Bingbot
${group("*")}

# AI search: these fetch pages to answer a question and link back to them.
# Blocking one removes Kova from that product's answers.
${group("OAI-SearchBot", "ChatGPT-User", "PerplexityBot", "Perplexity-User", "Claude-SearchBot", "Claude-User")}

# AI training: these collect text to train models, and do not affect search.
# To opt out, replace the two rules below with "Disallow: /".
${group("GPTBot", "ClaudeBot", "Google-Extended", "Applebot-Extended", "CCBot")}

Sitemap: ${url("/sitemap.xml")}
`;

export function GET() {
  return new Response(ROBOTS, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
}
