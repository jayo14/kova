"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import type { DocNavigationGroup } from "@/lib/docs";

export function DocsNav({ navigation, onNavigate }: { navigation: DocNavigationGroup[]; onNavigate?: () => void }) {
  const pathname = usePathname();
  const current = useRef<HTMLAnchorElement>(null);

  // A page low in a long menu should not leave the reader looking for themselves.
  useEffect(() => {
    // In braces: newer browsers return a promise here, which is not a clean-up function.
    current.current?.scrollIntoView({ block: "nearest" });
  }, [pathname]);

  return (
    <nav aria-label="Documentation" className="space-y-8">
      {navigation.map(({ group, pages }) => (
        <section key={group}>
          <h2 className="mb-2 px-3 font-heading font-bold tracking-tight">{group}</h2>
          <ul className="space-y-0.5">
            {pages.map((page) => {
              const active = pathname === page.href;
              return (
                <li key={page.slug}>
                  <Link
                    ref={active ? current : undefined}
                    href={page.href}
                    onClick={onNavigate}
                    aria-current={active ? "page" : undefined}
                    className={`block rounded-xl px-3 py-2 text-sm leading-snug transition-colors ${
                      active ? "bg-brand font-semibold text-cream" : "text-mut hover:bg-sand hover:text-ink"
                    }`}
                  >
                    {page.title}
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </nav>
  );
}
