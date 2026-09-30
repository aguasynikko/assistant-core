import ChatWidget from "@/components/ChatWidget";
import HelpSearch from "@/components/HelpSearch";
import OpenChatButton from "@/components/OpenChatButton";
import SiteFooter from "@/components/SiteFooter";
import SiteHeader from "@/components/SiteHeader";
import { getContentList } from "@/lib/content";
import { getTenant } from "@/lib/tenant";

export const dynamic = "force-dynamic";

export default async function HelpCentre() {
  const [tenant, docs] = await Promise.all([getTenant(), getContentList()]);
  const support = tenant.support ?? {};
  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader tenant={tenant} active="help" />
      <main className="flex-1">
        <section className="bg-brand text-brand-contrast">
          <div className="mx-auto max-w-6xl px-4 py-12">
            <nav className="text-xs text-white/60"><a href="/" className="hover:text-white">Home</a> / Help centre</nav>
            <h1 className="mt-3 text-4xl font-bold tracking-tight">How can we help?</h1>
            <p className="mt-3 max-w-xl text-white/80">
              FAQs, fees, policies and product details. Can’t find it? Call us{support.hotline ? ` at ${support.hotline}` : ""} or ask the assistant.
            </p>
            <OpenChatButton className="mt-5 inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold ring-1 ring-white/30 hover:bg-white/10">
              Ask the assistant
            </OpenChatButton>
          </div>
        </section>
        <section className="mx-auto max-w-6xl px-4 py-10">
          <HelpSearch docs={docs} />
        </section>
      </main>
      <SiteFooter tenant={tenant} />
      <ChatWidget tenant={tenant} />
    </div>
  );
}
