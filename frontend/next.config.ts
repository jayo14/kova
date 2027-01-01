import type { NextConfig } from "next";

// Screens for one person. They stay crawlable so that this header can be seen:
// blocking them in robots.txt would leave their addresses in search results.
const PRIVATE = [
  "apps", "auth", "billing", "check", "credentials", "dashboard", "executions",
  "explore", "flows", "onboarding", "organization", "projects", "settings", "status",
];

// Pages that described features Kova no longer has, and where their readers should go.
const MOVED_DOCS = {
  index: "/docs",
  pricing: "/#pricing",
  changelog: "/docs",
  concepts: "/docs/how-it-works",
  "api-reference": "/docs/integrations/api",
  "integrations/github-actions": "/docs/integrations/ci-cd",
  "integrations/gitlab-ci": "/docs/integrations/ci-cd",
};

const NOINDEX = [{ key: "X-Robots-Tag", value: "noindex" }];

const nextConfig: NextConfig = {
  images: { formats: ["image/avif", "image/webp"] },
  async headers() {
    return [
      { source: `/:section(${PRIVATE.join("|")})/:path*`, headers: NOINDEX },
      // The same words as the pages themselves, so search engines should list only those.
      { source: "/docs/:page(.*)\\.md", headers: NOINDEX },
      { source: "/docs.md", headers: NOINDEX },
      { source: "/docs-:rest(md|search)/:path*", headers: NOINDEX },
    ];
  },
  async redirects() {
    return Object.entries(MOVED_DOCS).map(([page, destination]) => ({
      source: `/docs/${page}`, destination, permanent: true,
    }));
  },
  async rewrites() {
    const backendUrl =
      process.env.INTERNAL_API_URL || process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";
    return [
      { source: "/docs.md", destination: "/docs-md/index" },
      { source: "/docs/:page(.*)\\.md", destination: "/docs-md/:page" },
      {
        source: "/api/v1/:path*",
        destination: `${backendUrl}/api/v1/:path*`,
      },
    ];
  },
};

export default nextConfig;
