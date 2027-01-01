"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { MaterialIcon } from "@/components/shared/material-icon";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
  useSidebar,
} from "@/components/ui/sidebar";
import { createClient } from "@/lib/auth/client";
import { clearPendingIntent } from "@/lib/auth/pending-intent";

export interface SidebarUser {
  name: string;
  email: string;
}

const SIGNED_IN = [
  { label: "My apps", href: "/apps", icon: "verified" },
  { label: "Plans", href: "/billing", icon: "sell" },
  { label: "Account", href: "/settings", icon: "settings" },
];

const GUEST = [
  { label: "Sign in", href: "/auth/login", icon: "login" },
];

export function AppSidebar({ user }: { user: SidebarUser | null }) {
  const pathname = usePathname();
  const router = useRouter();
  const { setOpenMobile } = useSidebar();

  async function signOut() {
    try {
      await createClient().auth.signOut();
      clearPendingIntent();
    } catch {
      // Leave anyway; the session cookie is cleared by the next sign-in.
    }
    router.push("/");
    router.refresh();
  }

  return (
    <Sidebar variant="inset" collapsible="icon">
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton size="lg" render={<Link href="/" />} tooltip="Kova home">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-brand font-heading text-lg font-bold text-cream">K</span>
              <span className="font-heading text-xl font-bold tracking-tight">Kova<span className="text-clay">.</span></span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>

      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupContent>
            <SidebarMenu className="gap-1">
              <SidebarMenuItem className="mb-3">
                <SidebarMenuButton
                  size="lg"
                  tooltip="New check"
                  render={<Link href="/" />}
                  onClick={() => setOpenMobile(false)}
                  className="justify-center rounded-full bg-brand font-semibold text-cream hover:bg-brand-hover hover:text-cream active:bg-brand-hover active:text-cream"
                >
                  <MaterialIcon name="add" size={18} />
                  <span className="group-data-[collapsible=icon]:hidden">New check</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
              {(user ? SIGNED_IN : GUEST).map((item) => {
                const active = pathname.startsWith(item.href);
                return (
                  <SidebarMenuItem key={item.href}>
                    <SidebarMenuButton
                      isActive={active}
                      className="h-10 rounded-full px-4 group-data-[collapsible=icon]:px-2"
                      tooltip={item.label}
                      render={<Link href={item.href} aria-current={active ? "page" : undefined} />}
                      onClick={() => setOpenMobile(false)}
                    >
                      <MaterialIcon name={item.icon} size={18} />
                      <span>{item.label}</span>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                );
              })}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      {user && (
        <SidebarFooter>
          <SidebarMenu>
            <SidebarMenuItem className="px-2 py-1 group-data-[collapsible=icon]:hidden">
              <p className="truncate text-sm font-semibold">{user.name}</p>
              <p className="truncate text-xs text-muted-foreground">{user.email}</p>
            </SidebarMenuItem>
            <SidebarMenuItem>
              <SidebarMenuButton tooltip="Sign out" onClick={signOut}>
                <MaterialIcon name="logout" size={18} />
                <span>Sign out</span>
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarFooter>
      )}
      <SidebarRail />
    </Sidebar>
  );
}
