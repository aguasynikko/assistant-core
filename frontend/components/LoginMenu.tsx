"use client";

import { signIn, useSession } from "next-auth/react";
import { logout } from "./AuthBar";
import { ChevronDown, ChevronRight, CreditCard, Info, Lock } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { LoginChannel } from "@/lib/tenant";

// Formal look over shadcn's defaults: square-ish rows, dividers, a visible keyboard highlight.
const item = "gap-3 rounded-none px-4 py-3 text-sm data-highlighted:bg-muted data-highlighted:shadow-[inset_3px_0_0_var(--brand-primary)]";

// Login button with a choice of online-banking channels (a common bank-site pattern), from the
// tenant config. Available channels sign in with Keycloak; the others are listed as unavailable.
export default function LoginMenu({ channels, note }: { channels: LoginChannel[]; note: string }) {
  const { data, status } = useSession();

  if (status === "loading") return <span className="h-9 w-28 rounded-[4px] bg-muted" />;
  const loggedIn = Boolean(data?.loggedIn);

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className={`group inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-[4px] px-3 py-2 text-sm font-semibold sm:px-4 ${
          loggedIn ? "border border-primary/40 bg-white text-primary hover:bg-muted" : "bg-primary text-primary-foreground hover:bg-primary/90"
        }`}
      >
        <Lock className="h-4 w-4" />
        <span className="max-w-[7rem] truncate">{loggedIn ? data?.user?.name : "Log in"}</span>
        <ChevronDown className="h-4 w-4 group-data-popup-open:rotate-180" />
      </DropdownMenuTrigger>

      <DropdownMenuContent
        align="end"
        sideOffset={8}
        className="w-[min(19rem,calc(100vw-2rem))] rounded-[var(--radius-panel)] border border-border bg-white p-0 shadow-none ring-0 duration-150"
      >
        {loggedIn ? (
          <div className="divide-y divide-border">
            <DropdownMenuItem className={item} render={<a href="/dashboard" />}>
              <CreditCard className="h-5 w-5 shrink-0 text-primary" />
              <span><span className="block font-semibold">My accounts</span><span className="text-[13px] text-muted-foreground">Balances, transactions, loans</span></span>
            </DropdownMenuItem>
            <DropdownMenuItem className={`${item} font-semibold text-negative`} onClick={logout}>Log out</DropdownMenuItem>
          </div>
        ) : (
          <>
            <DropdownMenuGroup>
              <DropdownMenuLabel className="border-b border-border px-4 py-2.5 text-[13px] font-semibold uppercase tracking-wide text-muted-foreground">Log in to</DropdownMenuLabel>
              <div className="divide-y divide-border">
                {channels.map((ch) => (
                  <DropdownMenuItem
                    key={ch.title}
                    disabled={ch.available === false}
                    onClick={() => signIn("keycloak", { callbackUrl: "/dashboard" })}
                    className={`${item} data-disabled:opacity-100 data-disabled:text-muted-foreground`}
                  >
                    {ch.available === false ? <CreditCard className="h-5 w-5 shrink-0" /> : <Lock className="h-5 w-5 shrink-0 text-primary" />}
                    <span className="min-w-0 flex-1">
                      <span className={`block font-semibold ${ch.available === false ? "" : "text-primary"}`}>{ch.title}</span>
                      <span className="text-[13px] text-muted-foreground">{ch.text}</span>
                    </span>
                    {ch.available !== false && <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />}
                  </DropdownMenuItem>
                ))}
              </div>
            </DropdownMenuGroup>
            {note && (
              <p className="flex gap-2 border-t border-border bg-muted px-4 py-3 text-[13px] leading-snug text-muted-foreground">
                <Info className="mt-px h-4 w-4 shrink-0" />{note}
              </p>
            )}
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
