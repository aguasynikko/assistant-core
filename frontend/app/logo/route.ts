import { BACKEND_URL } from "@/lib/config";

// The tenant's logo, served by the backend from tenants/<id>/.
export async function GET() {
  const r = await fetch(`${BACKEND_URL}/tenant/logo`, { next: { revalidate: 3600 } });
  if (!r.ok) return new Response(null, { status: 404 });
  return new Response(r.body, {
    headers: { "Content-Type": r.headers.get("content-type") ?? "image/svg+xml", "Cache-Control": "public, max-age=3600" },
  });
}
