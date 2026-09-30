import type { Tenant } from "@/lib/tenant";

export default function SiteFooter({ tenant }: { tenant: Tenant }) {
  const support = tenant.support ?? {};
  return (
    <footer id="contact" className="scroll-mt-24 bg-ink text-white/80">
      <div className="mx-auto grid max-w-6xl gap-8 px-4 py-12 text-sm sm:grid-cols-2 lg:grid-cols-4">
        <div className="lg:col-span-2">
          <div className="text-base font-semibold text-white">{tenant.name}</div>
          <p className="mt-2 max-w-sm text-white/60">{tenant.disclaimer}</p>
          <div className="mt-4 flex flex-wrap gap-2">
            {tenant.segments.map((s) => (
              <a key={s.id} href={`/${s.id}`} className="rounded-full bg-white/10 px-3 py-1 text-xs hover:bg-white/20">{s.label}</a>
            ))}
          </div>
        </div>
        <div>
          <div className="font-semibold text-white">24/7 customer care</div>
          {support.hotline && <p className="mt-2">Hotline: {support.hotline}</p>}
          {support.toll_free && <p>Toll-free: {support.toll_free}</p>}
          {support.email && <p>{support.email}</p>}
        </div>
        <div>
          <div className="font-semibold text-white">Security</div>
          <p className="mt-2 text-white/60">We will never ask for your password, OTP or card number by phone, text, email or chat.</p>
        </div>
      </div>
    </footer>
  );
}
