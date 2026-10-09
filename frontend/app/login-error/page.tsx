import { cookies } from "next/headers";
import LoginRetry from "@/components/LoginRetry";
import SiteHeader from "@/components/SiteHeader";
import { APP_URL } from "@/lib/config";
import { returnPath } from "@/lib/loginRetry";
import { getTenant } from "@/lib/tenant";

export const dynamic = "force-dynamic";
export const metadata = { title: "Log in" };

// next-auth sends failed logins here (authOptions.pages.error) instead of its own error page,
// e.g. "State cookie was missing" after the back button or a login opened in a second tab.
export default async function LoginErrorPage() {
  const tenant = await getTenant();
  const jar = await cookies();
  const started = jar.get("__Secure-next-auth.callback-url")?.value ?? jar.get("next-auth.callback-url")?.value;
  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader tenant={tenant} active="banking" />
      <main id="main" tabIndex={-1} className="flex-1 scroll-mt-28 focus:outline-none">
        <LoginRetry returnTo={returnPath(started, APP_URL)} />
      </main>
    </div>
  );
}
