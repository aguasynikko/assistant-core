import type { Metadata } from "next";
import { notFound } from "next/navigation";
import ChatWidget from "@/components/ChatWidget";
import OpenChatButton from "@/components/OpenChatButton";
import ProductList from "@/components/ProductList";
import SiteFooter from "@/components/SiteFooter";
import SiteHeader from "@/components/SiteHeader";
import { getContentList } from "@/lib/content";
import { getTenant } from "@/lib/tenant";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ segment: string }> }): Promise<Metadata> {
  const { segment } = await params;
  return { title: (await getTenant()).segments.find((x) => x.id === segment)?.title };
}

// One page per customer group from the tenant config: /personal, /business, /agri, /government.
export default async function SegmentPage({ params }: { params: Promise<{ segment: string }> }) {
  const { segment } = await params;
  const [tenant, docs] = await Promise.all([getTenant(), getContentList()]);
  const s = tenant.segments.find((x) => x.id === segment);
  if (!s) notFound();

  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader tenant={tenant} active={s.id} />
      <main id="main" tabIndex={-1} className="flex-1 scroll-mt-28 focus:outline-none">
        <section className="bg-primary text-primary-foreground">
          <div className="mx-auto max-w-6xl px-4 py-10">
            <nav aria-label="Breadcrumb" className="text-[13px] text-primary-foreground/70"><a href="/" className="hover:text-primary-foreground hover:underline">Home</a> <span aria-hidden>›</span> {s.label}</nav>
            <h1 className="mt-2 max-w-2xl text-3xl font-bold leading-tight sm:text-4xl">{s.title}</h1>
            <p className="mt-3 max-w-xl text-[17px] text-primary-foreground/80">{s.blurb}</p>
            <OpenChatButton className="mt-6 inline-flex items-center gap-2 rounded-[4px] border border-primary-foreground/40 px-4 py-2 text-sm font-semibold hover:bg-primary-foreground/10">
              {tenant.assistant_label}
            </OpenChatButton>
          </div>
        </section>
        <section aria-labelledby="products-h" className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-10">
          <h2 id="products-h" className="text-xl font-bold">{s.label} products</h2>
          <ProductList products={s.products} docs={docs} />
        </section>
      </main>
      <SiteFooter tenant={tenant} />
      <ChatWidget tenant={tenant} />
    </div>
  );
}
