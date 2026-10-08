import type { NextAuthOptions } from "next-auth";
import { AUTH_SECRET, KEYCLOAK } from "./config";

// Login through Keycloak (Authorization Code + PKCE, public client). The access token is kept in
// the encrypted, httpOnly session cookie and is only read on the server (app/api/chat) — the
// browser's JavaScript never sees it.
export const authOptions: NextAuthOptions = {
  secret: AUTH_SECRET,
  session: { strategy: "jwt", maxAge: 30 * 60 },
  // Failed logins go to our page, which starts a fresh login, instead of next-auth's own pages:
  // callback failures (e.g. "State cookie was missing") land on `signIn` with ?error=, others on `error`.
  // The site always calls signIn("keycloak") directly, so next-auth's sign-in page is never needed.
  pages: { signIn: "/login-error", error: "/login-error" },
  providers: [
    {
      id: "keycloak",
      name: "Bank login",
      type: "oauth",
      clientId: KEYCLOAK.clientId,
      client: { token_endpoint_auth_method: "none" },
      issuer: KEYCLOAK.issuer,
      authorization: { url: `${KEYCLOAK.publicOidc}/auth`, params: { scope: "openid" } },
      token: `${KEYCLOAK.internalOidc}/token`,
      userinfo: `${KEYCLOAK.internalOidc}/userinfo`,
      jwks_endpoint: `${KEYCLOAK.internalOidc}/certs`,
      idToken: true,
      checks: ["pkce", "state"],
      profile(p: { sub: string; name?: string; given_name?: string; preferred_username?: string }) {
        return { id: p.sub, name: p.given_name ?? p.name ?? p.preferred_username ?? "Customer" };
      },
    },
  ],
  callbacks: {
    async jwt({ token, account }) {
      if (account) {
        token.accessToken = account.access_token;
        token.idToken = account.id_token;
        token.expiresAt = account.expires_at; // seconds since epoch
      }
      return token;
    },
    async session({ session, token }) {
      // Only what the UI needs. No tokens.
      const expiresAt = typeof token.expiresAt === "number" ? token.expiresAt : 0;
      session.loggedIn = Boolean(token.accessToken) && expiresAt * 1000 > Date.now();
      session.expiresAt = expiresAt;
      // Opaque login-system user id (not the customer number, not a token): lets the browser tell
      // whose chat and account data it is holding (lib/owner.ts).
      session.ownerKey = session.loggedIn && token.sub ? token.sub : null;
      return session;
    },
  },
};
