import type { Metadata } from "next";
import { requireOrg } from "@/lib/auth/guards";
import { Frame } from "@/components/checks/frame";
import { SettingsContent } from "@/components/settings/settings-content";

export const metadata: Metadata = {
  title: "Account — Kova",
  description: "Manage your Kova account and preferences.",
};

export default async function SettingsPage() {
  const { user } = await requireOrg("/settings");

  return (
    <Frame>
      <SettingsContent user={user} />
    </Frame>
  );
}
