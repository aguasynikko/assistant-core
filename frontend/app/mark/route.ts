import { BACKEND_URL } from "@/lib/config";

// The hero watermark: the tenant's mark.svg, or its logo when it has none (backend /tenant/mark).
export async function GET() {
  const r = await fetch(`${BACKEND_URL}/tenant/mark`, { next: { revalidate: 60 } });
  if (!r.ok) return new Response(null, { status: 404 });
  return new Response(r.body, {
    headers: { "Content-Type": r.headers.get("content-type") ?? "image/svg+xml", "Cache-Control": "public, max-age=60" },
  });
}
