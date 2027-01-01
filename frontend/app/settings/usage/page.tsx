import type { Metadata } from "next";
import { requireOrg } from "@/lib/auth/guards";
import { Frame } from "@/components/checks/frame";
import { UsageContent } from "@/components/settings/usage-content";

export const metadata: Metadata = {
  title: "Usage & Quotas — Settings — Kova",
  description: "Monitor execution usage, evidence storage, and subscription limits.",
};

export default async function UsagePage() {
  await requireOrg("/settings/usage");

  return (
    <Frame>
      <UsageContent />
    </Frame>
  );
}
