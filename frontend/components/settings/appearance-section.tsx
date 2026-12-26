"use client";

import { MaterialIcon } from "@/components/shared/material-icon";
import { useTheme } from "@/components/theme/theme-toggle";
import { setTheme, Theme } from "@/lib/theme";
import { cn } from "@/lib/utils";

const OPTIONS: { value: Theme; label: string; icon: string }[] = [
  { value: "system", label: "System", icon: "computer" },
  { value: "light", label: "Light", icon: "light_mode" },
  { value: "dark", label: "Dark", icon: "dark_mode" },
];

export function AppearanceSection() {
  const theme = useTheme();

  return (
    <div className="rounded-[2rem] bg-card p-6 shadow-[0_18px_40px_-32px_rgba(42,23,13,0.45)] sm:p-8">
      <h2 className="font-heading text-2xl font-bold tracking-tight">Appearance</h2>
      <p className="mb-4 text-sm text-muted-foreground">System follows your device.</p>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Theme">
        {OPTIONS.map((option) => (
          <button
            key={option.value}
            type="button"
            aria-pressed={theme === option.value}
            onClick={() => setTheme(option.value)}
            className={cn(
              "inline-flex items-center gap-2 rounded-full border px-4 py-2 text-sm font-medium transition",
              theme === option.value ? "border-brand bg-sand text-ink" : "border-border text-muted-foreground hover:text-foreground",
            )}
          >
            <MaterialIcon name={option.icon} size={16} />
            {option.label}
          </button>
        ))}
      </div>
    </div>
  );
}
