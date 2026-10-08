import ChatWidget from "@/components/ChatWidget";
import OpenChatButton from "@/components/OpenChatButton";
import { ChevronRight, MessageSquare, ShieldCheck } from "lucide-react";
import SiteFooter from "@/components/SiteFooter";
import SiteHeader from "@/components/SiteHeader";
import { formatDate, getContentList, slugOf } from "@/lib/content";
import { getTenant } from "@/lib/tenant";

export const dynamic = "force-dynamic";

const panel = "rounded-[var(--radius-panel)] border border-border bg-card";
const h2 = "text-xl font-bold sm:text-2xl";

// Task-first home: hero → tasks → Announcements → customer groups → security notice.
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

  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader tenant={tenant} active="home" />

      <main id="main" tabIndex={-1} className="flex-1 scroll-mt-28 focus:outline-none">
        <section className="border-b-[3px] border-brand-accent bg-primary text-primary-foreground">
          <div className="mx-auto max-w-6xl px-4 py-[clamp(2.25rem,6vw,3.75rem)]">
            <h1 className="max-w-3xl text-[clamp(1.75rem,4vw,2.5rem)] font-bold leading-tight">{tenant.hero?.title ?? tenant.name}</h1>
            {tenant.hero?.text && <p className="mt-3 max-w-2xl text-[17px] leading-relaxed text-primary-foreground/85">{tenant.hero.text}</p>}
          </div>
        </section>

        {/* Tasks beside Announcements; Announcements wrap below on narrow screens. */}
        <div className="mx-auto flex max-w-6xl flex-wrap items-start gap-x-8 gap-y-10 px-4 pt-10">
          <section aria-labelledby="tasks-h" className="min-w-[55%] flex-[999_1_0%]">
            <h2 id="tasks-h" className={h2}>What would you like to do?</h2>
            <ul className={`${panel} mt-4 divide-y divide-border overflow-clip`}>
              {tenant.tasks.map((t) => (
                <li key={t.href}>
                  <a href={t.href} className="group flex h-full items-center gap-3 px-4 py-3.5 hover:bg-muted active:bg-muted">
                    <span className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-3">
                      <span className="font-semibold text-primary group-hover:underline">{t.label}</span>
                      <span className="text-sm text-muted-foreground">{t.text}</span>
                    </span>
                    <ChevronRight aria-hidden className="h-4 w-4 shrink-0 text-muted-foreground" />
                  </a>
                </li>
              ))}
            </ul>
          </section>

          {tenant.announcements.length > 0 && (
            <section aria-labelledby="news-h" className="flex-[1_1_22rem]">
              <h2 id="news-h" className={h2}>Announcements</h2>
              <ol className={`${panel} mt-4 divide-y divide-border`}>
                {tenant.announcements.map((a) => (
                  <li key={a.title} className="px-4 py-3.5">
                    <time dateTime={a.date} className="num block text-[13px] text-muted-foreground">{formatDate(a.date)}</time>
                    {a.href ? (
                      <a href={a.href} className="mt-0.5 block font-semibold text-primary hover:underline">{a.title}</a>
                    ) : (
                      // Asks the Assistant rather than opening a page: the icon says so before the click.
                      <OpenChatButton ask={a.ask} icon={false} className="mt-0.5 flex items-baseline gap-1.5 text-start font-semibold text-primary hover:underline">
                        <MessageSquare aria-hidden className="size-4 shrink-0 translate-y-0.5" />
                        <span>{a.title}<span className="sr-only"> (asks the virtual assistant)</span></span>
                      </OpenChatButton>
                    )}
                    <p className="mt-0.5 text-sm leading-relaxed text-muted-foreground">{a.text}</p>
                  </li>
                ))}
              </ol>
            </section>
          )}
        </div>

        <section id="products" aria-labelledby="groups-h" className="mx-auto max-w-6xl scroll-mt-24 px-4 pt-12">
          <h2 id="groups-h" className={h2}>Products by customer group</h2>
          <ul className={`${panel} mt-4 divide-y divide-border`}>
            {tenant.segments.map((s) => {
              const figure = keyFigure(s.products);
              return (
              <li key={s.id} className="flex flex-wrap gap-x-8 gap-y-1.5 px-4 py-4 sm:px-5">
                <div className="flex-[1_1_18rem]">
                  <div className="text-[13px] font-semibold uppercase tracking-wide text-muted-foreground">{s.label}</div>
                  <h3 className="mt-0.5 text-lg font-semibold leading-snug">
                    <a href={`/${s.id}`} className="text-primary hover:underline">{s.title}</a>
                  </h3>
                </div>
                <div className="min-w-[min(100%,24rem)] flex-[999_1_0%]">
                  <p className="leading-relaxed">{s.blurb}</p>
                  <p className="mt-1 text-sm text-muted-foreground">{s.products.map((p) => p.title).join(" · ")}</p>
                </div>
                {figure && (
                  <dl className="flex-[0_1_14rem] border-s-2 border-brand-accent ps-4">
                    <dt className="text-[13px] text-muted-foreground">{figure.product} · {figure.label}</dt>
                    <dd className="num text-lg font-semibold text-primary">{figure.value}</dd>
                  </dl>
                )}
              </li>
              );
            })}
          </ul>
        </section>

        {sec.title && (
          <section id="security" aria-label="Security notice" className="mx-auto max-w-6xl scroll-mt-24 px-4 py-10">
            <div className={`${panel} flex flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3 sm:px-5`}>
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
