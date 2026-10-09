import LoginMenu from "./LoginMenu";
import NavSheet from "./NavSheet";
import type { Tenant } from "@/lib/tenant";

// Shared header: utility links, logo, one tab per customer group (from the tenant config), login menu.
// Below lg the tabs move into a menu sheet.
export default function SiteHeader({ tenant, active }: { tenant: Tenant; active?: string }) {
  const tabs = [
    ...tenant.segments.map((s) => ({ key: s.id, label: s.label, href: `/${s.id}` })),
    { key: "help", label: "Help", href: "/help" },
    { key: "banking", label: "Online banking", href: "/dashboard" },
  ];
  const tab = (key: string) =>
    `border-b-2 transition-colors duration-150 ${active === key ? "border-brand-accent text-primary" : "border-transparent text-foreground/75 hover:text-primary"}`;

  return (
    <header className="sticky top-0 z-30 border-b border-border bg-white">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-2 focus:z-50 focus:rounded-[4px] focus:bg-white focus:px-4 focus:py-2 focus:font-semibold focus:text-primary">
        Skip to main content
      </a>
      {tenant.utility_links.length > 0 && (
        <div className="hidden bg-primary text-[13px] text-primary-foreground/80 sm:block">
          <div className="mx-auto flex max-w-6xl items-center justify-end gap-6 px-4 py-1.5">
            {tenant.utility_links.map((l) => (
              <a key={l.label} href={l.href} className="hover:text-primary-foreground hover:underline">{l.label}</a>
            ))}
          </div>
        </div>
      )}
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4">
        <a href="/" aria-label={`${tenant.name} home`} className="min-w-0 shrink py-3.5">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo" alt={tenant.name} className="h-8 w-auto max-w-full sm:h-9" />
        </a>
        <nav aria-label="Main" className="hidden items-stretch gap-6 self-stretch text-[15px] font-semibold lg:flex">
          {tabs.map((t) => (
            <a key={t.key} href={t.href} aria-current={active === t.key ? "page" : undefined} className={`flex items-center ${tab(t.key)}`}>
              {t.label}
            </a>
          ))}
        </nav>
        <div className="flex shrink-0 items-center gap-2">
          <LoginMenu channels={tenant.login_channels} note={tenant.login_note} />
          <NavSheet tabs={tabs} utility={tenant.utility_links} active={active} />
        </div>
      </div>
    </header>
  );
}
