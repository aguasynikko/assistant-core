import ChatWidget from "@/components/ChatWidget";
import HeroCarousel from "@/components/HeroCarousel";
import { CardIcon, ChevronRightIcon, DocIcon, GlobeIcon, HomeIcon, LockIcon, ShieldIcon } from "@/components/Icons";
import SiteFooter from "@/components/SiteFooter";
import SiteHeader from "@/components/SiteHeader";
import { getTenant } from "@/lib/tenant";

export const dynamic = "force-dynamic";

const QUICK_ICONS: Record<string, (p: { className?: string }) => React.ReactElement> = {
  card: CardIcon, loan: HomeIcon, lock: LockIcon, doc: DocIcon,
};

const FEATURE_ICONS: Record<string, (p: { className?: string }) => React.ReactElement> = {
  globe: GlobeIcon, doc: DocIcon, shield: ShieldIcon,
};

export default async function Home() {
  const tenant = await getTenant();

  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader tenant={tenant} active="home" />

      <main className="flex-1">
        <HeroCarousel banners={tenant.banners} />

        {/* Quick actions: one bordered strip overlapping the hero's lower edge */}
        <section aria-label="Quick links" className="relative z-10 mx-auto -mt-8 max-w-6xl px-4">
          {/* gap-px over a border-coloured background draws the dividers */}
          <div className="grid grid-cols-2 gap-px overflow-hidden rounded-[var(--radius-panel)] border border-border bg-border md:grid-cols-4">
            {tenant.quick_links.map((q) => {
              const Icon = QUICK_ICONS[q.icon] ?? DocIcon;
              return (
                <a key={q.href} href={q.href} className="group flex min-w-0 items-center gap-3 bg-white px-4 py-4 hover:bg-muted sm:px-5">
                  <Icon className="h-6 w-6 shrink-0 text-primary" />
                  <span className="min-w-0">
                    <span className="block font-semibold text-foreground group-hover:text-primary">{q.label}</span>
                    <span className="block text-[13px] text-muted-foreground">{q.sub}</span>
                  </span>
                </a>
              );
            })}
          </div>
        </section>

        {/* Customer groups */}
        <section id="products" aria-labelledby="groups-h" className="mx-auto max-w-6xl scroll-mt-24 px-4 pb-14 pt-12">
          <h2 id="groups-h" className="text-2xl font-bold">Products and services</h2>
          <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {tenant.segments.map((s) => (
              <a key={s.id} href={`/${s.id}`} className="group flex min-w-0 flex-col rounded-[var(--radius-panel)] border border-border border-t-[3px] border-t-primary bg-white p-5 hover:border-t-primary-accent">
                <span className="text-[13px] font-semibold uppercase tracking-wide text-muted-foreground">{s.label}</span>
                <h3 className="mt-1.5 text-lg font-semibold leading-snug text-foreground">{s.title}</h3>
                <p className="mt-2 flex-1 text-[15px] leading-relaxed text-muted-foreground">{s.blurb}</p>
                <span className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-primary group-hover:underline">
                  View {s.products.length} product{s.products.length === 1 ? "" : "s"} <ChevronRightIcon className="h-4 w-4" />
                </span>
              </a>
            ))}
          </div>
        </section>

        {/* Why the assistant */}
        {tenant.features.length > 0 && (
          <section aria-label="About the virtual assistant" className="border-y border-border bg-white">
            <div className="mx-auto grid max-w-6xl gap-8 px-4 py-12 md:grid-cols-3">
              {tenant.features.map((f) => {
                const Icon = FEATURE_ICONS[f.icon] ?? DocIcon;
                return (
                  <div key={f.title} className="flex min-w-0 gap-4">
                    <Icon className="h-7 w-7 shrink-0 text-primary" />
                    <div className="min-w-0">
                      <h3 className="font-semibold">{f.title}</h3>
                      <p className="mt-1 text-[15px] leading-relaxed text-muted-foreground">{f.text}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* Security */}
        {tenant.security?.title && (
          <section id="security" aria-labelledby="security-h" className="mx-auto max-w-6xl scroll-mt-24 px-4 py-12">
            <div className="grid items-center gap-6 rounded-[var(--radius-panel)] bg-primary p-7 text-primary-foreground md:grid-cols-[1.5fr_1fr] md:p-10">
              <div className="flex gap-4">
                <ShieldIcon className="mt-1 h-8 w-8 shrink-0 text-primary-accent" />
                <div>
                  <h2 id="security-h" className="text-2xl font-bold">{tenant.security.title}</h2>
                  <p className="mt-2 max-w-xl leading-relaxed text-primary-foreground/80">{tenant.security.text}</p>
                </div>
              </div>
              <div className="flex flex-wrap gap-3 md:justify-end">
                {(tenant.security.links ?? []).map((l, i) => (
                  <a
                    key={l.href}
                    href={l.href}
                    className={`inline-flex items-center gap-1.5 rounded-[4px] px-5 py-2.5 font-semibold ${i === 0 ? "bg-primary-accent text-foreground hover:brightness-95" : "border border-primary-foreground/40 hover:bg-primary-foreground/10"}`}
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
