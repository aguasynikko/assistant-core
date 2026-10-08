import type { Metadata } from "next";
import localFont from "next/font/local";
import Providers from "@/components/Providers";
import { getTenant } from "@/lib/tenant";
import "./globals.css";

// Source Sans 3 (SIL OFL, app/fonts/OFL.txt), self-hosted so the site needs no font CDN.
const body = localFont({
  src: [
    { path: "./fonts/source-sans-3-latin-400-normal.woff2", weight: "400", style: "normal" },
    { path: "./fonts/source-sans-3-latin-400-italic.woff2", weight: "400", style: "italic" },
    { path: "./fonts/source-sans-3-latin-600-normal.woff2", weight: "600", style: "normal" },
    { path: "./fonts/source-sans-3-latin-700-normal.woff2", weight: "700", style: "normal" },
  ],
  variable: "--font-body",
  display: "swap",
});

// Urbanist (SIL OFL, app/fonts/OFL-urbanist.txt) for headings; one variable file covers every weight.
const heading = localFont({
  src: "./fonts/urbanist-latin-wght-normal.woff2",
  weight: "100 900",
  variable: "--font-display",
  display: "swap",
});

// Branding is fetched from the backend per request (not at build time).
export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const tenant = await getTenant();
  return { title: { default: tenant.name, template: `%s · ${tenant.name}` }, description: `${tenant.name} — virtual assistant demo`, icons: { icon: "/logo" },
    // A fictional bank: keep the demo site out of search results.
    robots: { index: false, follow: false } };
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
    <html lang="en" className={`${body.variable} ${heading.variable}`} style={style}>
      <body className="min-h-screen">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
