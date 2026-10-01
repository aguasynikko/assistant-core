import LoginMenu from "./LoginMenu";
import type { Tenant } from "@/lib/tenant";

// Shared header: utility links, logo, one tab per customer group (from the tenant config), login menu.
export default function SiteHeader({ tenant, active }: { tenant: Tenant; active?: string }) {
  const tabs = [
    ...tenant.segments.map((s) => ({ key: s.id, label: s.label, href: `/${s.id}` })),
    { key: "help", label: "Help", href: "/help" },
    { key: "banking", label: "Online banking", href: "/dashboard" },
  ];
  const tab = (key: string) =>
    `border-b-2 transition-colors ${active === key ? "border-accent text-brand" : "border-transparent text-ink/75 hover:text-brand"}`;

  return (
    <header className="sticky top-0 z-30 border-b border-line bg-white">
      {tenant.utility_links.length > 0 && (
        <div className="hidden bg-brand text-[13px] text-brand-contrast/80 sm:block">
          <div className="mx-auto flex max-w-6xl items-center justify-end gap-6 px-4 py-1.5">
            {tenant.utility_links.map((l) => (
              <a key={l.label} href={l.href} className="hover:text-brand-contrast hover:underline">{l.label}</a>
            ))}
          </div>
        </div>
      )}
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4">
        <a href="/" aria-label={`${tenant.name} home`} className="min-w-0 shrink py-3">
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
        <LoginMenu channels={tenant.login_channels} note={tenant.login_note} />
      </div>
      {/* Tabs scroll sideways on small screens */}
      <nav aria-label="Main" className="no-scrollbar flex gap-5 overflow-x-auto border-t border-line px-4 text-sm font-semibold lg:hidden">
        {tabs.map((t) => (
          <a key={t.key} href={t.href} aria-current={active === t.key ? "page" : undefined} className={`shrink-0 py-2.5 ${tab(t.key)}`}>
            {t.label}
          </a>
        ))}
      </nav>
    </header>
  );
}
