import ChatWidget from "@/components/ChatWidget";
import HelpSearch from "@/components/HelpSearch";
import OpenChatButton from "@/components/OpenChatButton";
import PageBand, { bandButton } from "@/components/PageBand";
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
    <div className="flex min-h-[100dvh] flex-col">
      <SiteHeader tenant={tenant} active="help" />
      <main id="main" tabIndex={-1} className="flex-1 scroll-mt-28 focus:outline-none">
        <PageBand
          crumbs={[{ label: "Home", href: "/" }, { label: "Help centre" }]}
          title="How can we help?"
          text={`FAQs, fees, policies and product details. Can’t find it? Call us${support.hotline ? ` at ${support.hotline}` : ""} or ask the assistant.`}
        >
          <OpenChatButton className={bandButton}>{tenant.assistant_label}</OpenChatButton>
        </PageBand>
        <section className="mx-auto max-w-6xl px-4 py-10">
          <HelpSearch docs={docs} />
        </section>
      </main>
      <SiteFooter tenant={tenant} />
      <ChatWidget tenant={tenant} />
    </div>
  );
}
