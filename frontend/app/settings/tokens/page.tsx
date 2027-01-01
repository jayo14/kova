import type { Metadata } from "next";
import { requireOrg } from "@/lib/auth/guards";
import { Frame } from "@/components/checks/frame";
import { TokensContent } from "@/components/settings/tokens-content";

export const metadata: Metadata = {
  title: "API Tokens — Settings — Kova",
  description: "Generate and manage scoped API tokens for CI integrations and automation.",
};

export default async function TokensPage() {
  await requireOrg("/settings/tokens");

  return (
    <Frame>
      <TokensContent />
    </Frame>
  );
}
