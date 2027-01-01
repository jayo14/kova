import type { Metadata } from "next";
import { requireOrg } from "@/lib/auth/guards";
import { BillingContent } from "@/components/billing/billing-content";

export const metadata: Metadata = {
  title: "Billing & Plans — Kova",
  description: "Your plan and usage.",
};

export default async function BillingPage() {
  const { user } = await requireOrg("/billing");

  return <BillingContent user={user} />;
}
