import LoginMenu from "./LoginMenu";
import type { Tenant } from "@/lib/tenant";

// Shared header: utility links, logo, one tab per customer group (from the tenant config), login menu.
export default function SiteHeader({ tenant, active }: { tenant: Tenant; active?: string }) {
  return (
    <header className="sticky top-0 z-30 bg-white/95 shadow-[0_1px_0_rgba(0,0,0,0.06)] backdrop-blur">
      {tenant.utility_links.length > 0 && (
        <div className="hidden bg-ink text-[12px] text-white/70 sm:block">
          <div className="mx-auto flex max-w-6xl items-center justify-end gap-6 px-4 py-1.5">
            {tenant.utility_links.map((l) => (
              <a key={l.label} href={l.href} className="transition hover:text-white">{l.label}</a>
            ))}
          </div>
        </div>
      )}
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-2 px-4 py-3 sm:gap-4">
        <a href="/" aria-label={`${tenant.name} home`} className="min-w-0 shrink">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo" alt={tenant.name} className="h-8 w-auto max-w-full sm:h-10" />
        </a>
        <nav className="hidden items-center gap-1 text-sm font-medium lg:flex">
          {tenant.segments.map((s) => (
            <a
              key={s.id}
              href={`/${s.id}`}
              className={`rounded-lg px-3.5 py-2 transition ${active === s.id ? "bg-brand/10 text-brand" : "text-ink/70 hover:bg-black/5 hover:text-ink"}`}
            >
              {s.label}
            </a>
          ))}
          <a href="/help" className={`rounded-lg px-3.5 py-2 transition ${active === "help" ? "bg-brand/10 text-brand" : "text-ink/70 hover:bg-black/5 hover:text-ink"}`}>
            Help
          </a>
          <a href="/dashboard" className={`rounded-lg px-3.5 py-2 transition ${active === "banking" ? "bg-brand/10 text-brand" : "text-ink/70 hover:bg-black/5 hover:text-ink"}`}>
            Online banking
          </a>
        </nav>
        <LoginMenu channels={tenant.login_channels} note={tenant.login_note} />
      </div>
      {/* Tabs scroll sideways on small screens */}
      <nav className="no-scrollbar flex gap-1 overflow-x-auto border-t border-black/5 px-3 py-2 text-sm font-medium lg:hidden">
        {tenant.segments.map((s) => (
          <a key={s.id} href={`/${s.id}`} className={`shrink-0 rounded-lg px-3 py-1.5 ${active === s.id ? "bg-brand/10 text-brand" : "text-ink/70"}`}>{s.label}</a>
        ))}
        <a href="/help" className={`shrink-0 rounded-lg px-3 py-1.5 ${active === "help" ? "bg-brand/10 text-brand" : "text-ink/70"}`}>Help</a>
        <a href="/dashboard" className={`shrink-0 rounded-lg px-3 py-1.5 ${active === "banking" ? "bg-brand/10 text-brand" : "text-ink/70"}`}>Online banking</a>
      </nav>
    </header>
  );
}
