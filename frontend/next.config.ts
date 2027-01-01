import type { NextConfig } from "next";

// Screens for one person. They stay crawlable so that this header can be seen:
// blocking them in robots.txt would leave their addresses in search results.
const PRIVATE = [
  "apps", "auth", "billing", "check", "credentials", "dashboard", "executions",
  "explore", "flows", "onboarding", "organization", "projects", "settings", "status",
];

// Documentation for features that no longer match the product. Kept readable, not listed.
const OUTDATED_DOCS = [
  "pricing", "concepts", "changelog", "api-reference", "integrations/github-actions", "integrations/gitlab-ci",
];

const NOINDEX = [{ key: "X-Robots-Tag", value: "noindex" }];

const nextConfig: NextConfig = {
  images: { formats: ["image/avif", "image/webp"] },
  async headers() {
    return [
      { source: `/:section(${PRIVATE.join("|")})/:path*`, headers: NOINDEX },
      ...OUTDATED_DOCS.map((page) => ({ source: `/docs/${page}`, headers: NOINDEX })),
    ];
  },
  async redirects() {
    return [{ source: "/docs/index", destination: "/docs", permanent: true }];
  },
  async rewrites() {
    const backendUrl =
      process.env.INTERNAL_API_URL || process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";
    return [
      {
        source: "/api/v1/:path*",
        destination: `${backendUrl}/api/v1/:path*`,
      },
    ];
  },
};

export default nextConfig;
