import { notFound } from "next/navigation";
import ChatWidget from "./ChatWidget";
import DocBlocks from "./DocBlocks";
import { DocIcon } from "./Icons";
import OpenChatButton from "./OpenChatButton";
import SiteFooter from "./SiteFooter";
import SiteHeader from "./SiteHeader";
import { formatDate, getContentList, getContentPage, hrefFor, segmentOf, slugOf } from "@/lib/content";
import { getTenant } from "@/lib/tenant";

// A full document page (product, FAQ, fee schedule, policy), rendered from the tenant's docs.
export default async function DocPage({ slug, area }: { slug: string; area: "products" | "help" }) {
  const [tenant, page, all] = await Promise.all([getTenant(), getContentPage(slug), getContentList()]);
  if (!page) notFound();
  const { doc, blocks, toc, related } = page;
  const segment = area === "products" ? segmentOf(tenant, slug) : undefined;

  // Related: same product family first, then other products of the same customer group.
  const sameGroup = segment
    ? segment.products.map((p) => all.find((d) => d.slug === slugOf(p.doc))).filter((d) => d && d.slug !== slug)
    : [];
  const relatedDocs = [...related, ...sameGroup].filter((d, i, arr) => d && arr.findIndex((x) => x?.slug === d.slug) === i).slice(0, 4);

  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader tenant={tenant} active={segment?.id ?? (area === "help" ? "help" : undefined)} />
      <main className="flex-1">
        <section className="border-b border-black/5 bg-white">
          <div className="mx-auto max-w-6xl px-4 py-10">
            <nav className="text-xs text-ink/50">
              <a href="/" className="hover:text-brand">Home</a>
              {" / "}
              {segment ? <a href={`/${segment.id}`} className="hover:text-brand">{segment.label}</a> : <a href="/help" className="hover:text-brand">Help centre</a>}
              {" / "}<span className="text-ink/70">{doc.title}</span>
            </nav>
            <h1 className="mt-3 max-w-3xl text-3xl font-bold leading-tight tracking-tight sm:text-4xl">{doc.title}</h1>
            <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-ink/60">
              {doc.effective_date && <span>Effective {formatDate(doc.effective_date)}</span>}
              {doc.is_pdf && (
                <a href={`/content-pdf/${doc.slug}`} className="inline-flex items-center gap-1.5 font-medium text-brand hover:underline">
                  <DocIcon className="h-4 w-4" /> Download PDF
                </a>
              )}
              <OpenChatButton
                ask={`Can you summarize the key points of the ${doc.title}?`}
                className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium text-ink/60 ring-1 ring-black/10 hover:text-brand hover:ring-brand/30"
              >
                Ask about this page
              </OpenChatButton>
            </div>
            <p className="mt-4 inline-block rounded-lg bg-accent/10 px-3 py-1.5 text-xs text-ink/70 ring-1 ring-accent/30">{tenant.disclaimer}</p>
          </div>
        </section>

        <div className="mx-auto grid max-w-6xl gap-10 px-4 py-10 lg:grid-cols-[1fr_16rem]">
          <article className="min-w-0">
            {toc.length >= 3 && (
              <details className="mb-6 rounded-xl bg-white p-4 text-sm ring-1 ring-black/5 lg:hidden">
                <summary className="cursor-pointer font-semibold">On this page</summary>
                <ul className="mt-2 space-y-1.5">
                  {toc.map((t) => <li key={t.id}><a href={`#${t.id}`} className="text-brand hover:underline">{t.text}</a></li>)}
                </ul>
              </details>
            )}
            <DocBlocks blocks={blocks} />
          </article>

          <aside className="hidden lg:block">
            <div className="sticky top-28 space-y-6">
              {toc.length >= 3 && (
                <div>
                  <div className="text-xs font-semibold uppercase tracking-wider text-ink/45">On this page</div>
                  <ul className="mt-3 space-y-2 border-l border-black/10 text-sm">
                    {toc.map((t) => (
                      <li key={t.id}><a href={`#${t.id}`} className="-ml-px block border-l border-transparent pl-3 text-ink/65 hover:border-brand hover:text-brand">{t.text}</a></li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </aside>
        </div>

        {relatedDocs.length > 0 && (
          <section className="border-t border-black/5 bg-white">
            <div className="mx-auto max-w-6xl px-4 py-10">
              <h2 className="text-lg font-bold tracking-tight">Related</h2>
              <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {relatedDocs.map((d) => d && (
                  <a key={d.slug} href={hrefFor(d)} className="min-w-0 rounded-2xl bg-surface p-5 transition hover:bg-brand/5 hover:ring-1 hover:ring-brand/20">
                    <div className="font-semibold">{d.title}</div>
                    {d.effective_date && <div className="mt-1 text-xs text-ink/50">Effective {formatDate(d.effective_date)}</div>}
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
