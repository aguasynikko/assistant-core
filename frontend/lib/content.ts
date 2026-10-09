import { BACKEND_URL } from "./config";
import type { Tenant } from "./tenant";

// Website content = the tenant's knowledge documents, served by the backend (/content).

export type DocMeta = {
  slug: string;
  file: string;
  title: string;
  doc_type: string | null;
  product: string | null;
  language: string;
  is_pdf: boolean;
  effective_date: string | null;
  /** One figure quoted word for word from the document (docs.yaml), e.g. the rate. */
  key_figure: { label: string; value: string } | null;
  /** More figures quoted from the document (docs.yaml) for the product page's Key facts strip. */
  key_facts: { label: string; value: string }[];
  /** The accounts loan type (housing, salary…) this product document explains (docs.yaml). */
  loan_type: string | null;
  headings?: string[];
};

export type Block =
  | { type: "heading"; level: number; text: string; id: string }
  | { type: "paragraph"; text: string }
  | { type: "note"; text: string }
  | { type: "list"; ordered: boolean; items: { text: string; children: string[] }[] }
  | { type: "table"; header: string[]; rows: string[][] };

export type DocPageData = { doc: DocMeta; blocks: Block[]; toc: { id: string; text: string }[]; related: DocMeta[] };

export async function getContentList(): Promise<DocMeta[]> {
  const r = await fetch(`${BACKEND_URL}/content`, { next: { revalidate: 60 } });
  if (!r.ok) throw new Error(`backend /content returned ${r.status}`);
  return (await r.json()).documents;
}

export async function getContentPage(slug: string): Promise<DocPageData | null> {
  const r = await fetch(`${BACKEND_URL}/content/${encodeURIComponent(slug)}`, { next: { revalidate: 60 } });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`backend /content/${slug} returned ${r.status}`);
  return r.json();
}

/** "housing-loan.pdf" -> "housing-loan" */
export const slugOf = (file: string) => file.replace(/\.[^.]+$/, "");

/** Products live under /products, everything else (FAQs, fees, policies) under /help. */
export const hrefFor = (doc: Pick<DocMeta, "slug" | "doc_type">) =>
  `${doc.doc_type === "product" ? "/products" : "/help"}/${doc.slug}`;

/** Heading anchor, same rule as the backend's content.slugify. */
export const slugifyHeading = (text: string) => text.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");

/**
 * Link for a chat citation: the document's page (/products or /help, by its doc type) at the cited
 * section. Section labels look like "Requirements" or "Eligibility > Age; Fees …" — the first one is used.
 */
export function citationHref(c: { source_uri?: string; section?: string | null; doc_type?: string | null }) {
  const file = c.source_uri?.split("/").pop();
  if (!file) return null;
  const anchor = slugifyHeading(citationSection(c));
  return `${hrefFor({ slug: slugOf(file), doc_type: c.doc_type ?? null })}${anchor ? `#${anchor}` : ""}`;
}

/** The cited section's heading, as the document page shows it (see citationHref). */
export const citationSection = (c: { section?: string | null }) =>
  (c.section ?? "").split(";")[0].replace(/\s*…$/, "").split(" > ").pop()?.trim() ?? "";

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** "2026-08-01" → "August 1, 2026"; `short`: "Aug 1, 2026"; `year: false`: "August 1". */
export function formatDate(iso: string | null, { short = false, year = true } = {}) {
  if (!iso) return null;
  const [y, m, d] = iso.split("-").map(Number);
  const month = short ? MONTHS[m - 1].slice(0, 3) : MONTHS[m - 1];
  return year ? `${month} ${d}, ${y}` : `${month} ${d}`;
}

/** The customer group whose cards include this document (for the active tab and breadcrumb). */
export function segmentOf(tenant: Tenant, slug: string) {
  return tenant.segments.find((s) => s.products.some((p) => slugOf(p.doc) === slug));
}

/** Help-centre groups, derived from each document's type. */
export const HELP_GROUPS: { id: string; title: string; types: string[] }[] = [
  { id: "faq", title: "Frequently asked questions", types: ["faq"] },
  { id: "fees", title: "Fees and charges", types: ["fee_schedule"] },
  { id: "policies", title: "Policies and services", types: ["policy", "general"] },
];
