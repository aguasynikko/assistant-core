import ChatWidget from "@/components/ChatWidget";
import Dashboard from "@/components/Dashboard";
import SiteHeader from "@/components/SiteHeader";
import { getTenant } from "@/lib/tenant";

export const dynamic = "force-dynamic";

// Mock online banking: the logged-in customer's accounts, with the assistant embedded. Shows the
// same assistant working inside the bank's app, where the customer is already logged in.
export default async function DashboardPage() {
  const tenant = await getTenant();
  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader tenant={tenant} active="banking" />
      <main className="flex-1">
        <Dashboard tenant={tenant} />
      </main>
      <footer className="border-t border-border bg-white">
        <div className="mx-auto max-w-6xl px-4 py-5 text-[13px] text-muted-foreground">{tenant.disclaimer} All account data is synthetic.</div>
      </footer>
      <ChatWidget tenant={tenant} suggestions={tenant.app_suggestions} inApp />
    </div>
  );
}
