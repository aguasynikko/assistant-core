import ChatWidget from "@/components/ChatWidget";
import HeroCarousel from "@/components/HeroCarousel";
import { CardIcon, DocIcon, GlobeIcon, HomeIcon, LockIcon, ShieldIcon } from "@/components/Icons";
import SiteFooter from "@/components/SiteFooter";
import SiteHeader from "@/components/SiteHeader";
import { getTenant } from "@/lib/tenant";

export const dynamic = "force-dynamic";

// What the assistant does — the same for every tenant.
const QUICK_ICONS: Record<string, (p: { className?: string }) => React.ReactElement> = {
  card: CardIcon, loan: HomeIcon, lock: LockIcon, doc: DocIcon,
};
const QUICK_STYLES = ["bg-brand text-brand-contrast", "bg-accent text-ink", "bg-brand/10 text-brand", "bg-brand/10 text-brand"];

const FEATURES = [
  { icon: GlobeIcon, title: "English or Filipino", text: "Ask the way you normally talk — English, Filipino or Taglish." },
  { icon: DocIcon, title: "Answers with sources", text: "Replies come from the bank's published documents, with the source shown." },
  { icon: ShieldIcon, title: "Secure for your accounts", text: "Balances and loans only after you log in on the bank's own login page." },
];

export default async function Home() {
  const tenant = await getTenant();

  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader tenant={tenant} active="home" />

      <main className="flex-1">
        <HeroCarousel banners={tenant.banners} />

        {/* Quick actions */}
        <section className="relative z-10 mx-auto -mt-10 max-w-6xl px-4">
          <div className="grid grid-cols-2 gap-3 rounded-3xl bg-white p-3 shadow-xl shadow-black/5 ring-1 ring-black/5 md:grid-cols-4">
            {tenant.quick_links.map((q, i) => {
              const Icon = QUICK_ICONS[q.icon] ?? DocIcon;
              return (
                <a key={q.href} href={q.href} className="flex items-center gap-3 rounded-2xl p-4 transition hover:bg-surface">
                  <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl ${QUICK_STYLES[i % QUICK_STYLES.length]}`}><Icon className="h-5 w-5" /></span>
                  <span><span className="block font-semibold">{q.label}</span><span className="text-xs text-ink/55">{q.sub}</span></span>
                </a>
              );
            })}
          </div>
        </section>

        {/* Customer groups */}
        <section id="products" className="mx-auto max-w-6xl scroll-mt-24 px-4 py-16">
          <p className="text-sm font-semibold uppercase tracking-wider text-accent">Banking for everyone</p>
          <h2 className="mt-2 text-3xl font-bold tracking-tight">Find what fits you</h2>
          <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {tenant.segments.map((s) => (
              <a key={s.id} href={`/${s.id}`} className="group flex min-w-0 flex-col rounded-2xl bg-white p-6 shadow-sm ring-1 ring-black/5 transition hover:-translate-y-0.5 hover:shadow-md">
                <span className="text-xs font-semibold uppercase tracking-wider text-accent">{s.label}</span>
                <h3 className="mt-2 font-semibold leading-snug">{s.title}</h3>
                <p className="mt-2 flex-1 text-sm leading-relaxed text-ink/65">{s.blurb}</p>
                <span className="mt-4 text-sm font-semibold text-brand group-hover:underline">
                  {s.products.length} product{s.products.length === 1 ? "" : "s"} →
                </span>
              </a>
            ))}
          </div>
        </section>

        {/* Why the assistant */}
        <section className="border-y border-black/5 bg-white">
          <div className="mx-auto grid max-w-6xl gap-8 px-4 py-14 md:grid-cols-3">
            {FEATURES.map((f) => (
              <div key={f.title} className="flex gap-4">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-accent/15 text-ink"><f.icon className="h-5 w-5" /></span>
                <div>
                  <h3 className="font-semibold">{f.title}</h3>
                  <p className="mt-1 text-sm leading-relaxed text-ink/65">{f.text}</p>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Security */}
        {tenant.security?.title && (
          <section id="security" className="mx-auto max-w-6xl scroll-mt-24 px-4 py-16">
            <div className="grid items-center gap-8 rounded-3xl bg-brand p-8 text-brand-contrast md:grid-cols-[1.4fr_1fr] md:p-12">
              <div>
                <p className="text-sm font-semibold uppercase tracking-wider text-accent">Stay safe</p>
                <h2 className="mt-2 text-3xl font-bold tracking-tight">{tenant.security.title}</h2>
                <p className="mt-3 max-w-xl text-white/75">{tenant.security.text}</p>
              </div>
              <div className="flex flex-wrap gap-3 md:justify-end">
                {(tenant.security.links ?? []).map((l, i) => (
                  <a
                    key={l.href}
                    href={l.href}
                    className={`inline-flex items-center gap-2 rounded-xl px-5 py-3 font-semibold ${i === 0 ? "bg-accent text-ink" : "ring-1 ring-white/30 hover:bg-white/10"}`}
                  >
                    {l.label}
                  </a>
                ))}
              </div>
            </div>
          </section>
        )}
      </main>

      <SiteFooter tenant={tenant} />
      <ChatWidget tenant={tenant} />
    </div>
  );
}
