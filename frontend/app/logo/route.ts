import { BACKEND_URL } from "@/lib/config";

// The tenant's logo, served by the backend from tenants/<id>/. Cached as briefly as the tenant config
// (lib/tenant.ts), so switching TENANT_ID re-brands the logo along with everything else.
export async function GET() {
  const r = await fetch(`${BACKEND_URL}/tenant/logo`, { next: { revalidate: 60 } });
  if (!r.ok) return new Response(null, { status: 404 });
  return new Response(r.body, {
    headers: { "Content-Type": r.headers.get("content-type") ?? "image/svg+xml", "Cache-Control": "public, max-age=60" },
  });
}
