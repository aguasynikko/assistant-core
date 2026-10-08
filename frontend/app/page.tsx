import ChatWidget from "@/components/ChatWidget";
import OpenChatButton from "@/components/OpenChatButton";
import { ArrowDown, ArrowRight, ChevronRight, CreditCard, FileText, House, MessageSquare, PiggyBank, Receipt, ShieldCheck, Sprout, type LucideIcon } from "lucide-react";
import { HeroMark } from "@/components/PageBand";
import SiteFooter from "@/components/SiteFooter";
import SiteHeader from "@/components/SiteHeader";
import { formatDate, getContentList, slugOf } from "@/lib/content";
import { getTenant } from "@/lib/tenant";

export const dynamic = "force-dynamic";

// Task icons are named in the tenant config (`icon`); an unknown name falls back to a document.
const TASK_ICONS: Record<string, LucideIcon> = { "piggy-bank": PiggyBank, house: House, sprout: Sprout, "credit-card": CreditCard, receipt: Receipt };
const h2 = "text-xl font-bold sm:text-2xl";

// Task-first home: hero, tasks beside Announcements, Customer groups, security notice.
// All bank text comes from the tenant config (rule 13); headings here are page structure.
export default async function Home() {
  const [tenant, docs] = await Promise.all([getTenant(), getContentList()]);
  // A group's key figure: the first of its products whose document quotes one (docs.yaml), as on its page.
  const keyFigure = (products: { title: string; doc: string }[]) => {
    for (const p of products) {
      const figure = docs.find((d) => d.slug === slugOf(p.doc))?.key_figure;
      if (figure) return { product: p.title, ...figure };
    }
    return null;
  };
  const sec = tenant.security ?? {};
  const [lead, ...others] = tenant.segments;
  const leadFigure = lead && keyFigure(lead.products);

  return (
    <div className="flex min-h-[100dvh] flex-col">
      <SiteHeader tenant={tenant} active="home" />

      <main id="main" tabIndex={-1} className="flex-1 scroll-mt-28 focus:outline-none">
        <section data-testid="hero" className="relative isolate overflow-hidden bg-primary text-primary-foreground">
          <HeroMark className="-right-24 top-1/2 -z-10 h-[160%] -translate-y-1/2 sm:-right-16" />
          <div className="mx-auto max-w-6xl px-4 pb-14 pt-14 sm:pb-16 sm:pt-16">
            <h1 className="max-w-4xl text-[clamp(1.875rem,3.6vw,2.5rem)] font-bold leading-[1.15]">{tenant.hero?.title ?? tenant.name}</h1>
            {tenant.hero?.text && <p className="mt-4 max-w-3xl text-[17px] leading-relaxed text-primary-foreground/85">{tenant.hero.text}</p>}
            {(tenant.hero?.cta || tenant.hero?.more) && (
              <div className="mt-8 flex flex-wrap items-center gap-x-7 gap-y-4">
                {tenant.hero.cta && (
                  <a href={tenant.hero.cta.href} className="press inline-flex items-center gap-2 whitespace-nowrap rounded-[4px] bg-white px-5 py-3 font-semibold text-primary hover:bg-white/90">
                    {tenant.hero.cta.label}
                    <ArrowRight aria-hidden className="size-4" />
                  </a>
                )}
                {tenant.hero.more && (
                  <a href={tenant.hero.more.href} className="inline-flex items-center gap-1.5 whitespace-nowrap font-semibold underline decoration-primary-foreground/40 underline-offset-4 hover:decoration-primary-foreground">
                    {tenant.hero.more.label}
                    <ArrowDown aria-hidden className="size-4" />
                  </a>
                )}
              </div>
            )}
          </div>
        </section>

        {/* Tasks beside Announcements: the columns share a height, so the rows stretch and end level. Stacked on narrow screens. */}
        <div className="mx-auto grid max-w-6xl gap-x-12 gap-y-12 px-4 pt-12 lg:grid-cols-[1.15fr_1fr]">
          <section aria-labelledby="tasks-h" className="flex min-w-0 flex-col">
            <h2 id="tasks-h" className={h2}>What would you like to do?</h2>
            <ul data-testid="tasks" className="mt-5 flex flex-1 flex-col divide-y divide-border overflow-clip rounded-[var(--radius-panel)] border border-border bg-card">
              {tenant.tasks.map((t) => {
                const Icon = TASK_ICONS[t.icon ?? ""] ?? FileText;
                return (
                  <li key={t.href} className="row-card flex min-h-[4.5rem] flex-1 items-center gap-4 px-4 py-3 sm:px-5">
                    <span aria-hidden className="flex size-10 shrink-0 items-center justify-center rounded-[4px] bg-primary/10 text-primary">
                      <Icon className="size-5" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <a href={t.href} className="row-link font-heading text-[17px] font-semibold text-primary">{t.label}</a>
                      <span className="block text-sm text-muted-foreground">{t.text}</span>
                    </span>
                    <ChevronRight aria-hidden className="nudge size-4 shrink-0 text-muted-foreground" />
                  </li>
                );
              })}
            </ul>
          </section>

          {tenant.announcements.length > 0 && (
            <section aria-labelledby="news-h" className="flex min-w-0 flex-col">
              <h2 id="news-h" className={h2}>Announcements</h2>
              <ol data-testid="announcements" className="mt-5 flex flex-1 flex-col divide-y divide-border border-y border-border">
                {tenant.announcements.map((a) => (
                  <li key={a.title} className="flex flex-1 flex-col justify-center gap-0.5 py-3">
                    <div className="flex items-baseline gap-3">
                      <time dateTime={a.date} className="num w-[6.75rem] shrink-0 text-[13px] text-muted-foreground">{formatDate(a.date, { short: true })}</time>
                      {a.href ? (
                        <a href={a.href} className="font-semibold text-primary hover:underline">{a.title}</a>
                      ) : (
                        // Asks the Assistant rather than opening a page: the icon says so before the click.
                        <OpenChatButton ask={a.ask} icon={false} className="flex items-baseline gap-1.5 text-start font-semibold text-primary hover:underline">
                          <MessageSquare aria-hidden className="size-4 shrink-0 translate-y-0.5" />
                          <span>{a.title}<span className="sr-only"> (asks the virtual assistant)</span></span>
                        </OpenChatButton>
                      )}
                    </div>
                    <p className="ps-[7.75rem] text-sm leading-snug text-muted-foreground max-sm:ps-0">{a.text}</p>
                  </li>
                ))}
              </ol>
            </section>
          )}
        </div>

        {/* Customer groups: one lead tile (the first group) and the rest compact. Single column on phones, lead first. */}
        <section id="products" aria-labelledby="groups-h" className="mx-auto max-w-6xl scroll-mt-24 px-4 pt-14">
          <h2 id="groups-h" className={h2}>Products by customer group</h2>
          <div className="mt-5 grid gap-4 lg:grid-cols-[1.5fr_1fr] lg:grid-rows-3">
            {lead && (
              <div className="tile tile-primary group relative isolate flex flex-col overflow-hidden rounded-[var(--radius-panel)] bg-primary p-6 text-primary-foreground sm:p-8 lg:row-span-3">
                <HeroMark className="-bottom-10 -right-12 -z-10 h-[75%] sm:h-[90%]" />
                <span className="text-sm text-primary-foreground/75">{lead.label}</span>
                <h3 className="mt-1 max-w-sm text-2xl font-semibold leading-snug sm:text-[1.75rem]">
                  <a href={`/${lead.id}`} className="after:absolute after:inset-0 after:content-['']">{lead.title}</a>
                </h3>
                <p className="mt-3 max-w-md leading-relaxed text-primary-foreground/90">{lead.blurb}</p>
                <p className="mt-2 max-w-md text-sm leading-relaxed text-primary-foreground/75">{lead.products.map((p) => p.title).join(", ")}</p>
                <div className="mt-auto flex items-end justify-between gap-4 pt-8">
                  {leadFigure ? (
                    <dl>
                      <dt className="text-sm text-primary-foreground/75">{leadFigure.product}, {leadFigure.label.toLowerCase()}</dt>
                      <dd className="num font-heading text-4xl font-semibold leading-tight sm:text-5xl">{leadFigure.value}</dd>
                    </dl>
                  ) : <span />}
                  <ArrowRight aria-hidden className="nudge size-6 shrink-0" />
                </div>
              </div>
            )}
            {others.map((s) => {
              const figure = keyFigure(s.products);
              return (
                <div key={s.id} className="tile row-card flex flex-col justify-between gap-3 rounded-[var(--radius-panel)] border border-border bg-card p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <span className="text-sm text-muted-foreground">{s.label}</span>
                      <h3 className="text-lg font-semibold leading-snug">
                        <a href={`/${s.id}`} className="row-link text-primary">{s.title}</a>
                      </h3>
                    </div>
                    <ArrowRight aria-hidden className="nudge mt-1 size-5 shrink-0 text-muted-foreground" />
                  </div>
                  {figure && (
                    <dl className="flex flex-wrap items-baseline gap-x-3">
                      <dd className="num order-2 font-heading text-2xl font-semibold text-primary">{figure.value}</dd>
                      <dt className="order-1 text-sm text-muted-foreground">{figure.product}, {figure.label.toLowerCase()}</dt>
                    </dl>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {sec.title && (
          <section id="security" aria-label="Security notice" className="mx-auto max-w-6xl scroll-mt-24 px-4 py-12">
            <div className="flex flex-wrap items-center gap-x-6 gap-y-2 rounded-[var(--radius-panel)] bg-card/70 px-4 py-3 sm:px-5">
              <p className="flex min-w-[min(100%,24rem)] flex-[999_1_0%] items-start gap-3 text-[15px]">
                <ShieldCheck aria-hidden className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
                <span><strong className="font-semibold">{sec.title}.</strong> {sec.text}</span>
              </p>
              <span className="flex flex-wrap gap-x-5 gap-y-1 ps-8 text-sm font-semibold">
                {(sec.links ?? []).map((l) => (
                  <a key={l.href} href={l.href} className="text-primary hover:underline">{l.label}</a>
                ))}
              </span>
            </div>
          </section>
        )}
      </main>

      <SiteFooter tenant={tenant} />
      <ChatWidget tenant={tenant} />
    </div>
  );
}
