import { notFound, redirect } from "next/navigation";
import ChatWidget from "./ChatWidget";
import DocBlocks from "./DocBlocks";
import { ChevronRight, FileText, Info, MapPin, Phone } from "lucide-react";
import OpenChatButton from "./OpenChatButton";
import PageBand, { bandButton } from "./PageBand";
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
  // Next steps on a product page: the branch and the hotline, from the tenant config.
  const actions = tenant.product_actions ?? [];
  const facts = [
    doc.key_figure && { term: doc.key_figure.label, detail: doc.key_figure.value, num: true },
    ...(doc.key_facts ?? []).map((f) => ({ term: f.label, detail: f.value, num: true })),
    forWhom && { term: "For", detail: forWhom, num: false },
  ].filter((f) => !!f);

  // What the Assistant suggests on this page: a summary, then questions drawn from the document's own
  // headings (a heading that is already a question is used as it is).
  const skip = /overview|introduction|terms used|sample|about this/i;
  const pageQuestions = [
    `Can you summarize the key points of the ${doc.title}?`,
    ...toc.filter((t) => !skip.test(t.text)).slice(0, 3).map((t) => (t.text.trim().endsWith("?") ? t.text.trim() : `What does this page say about ${t.text.trim().toLowerCase()}?`)),
  ];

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
    <div className="flex min-h-[100dvh] flex-col">
      <SiteHeader tenant={tenant} active={segment?.id ?? (area === "help" ? "help" : undefined)} />
      <main id="main" tabIndex={-1} className="flex-1 scroll-mt-28 focus:outline-none">
        <PageBand
          crumbs={[
            { label: "Home", href: "/" },
            segment ? { label: segment.label, href: `/${segment.id}` } : { label: "Help centre", href: "/help" },
            { label: doc.title },
          ]}
          title={doc.title}
        >
          {doc.effective_date && <span className="num text-primary-foreground/85">Effective {formatDate(doc.effective_date)}</span>}
          {doc.is_pdf && (
            <a href={`/content-pdf/${doc.slug}`} className="inline-flex min-h-[44px] items-center gap-1.5 font-semibold underline underline-offset-4 decoration-primary-foreground/40 hover:decoration-primary-foreground">
              <FileText className="h-4 w-4" /> Download PDF
            </a>
          )}
          <OpenChatButton ask={`Can you summarize the key points of the ${doc.title}?`} icon={false} className={bandButton}>
            Summarize this page
          </OpenChatButton>
          <p className="flex basis-full items-start gap-2 text-[13px] text-primary-foreground/75">
            <Info className="mt-px h-4 w-4 shrink-0" />{tenant.disclaimer}
          </p>
        </PageBand>

        {/* Key facts as a strip under the header: the figure and who the product is for, before the reading. */}
        {(facts.length > 0 || (segment && actions.length > 0)) && (
          <section aria-labelledby="key-facts-h" className="mx-auto max-w-6xl px-4 pt-8">
            <div className="rounded-[var(--radius-panel)] border border-border bg-white px-5 py-4 sm:px-6">
              <h2 id="key-facts-h" className="text-sm font-semibold text-muted-foreground">Key facts</h2>
              {facts.length > 0 && (
                <dl className="mt-3 grid gap-x-10 gap-y-3" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 14rem), 1fr))" }}>
                  {facts.map((f) => (
                    <div key={f.term} className={!f.num ? "col-span-full min-w-0" : f.detail.length > 16 ? "col-span-full min-w-0" : "min-w-0"}>
                      <dt className="text-[13px] text-muted-foreground">{f.term}</dt>
                      <dd className={f.num ? `num font-heading text-2xl font-semibold text-primary ${f.detail.length > 16 ? "sm:whitespace-nowrap" : ""}` : "text-[15px] text-foreground"}>{f.detail}</dd>
                    </div>
                  ))}
                </dl>
              )}
              {segment && actions.length > 0 && (
                <ul aria-label="Next steps" className="mt-4 flex flex-wrap gap-2">
                  {actions.map((a) => {
                    const Icon = a.href.startsWith("tel:") ? Phone : MapPin;
                    return (
                      <li key={a.href}>
                        <a href={a.href} className="press inline-flex min-h-[44px] items-center gap-2 rounded-[4px] border border-primary/40 bg-white px-3 py-2 text-sm font-semibold text-primary hover:bg-muted">
                          <Icon aria-hidden className="size-4" />
                          {a.label}
                        </a>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </section>
        )}

        {/* Contents and the lending contact sit in a sticky left rail; the reading column is the
            main part. Below lg the contents fold into a disclosure above the text. */}
        <div className="mx-auto grid max-w-6xl items-start gap-10 px-4 py-10 lg:grid-cols-[15rem_minmax(0,1fr)]">
          <aside className="hidden self-stretch lg:block">
            <div className="sticky top-28 space-y-8">
              {toc.length >= 3 && (
                <nav aria-label="On this page">
                  <div className="text-sm font-semibold text-foreground">On this page</div>
                  <ul className="mt-3 space-y-2.5 border-l border-border text-sm">
                    {toc.map((t) => (
                      <li key={t.id}><a href={`#${t.id}`} className="-ml-px block border-l-2 border-transparent pl-3 text-foreground/75 hover:border-primary hover:text-primary">{t.text}</a></li>
                    ))}
                  </ul>
                </nav>
              )}
              {tenant.support?.hotline && (
                <div className="rounded-[4px] border border-border bg-white p-4 text-sm">
                  <div className="font-semibold text-foreground">Need help with this?</div>
                  <a href={`tel:${tenant.support.hotline.replace(/[^\d+]/g, "")}`} className="num mt-2 block font-semibold text-primary hover:underline">{tenant.support.hotline}</a>
                  {tenant.support.email && <a href={`mailto:${tenant.support.email}`} className="mt-1 block break-all text-primary hover:underline">{tenant.support.email}</a>}
                </div>
              )}
            </div>
          </aside>

          <article className="min-w-0 rounded-[var(--radius-panel)] border border-border bg-white px-4 py-5 sm:p-8 lg:min-w-[min(100%,36rem)] lg:justify-self-start">
            {toc.length >= 3 && (
              <details className="mb-6 rounded-[4px] border border-border p-4 text-sm lg:hidden">
                <summary className="-my-3.5 block cursor-pointer py-3.5 font-semibold">On this page</summary>
                <ul className="mt-1">
                  {toc.map((t) => <li key={t.id}><a href={`#${t.id}`} className="block py-3.5 text-primary hover:underline">{t.text}</a></li>)}
                </ul>
              </details>
            )}
            <DocBlocks blocks={blocks} />
          </article>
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
      <ChatWidget tenant={tenant} pageSuggestions={pageQuestions} />
    </div>
  );
}
