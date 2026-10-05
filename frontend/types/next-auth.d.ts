import "next-auth";
import "next-auth/jwt";

declare module "next-auth" {
  interface Session {
    loggedIn: boolean;
    expiresAt: number;
    ownerKey: string | null;
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    accessToken?: string;
    idToken?: string;
    expiresAt?: number;
  }
}
