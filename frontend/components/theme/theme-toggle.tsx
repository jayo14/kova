"use client";

import { useSyncExternalStore } from "react";
import { MaterialIcon } from "@/components/shared/material-icon";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { setTheme, storedTheme, subscribeTheme, Theme } from "@/lib/theme";
import { cn } from "@/lib/utils";

const OPTIONS: { value: Theme; label: string; icon: string }[] = [
  { value: "light", label: "Light", icon: "light_mode" },
  { value: "dark", label: "Dark", icon: "dark_mode" },
  { value: "system", label: "System", icon: "computer" },
];

export function useTheme() {
  return useSyncExternalStore(subscribeTheme, storedTheme, () => "system" as Theme);
}

export function ThemeToggle({ className }: { className?: string }) {
  const theme = useTheme();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label="Choose light or dark"
        className={cn("inline-flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-full transition hover:bg-sand", className)}
      >
        {/* Chosen by CSS, so the server and the browser render the same markup. */}
        {/* The wrappers hide: the icon font's own display rule beats a utility. */}
        <span className="flex dark:hidden"><MaterialIcon name="light_mode" size={18} /></span>
        <span className="hidden dark:flex"><MaterialIcon name="dark_mode" size={18} /></span>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-36">
        {OPTIONS.map((option) => (
          <DropdownMenuItem key={option.value} onClick={() => setTheme(option.value)} className="gap-2">
            <MaterialIcon name={option.icon} size={16} />
            {option.label}
            {theme === option.value && <MaterialIcon name="check" size={14} className="ml-auto" />}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
