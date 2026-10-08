import { BACKEND_URL } from "./config";

// Branding comes from the backend's tenant config (tenants/<id>/config.yaml), never from code.
/** A card linking to a document in the tenant's docs/ (by file name), optionally to one section. */
export type Product = { title: string; text: string; for_whom?: string; doc: string; section?: string };
export type Banner = { title: string; text: string; cta: string; ask?: string; href?: string };
export type Segment = { id: string; label: string; title: string; blurb: string; audience?: string; products: Product[] };
export type Feature = { icon: string; title: string; text: string };
export type LoginChannel = { title: string; text: string; available?: boolean };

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
  banners: Banner[];
  quick_links: { label: string; sub: string; href: string; icon: string }[];
  security: { title?: string; text?: string; footer?: string; links?: { label: string; href: string }[] };
  features: Feature[];
  login_channels: LoginChannel[];
  login_note: string;
  segments: Segment[];
  suggestions: string[];
  app_suggestions: string[];
  utc_offset_hours: number;
  timezone_label: string;
  support: { hours?: string; hotline?: string; toll_free?: string; email?: string };
};

export async function getTenant(): Promise<Tenant> {
  const r = await fetch(`${BACKEND_URL}/tenant`, { next: { revalidate: 60 } });
  if (!r.ok) throw new Error(`backend /tenant returned ${r.status}`);
  return r.json();
}
