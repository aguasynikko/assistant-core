import Hotline from "./Hotline";
import { Mail, Phone } from "lucide-react";
import type { Tenant } from "@/lib/tenant";

// Footer: bank, customer groups and customer care, from the tenant config. The security notice
// lives in the home page's notice bar, not here.
export default function SiteFooter({ tenant }: { tenant: Tenant }) {
  const support = tenant.support ?? {};
  const heading = "font-heading text-base font-semibold text-primary-foreground";
  return (
    <footer id="contact" className="scroll-mt-24 bg-primary pb-[calc(4rem+env(safe-area-inset-bottom))] text-[15px] text-primary-foreground/80 sm:pb-0">
      <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 sm:grid-cols-2 lg:grid-cols-3">
        <div className="min-w-0">
          <div className="font-heading text-xl font-semibold text-primary-foreground">{tenant.name}</div>
        </div>
        <nav aria-label="Customer groups" className="min-w-0">
          <div className={heading}>Banking for</div>
          <ul className="mt-3 space-y-1.5">
            {tenant.segments.map((s) => (
              <li key={s.id}><a href={`/${s.id}`} className="inline-block py-3 hover:text-primary-foreground hover:underline sm:py-0.5">{s.label}</a></li>
            ))}
            <li><a href="/help" className="inline-block py-3 hover:text-primary-foreground hover:underline sm:py-0.5">Help centre</a></li>
          </ul>
        </nav>
        <div className="min-w-0">
          <div className={heading}>Customer care{support.hours ? `, ${support.hours}` : ""}</div>
          <ul className="num mt-3 space-y-1.5">
            {support.hotline && <li className="flex items-center gap-2"><Phone className="h-4 w-4 shrink-0" />Hotline <Hotline number={support.hotline} className="max-sm:inline-block max-sm:py-3" /></li>}
            {support.toll_free && <li className="flex items-center gap-2"><Phone className="h-4 w-4 shrink-0" />Toll-free <Hotline number={support.toll_free} className="max-sm:inline-block max-sm:py-3" /></li>}
            {support.email && <li className="flex min-w-0 items-center gap-2"><Mail className="h-4 w-4 shrink-0" /><span className="break-all">{support.email}</span></li>}
          </ul>
        </div>
      </div>
      <div className="border-t border-primary-foreground/15">
        <p className="mx-auto max-w-6xl px-4 py-4 text-[13px] text-primary-foreground/70">{tenant.disclaimer}</p>
      </div>
    </footer>
  );
}
