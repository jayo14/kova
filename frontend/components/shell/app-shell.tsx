"use client";

import { useEffect, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { Separator } from "@/components/ui/separator";
import { SidebarInset, SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { TooltipProvider } from "@/components/ui/tooltip";
import { sessionToken } from "@/lib/api/checks";
import { createClient } from "@/lib/auth/client";
import type { User } from "@/lib/auth/custom";
import { useAuthStore } from "@/lib/store";
import { AppSidebar, type SidebarUser } from "./app-sidebar";

const TITLES: [string, string][] = [
  ["/apps", "My apps"],
  ["/check", "Results"],
  ["/settings/tokens", "Tokens"],
  ["/settings/usage", "Usage"],
  ["/settings", "Account"],
  ["/billing", "Billing"],
  ["/credentials", "Credentials"],
  ["/projects", "Projects"],
  ["/flows", "Journeys"],
  ["/executions", "Runs"],
];

const describe = (user: User): SidebarUser => ({
  name: user.user_metadata?.name || user.name || user.email?.split("@")[0] || "You",
  email: user.email ?? "",
});

interface AppShellProps {
  children: ReactNode;
  /** Pages that checked the session on the server pass the person in. */
  user?: User;
  organizationName?: string;
}

/** The dashboard frame: shadcn's inset sidebar with a header beside it. */
export function AppShell({ children, user }: AppShellProps) {
  const pathname = usePathname();
  const setUser = useAuthStore((s) => s.setUser);
  const [found, setFound] = useState<SidebarUser | null>(null);

  useEffect(() => {
    if (user) {
      setUser(user);
      return;
    }
    let stopped = false;
    const look = async () => {
      // A guest has a session too, but no account to show.
      if (!sessionToken()) return;
      const { data } = await createClient().auth.getUser();
      if (!stopped && data.user) setFound(describe(data.user));
    };
    look().catch(() => {});
    return () => {
      stopped = true;
    };
  }, [user, setUser]);

  const title = TITLES.find(([path]) => pathname.startsWith(path))?.[1] ?? "Kova";

  return (
    <TooltipProvider>
      <SidebarProvider>
        <AppSidebar user={user ? describe(user) : found} />
        <SidebarInset className="min-w-0">
          <header className="flex h-14 shrink-0 items-center gap-2 border-b border-border px-4">
            <SidebarTrigger className="-ml-1" />
            <Separator orientation="vertical" className="mr-2 h-4 data-vertical:self-auto" />
            <p className="text-sm font-semibold">{title}</p>
            <ThemeToggle className="ml-auto" />
          </header>
          <div className="flex-1">{children}</div>
        </SidebarInset>
      </SidebarProvider>
    </TooltipProvider>
  );
}
