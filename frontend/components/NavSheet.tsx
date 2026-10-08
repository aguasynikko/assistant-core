"use client";

import { Menu } from "lucide-react";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";

type Link = { key: string; label: string; href: string };

// Phones and tablets: the main navigation as a menu button that opens a sheet with every item.
export default function NavSheet({ tabs, utility, active }: { tabs: Link[]; utility: { label: string; href: string }[]; active?: string }) {
  return (
    <Sheet>
      <SheetTrigger className="inline-flex size-10 shrink-0 items-center justify-center rounded-[4px] border border-border text-primary hover:bg-muted lg:hidden">
        <Menu className="size-5" aria-hidden />
        <span className="sr-only">Menu</span>
      </SheetTrigger>
      <SheetContent side="right" className="data-[side=right]:w-[min(20rem,100vw)] gap-0 rounded-none border-border bg-white shadow-none">
        <SheetTitle className="border-b border-border px-5 py-4 text-base font-bold">Menu</SheetTitle>
        <nav aria-label="Main" className="flex flex-col divide-y divide-border border-b border-border text-base font-semibold">
          {tabs.map((t) => (
            <a
              key={t.key}
              href={t.href}
              aria-current={active === t.key ? "page" : undefined}
              className="border-l-[3px] border-transparent px-5 py-3.5 text-foreground hover:bg-muted aria-[current=page]:border-brand-accent aria-[current=page]:text-primary"
            >
              {t.label}
            </a>
          ))}
        </nav>
        {utility.length > 0 && (
          <nav aria-label="More" className="flex flex-col px-5 py-3 text-sm">
            {utility.map((l) => (
              <a key={l.label} href={l.href} className="py-2 text-muted-foreground hover:text-primary hover:underline">{l.label}</a>
            ))}
          </nav>
        )}
      </SheetContent>
    </Sheet>
  );
}
