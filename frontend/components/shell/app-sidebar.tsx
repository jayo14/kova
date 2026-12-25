"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { MaterialIcon } from "@/components/shared/material-icon";
import { cn } from "@/lib/utils";

interface NavItem {
  label: string;
  href: string;
  icon: string;
}

const primaryNav: NavItem[] = [
  { label: "My apps", href: "/apps", icon: "verified" },
];

const secondaryNav: NavItem[] = [
  { label: "Settings", href: "/settings", icon: "settings" },
];

function NavButton({ item, active }: { item: NavItem; active: boolean }) {
  return (
    <Link
      href={item.href}
      className={cn(
        "flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] leading-5 transition-colors duration-150 select-none",
        active
          ? "bg-[var(--sand)] font-semibold text-foreground"
          : "font-normal text-muted-foreground hover:bg-secondary/60 hover:text-foreground"
      )}
      aria-current={active ? "page" : undefined}
    >
      <MaterialIcon
        name={item.icon}
        size={17}
        className={cn(active ? "text-[var(--rust)]" : "text-muted-foreground/80")}
      />
      <span className="truncate">{item.label}</span>
    </Link>
  );
}

export function AppSidebar() {
  const pathname = usePathname();
  const isActive = (href: string) => {
    return pathname.startsWith(href);
  };

  return (
    <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-40 lg:flex lg:w-60 lg:flex-col border-r border-border bg-card select-none">
      <div className="flex h-14 items-center px-4">
        <Link href="/apps" className="flex items-center gap-2.5" aria-label="Kova home">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[var(--rust)] font-heading text-base font-bold leading-none text-[var(--background)]">
            K
          </span>
          <span className="font-heading text-lg font-bold tracking-tight text-foreground">
            Kova
          </span>
        </Link>
      </div>

      {/* Primary Application Navigation */}
      <nav className="flex-1 overflow-y-auto px-3 py-2" aria-label="Main navigation">
        <div className="flex flex-col gap-0.5">
          {primaryNav.map((item) => (
            <NavButton key={item.href} item={item} active={isActive(item.href)} />
          ))}
        </div>

      </nav>

      {/* Secondary System Navigation */}
      <nav className="border-t border-border px-3 py-3" aria-label="Secondary navigation">
        <div className="flex flex-col gap-1">
          {secondaryNav.map((item) => (
            <NavButton key={item.href} item={item} active={isActive(item.href)} />
          ))}
        </div>
      </nav>
    </aside>
  );
}

