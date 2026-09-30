// Server-side settings (never sent to the browser).
export const BACKEND_URL = process.env.BACKEND_URL ?? "http://localhost:8000";
export const ACCOUNT_SERVICE_URL = process.env.ACCOUNT_SERVICE_URL ?? "http://localhost:8002";

// Keycloak: the browser uses the public URL; the Next.js server reaches Keycloak on the internal
// one (inside Docker: http://keycloak:8080). Tokens carry the public issuer either way.
const KEYCLOAK_PUBLIC_URL = process.env.KEYCLOAK_PUBLIC_URL ?? "http://localhost:8080";
const KEYCLOAK_INTERNAL_URL = process.env.KEYCLOAK_INTERNAL_URL ?? KEYCLOAK_PUBLIC_URL;
const KEYCLOAK_REALM = process.env.KEYCLOAK_REALM ?? "demo-bank";

export const KEYCLOAK = {
  clientId: process.env.KEYCLOAK_CLIENT_ID ?? "chat-widget",
  issuer: `${KEYCLOAK_PUBLIC_URL}/realms/${KEYCLOAK_REALM}`,
  publicOidc: `${KEYCLOAK_PUBLIC_URL}/realms/${KEYCLOAK_REALM}/protocol/openid-connect`,
  internalOidc: `${KEYCLOAK_INTERNAL_URL}/realms/${KEYCLOAK_REALM}/protocol/openid-connect`,
};

export const APP_URL = process.env.NEXTAUTH_URL ?? "http://localhost:3000";
export const AUTH_SECRET = process.env.AUTH_SECRET ?? process.env.NEXTAUTH_SECRET;
