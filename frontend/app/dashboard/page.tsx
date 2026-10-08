import ChatWidget from "@/components/ChatWidget";
import Dashboard from "@/components/Dashboard";
import SiteHeader from "@/components/SiteHeader";
import { getContentList } from "@/lib/content";
import { getTenant } from "@/lib/tenant";

export const dynamic = "force-dynamic";
export const metadata = { title: "Online banking" };

// Mock online banking: the logged-in customer's accounts, with the In-app assistant docked beside them. Shows the
// same assistant working inside the bank's app, where the customer is already logged in.
export default async function DashboardPage() {
  const [tenant, docs] = await Promise.all([getTenant(), getContentList()]);
  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader tenant={tenant} active="banking" />
      <main id="main" tabIndex={-1} className="flex-1 scroll-mt-28 focus:outline-none">
        <Dashboard tenant={tenant} docs={docs} />
      </main>
      <footer className="border-t border-border bg-white">
        <div className="mx-auto max-w-6xl px-4 py-5 text-[13px] text-muted-foreground">{tenant.disclaimer} All account data is synthetic.</div>
      </footer>
      <ChatWidget tenant={tenant} inApp docked />
    </div>
  );
}
