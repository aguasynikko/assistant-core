import { notFound } from "next/navigation";
import ChatWidget from "@/components/ChatWidget";
import OpenChatButton from "@/components/OpenChatButton";
import ProductGrid from "@/components/ProductGrid";
import SiteFooter from "@/components/SiteFooter";
import SiteHeader from "@/components/SiteHeader";
import { getTenant } from "@/lib/tenant";

export const dynamic = "force-dynamic";

// One page per customer group from the tenant config: /personal, /business, /agri, /government.
export default async function SegmentPage({ params }: { params: Promise<{ segment: string }> }) {
  const { segment } = await params;
  const tenant = await getTenant();
  const s = tenant.segments.find((x) => x.id === segment);
  if (!s) notFound();

  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader tenant={tenant} active={s.id} />
      <main className="flex-1">
        <section className="relative overflow-hidden bg-brand text-brand-contrast">
          <div className="pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full bg-accent/25 blur-3xl" />
          <div className="relative mx-auto max-w-6xl px-4 py-14">
            <nav className="text-xs text-white/60"><a href="/" className="hover:text-white">Home</a> / {s.label}</nav>
            <h1 className="mt-3 max-w-2xl text-4xl font-bold leading-tight tracking-tight">{s.title}</h1>
            <p className="mt-3 max-w-xl text-white/80">{s.blurb}</p>
            <OpenChatButton className="mt-6 inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold ring-1 ring-white/30 hover:bg-white/10">
              Questions? Ask the assistant
            </OpenChatButton>
          </div>
        </section>
        <section className="mx-auto max-w-6xl px-4 py-12">
          <ProductGrid products={s.products} />
        </section>
      </main>
      <SiteFooter tenant={tenant} />
      <ChatWidget tenant={tenant} />
    </div>
  );
}
