import AuthBar from "./AuthBar";
import type { Tenant } from "@/lib/tenant";

// Shared header: logo, section links, online-banking link, login/logout.
export default function SiteHeader({ tenant, active }: { tenant: Tenant; active: "home" | "banking" }) {
  const link = (on: boolean) => `transition hover:text-brand ${on ? "text-brand" : ""}`;
  return (
    <header className="sticky top-0 z-30 border-b border-black/5 bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3">
        <a href="/" aria-label={`${tenant.name} home`}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo" alt={tenant.name} className="h-10 w-auto" />
        </a>
        <nav className="hidden items-center gap-7 text-sm font-medium text-ink/70 md:flex">
          <a href="/" className={link(active === "home")}>Home</a>
          <a href="/#products" className={link(false)}>Products</a>
          <a href="/dashboard" className={link(active === "banking")}>Online banking</a>
          <a href="/#contact" className={link(false)}>Contact</a>
        </nav>
        <AuthBar />
      </div>
    </header>
  );
}
