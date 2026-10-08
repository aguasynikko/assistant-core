import ChatWidget from "@/components/ChatWidget";
import HelpSearch from "@/components/HelpSearch";
import OpenChatButton from "@/components/OpenChatButton";
import SiteFooter from "@/components/SiteFooter";
import SiteHeader from "@/components/SiteHeader";
import { getContentList } from "@/lib/content";
import { getTenant } from "@/lib/tenant";

export const dynamic = "force-dynamic";
export const metadata = { title: "Help centre" };

export default async function HelpCentre() {
  const [tenant, docs] = await Promise.all([getTenant(), getContentList()]);
  const support = tenant.support ?? {};
  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader tenant={tenant} active="help" />
      <main id="main" tabIndex={-1} className="flex-1 scroll-mt-28 focus:outline-none">
        <section className="bg-primary text-primary-foreground">
          <div className="mx-auto max-w-6xl px-4 py-10">
            <nav aria-label="Breadcrumb" className="text-[13px] text-primary-foreground/70"><a href="/" className="hover:text-primary-foreground hover:underline">Home</a> <span aria-hidden>›</span> Help centre</nav>
            <h1 className="mt-2 text-3xl font-bold sm:text-4xl">How can we help?</h1>
            <p className="mt-3 max-w-xl text-[17px] text-primary-foreground/80">
              FAQs, fees, policies and product details. Can’t find it? Call us{support.hotline ? ` at ${support.hotline}` : ""} or ask the assistant.
            </p>
            <OpenChatButton className="mt-6 inline-flex items-center gap-2 rounded-[4px] border border-primary-foreground/40 px-4 py-2 text-sm font-semibold hover:bg-primary-foreground/10">
              {tenant.assistant_label}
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
