import { NextRequest } from "next/server";
import { getToken } from "next-auth/jwt";
import { AUTH_SECRET, BACKEND_URL } from "@/lib/config";

export const dynamic = "force-dynamic";

// Relays a chat turn to the backend and streams the SSE reply back. If the customer is logged in
// (and the token hasn't expired), the access token is attached here, on the server.
export async function POST(req: NextRequest) {
  let body: { session_id?: unknown; message?: unknown };
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "bad request" }, { status: 400 });
  }
  const { session_id, message } = body;
  if (typeof session_id !== "string" || typeof message !== "string" || !message.trim() || message.length > 2000) {
    return Response.json({ error: "bad request" }, { status: 400 });
  }

  const headers: Record<string, string> = { "Content-Type": "application/json" };
  const jwt = await getToken({ req, secret: AUTH_SECRET });
  if (jwt?.accessToken && (jwt.expiresAt ?? 0) * 1000 > Date.now() + 10_000) {
    headers.Authorization = `Bearer ${jwt.accessToken}`;
  }

  const upstream = await fetch(`${BACKEND_URL}/chat`, {
    method: "POST",
    headers,
    body: JSON.stringify({ session_id, message }),
  });
  return new Response(upstream.body, {
    status: upstream.status,
    headers: { "Content-Type": "text/event-stream", "Cache-Control": "no-cache, no-transform" },
  });
}
