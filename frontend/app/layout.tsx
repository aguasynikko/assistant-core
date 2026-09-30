import type { Metadata } from "next";
import Providers from "@/components/Providers";
import { getTenant } from "@/lib/tenant";
import "./globals.css";

// Branding is fetched from the backend per request (not at build time).
export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const tenant = await getTenant();
  return { title: tenant.name, description: `${tenant.name} — virtual assistant demo`, icons: { icon: "/logo" } };
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const { colors } = await getTenant();
  const style = {
    "--brand-primary": colors.primary,
    "--brand-primary-contrast": colors.primary_contrast,
    "--brand-accent": colors.accent,
    "--brand-surface": colors.surface,
    "--brand-text": colors.text,
  } as React.CSSProperties;
  return (
    <html lang="en">
      <body style={style} className="min-h-screen antialiased">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
