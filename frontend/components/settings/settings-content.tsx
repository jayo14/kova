"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { User } from "@/lib/auth/custom";
import { signOut } from "@/lib/auth/settings";
import { AccountSection } from "./account-section";
import { PasswordSection } from "./password-section";
import { AppearanceSection } from "./appearance-section";
import { DangerZone } from "./danger-zone";
import { card, quietButton } from "@/components/checks/frame";

interface SettingsContentProps {
  user: User;
}

export function SettingsContent({ user }: SettingsContentProps) {
  const router = useRouter();
  const [currentUser, setCurrentUser] = useState(user);
  const [signingOut, setSigningOut] = useState(false);

  const handleSignOut = async () => {
    setSigningOut(true);
    try {
      await signOut();
      router.push("/");
      router.refresh();
    } catch {
      setSigningOut(false);
    }
  };

  return (
    <div className="mx-auto w-full max-w-3xl">
      <h1 className="rise px-2 py-8 font-heading text-4xl font-bold tracking-tight sm:text-6xl">
        Your <em className="font-serif font-normal italic text-[#8A3513]">account.</em>
      </h1>

      <div className="space-y-4">
        <AccountSection user={currentUser} onUserUpdate={setCurrentUser} />
        <PasswordSection />
        <AppearanceSection />

        <div className={`${card} flex flex-wrap items-center justify-between gap-4`}>
          <p className="break-all text-sm text-[#6B5646]">
            Signed in as <strong className="text-[#2A170D]">{currentUser.email}</strong>
          </p>
          <button type="button" onClick={handleSignOut} disabled={signingOut} className={quietButton}>
            {signingOut ? "Signing out…" : "Sign out"}
          </button>
        </div>

        <DangerZone user={currentUser} />
      </div>
    </div>
  );
}
