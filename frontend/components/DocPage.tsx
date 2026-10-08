import { notFound, redirect } from "next/navigation";
import ChatWidget from "./ChatWidget";
import DocBlocks from "./DocBlocks";
import { ChevronRight, FileText, Info } from "lucide-react";
import OpenChatButton from "./OpenChatButton";
import SiteFooter from "./SiteFooter";
import SiteHeader from "./SiteHeader";
import { formatDate, getContentList, getContentPage, HELP_GROUPS, hrefFor, segmentOf, slugOf } from "@/lib/content";
import { getTenant } from "@/lib/tenant";

// A full document page (product, FAQ, fee schedule, policy), rendered from the tenant's docs.
export default async function DocPage({ slug, area }: { slug: string; area: "products" | "help" }) {
  const [tenant, page, all] = await Promise.all([getTenant(), getContentPage(slug), getContentList()]);
  if (!page) notFound();
  const { doc, blocks, toc, related } = page;
  // One address per document: products under /products, the rest under /help.
  if ((area === "products") !== (doc.doc_type === "product")) redirect(hrefFor(doc));
  const segment = area === "products" ? segmentOf(tenant, slug) : undefined;
  // Key facts: the figure quoted from this document, and who the product is for (its whole-document row).
  const forWhom = segment?.products.find((p) => slugOf(p.doc) === slug && !p.section)?.for_whom;
  const facts = [
    doc.key_figure && { term: doc.key_figure.label, detail: doc.key_figure.value, num: true },
    forWhom && { term: "For", detail: forWhom, num: false },
  ].filter((f) => !!f);

  // Related: same product family first, then other products of the same customer group, then documents
  // of the same help-centre group, so every page (short ones too) ends with somewhere to go next.
  const sameGroup = segment
    ? segment.products.map((p) => all.find((d) => d.slug === slugOf(p.doc)))
    : [];
  const kinds = HELP_GROUPS.find((g) => g.types.includes(doc.doc_type ?? "general"))?.types ?? ["product"];
  const sameKind = all.filter((d) => kinds.includes(d.doc_type ?? "general"));
  const relatedDocs = [...related, ...sameGroup, ...sameKind]
    .filter((d, i, arr) => d && d.slug !== slug && arr.findIndex((x) => x?.slug === d.slug) === i)
    .slice(0, 4);

  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader tenant={tenant} active={segment?.id ?? (area === "help" ? "help" : undefined)} />
      <main id="main" tabIndex={-1} className="flex-1 scroll-mt-28 focus:outline-none">
        <section className="border-b border-border bg-white">
          <div className="mx-auto max-w-6xl px-4 py-8">
            <nav aria-label="Breadcrumb" className="text-[13px] text-muted-foreground">
              <a href="/" className="hover:text-primary hover:underline">Home</a>
              {" › "}
              {segment ? <a href={`/${segment.id}`} className="hover:text-primary hover:underline">{segment.label}</a> : <a href="/help" className="hover:text-primary hover:underline">Help centre</a>}
              {" › "}<span className="text-foreground">{doc.title}</span>
            </nav>
            <h1 className="mt-2 max-w-3xl text-3xl font-bold leading-tight sm:text-[2.1rem]">{doc.title}</h1>
            <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
              {doc.effective_date && <span className="num text-muted-foreground">Effective {formatDate(doc.effective_date)}</span>}
              {doc.is_pdf && (
                <a href={`/content-pdf/${doc.slug}`} className="inline-flex items-center gap-1.5 font-semibold text-primary hover:underline">
                  <FileText className="h-4 w-4" /> Download PDF
                </a>
              )}
              <OpenChatButton
                ask={`Can you summarize the key points of the ${doc.title}?`}
                icon={false}
                className="inline-flex items-center gap-1.5 rounded-[4px] border border-border px-3 py-1.5 text-[13px] font-semibold text-primary hover:border-primary"
              >
                {tenant.assistant_label}
              </OpenChatButton>
            </div>
            <p className="mt-5 flex max-w-3xl gap-2 rounded-[4px] border border-border bg-muted px-3 py-2 text-[13px] text-muted-foreground">
              <Info className="mt-px h-4 w-4 shrink-0" />{tenant.disclaimer}
            </p>
          </div>
        </section>

        <div className="mx-auto grid max-w-6xl gap-10 px-4 py-10 lg:grid-cols-[1fr_16rem]">
          <article className="min-w-0 rounded-[var(--radius-panel)] border border-border bg-white px-4 py-5 sm:p-8">
            {facts.length > 0 && (
              <section aria-labelledby="key-facts-h" className="mbe-8 flex max-w-[72ch] flex-col gap-3 rounded-[4px] border border-border bg-muted px-4 py-4">
                <h2 id="key-facts-h" className="text-base font-bold">Key facts</h2>
                <dl className="grid gap-x-8 gap-y-3" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 14rem), 1fr))" }}>
                  {facts.map((f) => (
                    <div key={f.term} className="min-w-0">
                      <dt className="text-[13px] text-muted-foreground">{f.term}</dt>
                      <dd className={f.num ? "num text-xl font-semibold text-primary" : "text-[15px] font-semibold"}>{f.detail}</dd>
                    </div>
                  ))}
                </dl>
              </section>
            )}
            {toc.length >= 3 && (
              <details className="mb-6 rounded-[4px] border border-border p-4 text-sm lg:hidden">
                <summary className="cursor-pointer font-semibold">On this page</summary>
                <ul className="mt-2 space-y-1.5">
                  {toc.map((t) => <li key={t.id}><a href={`#${t.id}`} className="text-primary hover:underline">{t.text}</a></li>)}
                </ul>
              </details>
            )}
            <DocBlocks blocks={blocks} />
          </article>

          <aside className="hidden lg:block">
            <div className="sticky top-28 space-y-6">
              {toc.length >= 3 && (
                <div>
                  <div className="text-[13px] font-semibold uppercase tracking-wide text-muted-foreground">On this page</div>
                  <ul className="mt-3 space-y-2.5 border-l border-border text-sm">
                    {toc.map((t) => (
                      <li key={t.id}><a href={`#${t.id}`} className="-ml-px block border-l-2 border-transparent pl-3 text-foreground/75 hover:border-brand-accent hover:text-primary">{t.text}</a></li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </aside>
        </div>

        {relatedDocs.length > 0 && (
          <section aria-labelledby="related-h" className="mx-auto max-w-6xl px-4 pb-12">
            <div>
              <h2 id="related-h" className="border-b-2 border-primary pb-2 text-lg font-bold">Related</h2>
              {/* gap-px over a border-coloured background draws the dividers */}
              <div className="grid gap-px border-b border-border bg-border sm:grid-cols-2 lg:grid-cols-4">
                {relatedDocs.map((d) => d && (
                  <a key={d.slug} href={hrefFor(d)} className="group flex min-w-0 items-start justify-between gap-2 bg-white px-4 py-4 hover:bg-muted">
                    <span className="min-w-0">
                      <span className="block font-semibold text-primary group-hover:underline">{d.title}</span>
                      {d.effective_date && <span className="num mt-0.5 block text-[13px] text-muted-foreground">Effective {formatDate(d.effective_date)}</span>}
                    </span>
                    <ChevronRight className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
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
