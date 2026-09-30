import { NextRequest } from "next/server";
import { getToken } from "next-auth/jwt";
import { APP_URL, AUTH_SECRET, KEYCLOAK } from "@/lib/config";

export const dynamic = "force-dynamic";

// Where to send the browser to also end the Keycloak session (RP-initiated logout). The client
// asks for this URL first, then clears the local session, then navigates there.
export async function GET(req: NextRequest) {
  const jwt = await getToken({ req, secret: AUTH_SECRET });
  const url = new URL(`${KEYCLOAK.publicOidc}/logout`);
  url.searchParams.set("post_logout_redirect_uri", APP_URL);
  url.searchParams.set("client_id", KEYCLOAK.clientId);
  if (jwt?.idToken) url.searchParams.set("id_token_hint", jwt.idToken);
  return Response.json({ url: url.toString() });
}
