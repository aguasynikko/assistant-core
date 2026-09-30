import { NextRequest } from "next/server";
import { getToken } from "next-auth/jwt";
import { ACCOUNT_SERVICE_URL, AUTH_SECRET } from "@/lib/config";

export const dynamic = "force-dynamic";

const RESOURCES = new Set(["balances", "transactions", "loans"]);

// Online-banking data for the logged-in customer: GET /api/me/balances|transactions|loans.
// The token is attached here on the server; account-service takes the customer from it.
// Nothing is logged.
export async function GET(req: NextRequest, { params }: { params: Promise<{ resource: string }> }) {
  const { resource } = await params;
  if (!RESOURCES.has(resource)) return Response.json({ error: "not found" }, { status: 404 });

  const jwt = await getToken({ req, secret: AUTH_SECRET });
  if (!jwt?.accessToken || (jwt.expiresAt ?? 0) * 1000 <= Date.now() + 10_000) {
    return Response.json({ error: "login required" }, { status: 401 });
  }
  const url = new URL(`${ACCOUNT_SERVICE_URL}/me/${resource}`);
  const limit = req.nextUrl.searchParams.get("limit");
  if (resource === "transactions" && limit && /^\d{1,2}$/.test(limit)) url.searchParams.set("limit", limit);

  const r = await fetch(url, { headers: { Authorization: `Bearer ${jwt.accessToken}` }, cache: "no-store" });
  return new Response(r.body, { status: r.status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
}
