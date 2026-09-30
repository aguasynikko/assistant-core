import { BACKEND_URL } from "./config";

// Branding comes from the backend's tenant config (tenants/<id>/config.yaml), never from code.
export type Product = { title: string; text: string; ask: string };
export type Segment = { id: string; label: string; title: string; blurb: string; products: Product[] };

export type Tenant = {
  tenant_id: string;
  name: string;
  short_name: string;
  colors: Record<string, string>;
  greeting_en: string;
  greeting_fil: string;
  languages: string[];
  default_language: string;
  disclaimer: string;
  tagline: string;
  utility_links: { label: string; href: string }[];
  banners: { title: string; text: string; cta: string; ask: string }[];
  segments: Segment[];
  suggestions: string[];
  app_suggestions: string[];
  utc_offset_hours: number;
  timezone_label: string;
  support: { hotline?: string; toll_free?: string; email?: string };
};

export async function getTenant(): Promise<Tenant> {
  const r = await fetch(`${BACKEND_URL}/tenant`, { next: { revalidate: 60 } });
  if (!r.ok) throw new Error(`backend /tenant returned ${r.status}`);
  return r.json();
}
