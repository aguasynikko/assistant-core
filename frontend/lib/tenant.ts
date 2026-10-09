import { BACKEND_URL } from "./config";

// Branding comes from the backend's tenant config (tenants/<id>/config.yaml), never from code.
/** A card linking to a document in the tenant's docs/ (by file name), optionally to one section. */
export type Product = { title: string; text: string; for_whom?: string; doc: string; section?: string };
/** A dated notice on the home page: links to a page (`href`) or opens the assistant with a question (`ask`). */
export type Announcement = { date: string; title: string; text: string; ask?: string; href?: string };
export type Task = { icon?: string; label: string; text: string; href: string };
export type Segment = { id: string; label: string; title: string; blurb: string; audience?: string; products: Product[] };
export type LoginChannel = { title: string; text: string; available?: boolean };

export type Tenant = {
  tenant_id: string;
  name: string;
  short_name: string;
  colors: Record<string, string>;
  greeting_en: string;
  greeting_fil: string;
  /** Shown instead once the customer is logged in (and in online banking). */
  app_greeting_en: string;
  app_greeting_fil: string;
  languages: string[];
  default_language: string;
  disclaimer: string;
  hero: { title?: string; text?: string; cta?: { label: string; href: string }; more?: { label: string; href: string } };
  /** Label of every button that opens the assistant. */
  assistant_label: string;
  utility_links: { label: string; href: string }[];
  product_actions: { label: string; href: string }[];
  tasks: Task[];
  announcements: Announcement[];
  security: { title?: string; text?: string; footer?: string; links?: { label: string; href: string }[] };
  login_channels: LoginChannel[];
  login_note: string;
  segments: Segment[];
  suggestions_en: string[];
  suggestions_fil: string[];
  app_suggestions_en: string[];
  app_suggestions_fil: string[];
  /** Heading above the suggested questions. */
  suggestions_heading_en: string;
  suggestions_heading_fil: string;
  utc_offset_hours: number;
  timezone_label: string;
  support: { hours?: string; hotline?: string; toll_free?: string; email?: string };
};

/** Display names of the language codes a tenant's `languages` may use. */
const LANGUAGE_NAMES: Record<string, string> = { en: "English", fil: "Filipino" };
export const languageNames = (t: Pick<Tenant, "languages">) => t.languages.map((code) => LANGUAGE_NAMES[code] ?? code);

export async function getTenant(): Promise<Tenant> {
  const r = await fetch(`${BACKEND_URL}/tenant`, { next: { revalidate: 60 } });
  if (!r.ok) throw new Error(`backend /tenant returned ${r.status}`);
  return r.json();
}
