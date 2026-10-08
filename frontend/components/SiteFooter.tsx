import { MailIcon, PhoneIcon } from "./Icons";
import type { Tenant } from "@/lib/tenant";

// Footer: bank, customer groups, customer care and security note — all from the tenant config.
export default function SiteFooter({ tenant }: { tenant: Tenant }) {
  const support = tenant.support ?? {};
  const heading = "text-[13px] font-semibold uppercase tracking-wide text-primary-foreground";
  return (
    <footer id="contact" className="scroll-mt-24 border-t-[3px] border-primary-accent bg-primary text-[15px] text-primary-foreground/80">
      <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 sm:grid-cols-2 lg:grid-cols-4">
        <div className="min-w-0">
          <div className="text-lg font-semibold text-primary-foreground">{tenant.name}</div>
          {tenant.tagline && <p className="mt-1.5 text-primary-foreground/70">{tenant.tagline}</p>}
        </div>
        <nav aria-label="Customer groups" className="min-w-0">
          <div className={heading}>Banking for</div>
          <ul className="mt-3 space-y-1.5">
            {tenant.segments.map((s) => (
              <li key={s.id}><a href={`/${s.id}`} className="hover:text-primary-foreground hover:underline">{s.label}</a></li>
            ))}
            <li><a href="/help" className="hover:text-primary-foreground hover:underline">Help centre</a></li>
          </ul>
        </nav>
        <div className="min-w-0">
          <div className={heading}>Customer care{support.hours ? ` · ${support.hours}` : ""}</div>
          <ul className="num mt-3 space-y-1.5">
            {support.hotline && <li className="flex items-center gap-2"><PhoneIcon className="h-4 w-4 shrink-0" />Hotline {support.hotline}</li>}
            {support.toll_free && <li className="flex items-center gap-2"><PhoneIcon className="h-4 w-4 shrink-0" />Toll-free {support.toll_free}</li>}
            {support.email && <li className="flex min-w-0 items-center gap-2"><MailIcon className="h-4 w-4 shrink-0" /><span className="break-all">{support.email}</span></li>}
          </ul>
        </div>
        {tenant.security?.footer && (
          <div className="min-w-0">
            <div className={heading}>Security</div>
            <p className="mt-3 leading-relaxed">{tenant.security.footer}</p>
          </div>
        )}
      </div>
      <div className="border-t border-primary-foreground/15">
        <p className="mx-auto max-w-6xl px-4 py-4 text-[13px] text-primary-foreground/60">{tenant.disclaimer}</p>
      </div>
    </footer>
  );
}
