import { BACKEND_URL } from "@/lib/config";

// PDF download for documents published as PDF (served by the backend from the tenant's docs).
export async function GET(_req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (!/^[a-z0-9-]+$/.test(slug)) return new Response(null, { status: 404 });
  const r = await fetch(`${BACKEND_URL}/content/${slug}/pdf`);
  if (!r.ok) return new Response(null, { status: 404 });
  return new Response(r.body, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": r.headers.get("content-disposition") ?? `inline; filename="${slug}.pdf"`,
      "Cache-Control": "public, max-age=300",
    },
  });
}
