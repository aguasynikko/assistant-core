"use client";

import { signIn } from "next-auth/react";

/**
 * A link that signs the customer in through Keycloak and returns to online banking: the same sign-in as
 * the header menu's Personal channel. The href is the fallback when scripts are not running.
 */
export default function SignInLink({ href, className, children }: { href: string; className?: string; children: React.ReactNode }) {
  return (
    <a
      href={href}
      className={className}
      onClick={(e) => {
        e.preventDefault();
        void signIn("keycloak", { callbackUrl: "/dashboard" });
      }}
    >
      {children}
    </a>
  );
}
