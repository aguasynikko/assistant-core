import type { Metadata } from "next";
import { notFound } from "next/navigation";
import ChatWidget from "@/components/ChatWidget";
import OpenChatButton from "@/components/OpenChatButton";
import PageBand, { bandButton } from "@/components/PageBand";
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
    <div className="flex min-h-[100dvh] flex-col">
      <SiteHeader tenant={tenant} active={s.id} />
      <main id="main" tabIndex={-1} className="flex-1 scroll-mt-28 focus:outline-none">
        <PageBand crumbs={[{ label: "Home", href: "/" }, { label: s.label }]} title={s.title} text={s.blurb}>
          <OpenChatButton className={bandButton}>{tenant.assistant_label}</OpenChatButton>
        </PageBand>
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
