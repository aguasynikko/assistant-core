"use client";

import { signIn, useSession } from "next-auth/react";
import { useEffect, useState } from "react";
import { CardIcon, ChatIcon, HomeIcon, LockIcon, PiggyIcon } from "./Icons";
import { OPEN_CHAT_EVENT } from "./OpenChatButton";
import type { Tenant } from "@/lib/tenant";

type Account = {
  account_id: string; type: string; product_name: string; number_last4: string;
  current_balance: string; available_balance: string; currency: string; as_of: string;
};
type Tx = { account_id: string; number_last4: string; posted_at: string; description: string; amount: string };
type Loan = {
  loan_id: string; type: string; number_last4: string; principal: string; outstanding_balance: string;
  next_due_date: string | null; next_due_amount: string | null; status: string; as_of: string;
};

const LOAN_NAMES: Record<string, string> = { housing: "Housing Loan", salary: "Salary Loan", auto: "Auto Loan", sme: "SME Business Loan" };
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const peso = (v: string | number) =>
  `₱${Number(v).toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

// Times in the tenant's time zone (from config), independent of the viewer's computer.
function local(iso: string, t: Tenant) {
  const d = new Date(new Date(iso).getTime() + t.utc_offset_hours * 3600_000);
  return { y: d.getUTCFullYear(), m: d.getUTCMonth(), d: d.getUTCDate(), h: d.getUTCHours(), min: d.getUTCMinutes() };
}
const day = (iso: string, t: Tenant) => { const x = local(iso, t); return `${MONTHS[x.m]} ${x.d}`; };
const stamp = (iso: string, t: Tenant) => {
  const x = local(iso, t);
  return `${MONTHS[x.m]} ${x.d}, ${x.y}, ${x.h % 12 || 12}:${String(x.min).padStart(2, "0")} ${x.h < 12 ? "AM" : "PM"} ${t.timezone_label}`;
};
const dateOnly = (s: string) => { const [y, m, d] = s.split("-").map(Number); return `${MONTHS[m - 1]} ${d}, ${y}`; };

function greeting(t: Tenant) {
  const h = local(new Date().toISOString(), t).h;
  return h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
}

export default function Dashboard({ tenant }: { tenant: Tenant }) {
  const { data: auth, status } = useSession();
  const loggedIn = Boolean(auth?.loggedIn);
  const [data, setData] = useState<{ accounts: Account[]; txs: Tx[]; loans: Loan[] } | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    if (!loggedIn) return;
    const get = (r: string) => fetch(`/api/me/${r}`, { cache: "no-store" }).then((x) => {
      if (!x.ok) throw new Error(String(x.status));
      return x.json();
    });
    Promise.all([get("balances"), get("transactions?limit=10"), get("loans")])
      .then(([b, t, l]) => setData({ accounts: b.accounts, txs: t.transactions, loans: l.loans }))
      .catch(() => setError(true));
  }, [loggedIn]);

  if (status === "loading") return <div className="mx-auto max-w-6xl px-4 py-16 text-ink/50">Loading…</div>;

  if (!loggedIn) {
    return (
      <div className="mx-auto grid max-w-6xl place-items-center px-4 py-20">
        <div className="w-full max-w-md rounded-3xl bg-white p-8 text-center shadow-sm ring-1 ring-black/5">
          <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-brand text-brand-contrast"><LockIcon className="h-7 w-7" /></span>
          <h1 className="mt-5 text-2xl font-bold tracking-tight">Online banking</h1>
          <p className="mt-2 text-sm leading-relaxed text-ink/60">
            Log in to see your accounts, recent transactions and loans — and ask the assistant about them.
          </p>
          <button
            onClick={() => signIn("keycloak", { callbackUrl: "/dashboard" })}
            className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-brand px-5 py-3 font-semibold text-brand-contrast transition hover:brightness-110"
          >
            <LockIcon className="h-4 w-4" /> Log in to online banking
          </button>
          <p className="mt-4 text-xs text-ink/45">Demo: use one of the test customers (e.g. maria).</p>
        </div>
      </div>
    );
  }

  const accounts = data?.accounts ?? [];
  const total = accounts.reduce((s, a) => s + Number(a.current_balance), 0);
  const productOf = (id: string) => accounts.find((a) => a.account_id === id)?.product_name ?? "Account";
  const asOf = accounts[0]?.as_of;

  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      {/* Welcome */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm text-ink/55">{greeting(tenant)},</p>
          <h1 className="text-3xl font-bold tracking-tight">{auth?.user?.name}</h1>
        </div>
        <button
          onClick={() => window.dispatchEvent(new Event(OPEN_CHAT_EVENT))}
          className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-brand shadow-sm ring-1 ring-brand/20 transition hover:bg-brand hover:text-brand-contrast"
        >
          <ChatIcon className="h-4 w-4" /> Ask about your accounts
        </button>
      </div>

      {error && (
        <div className="mt-6 rounded-xl bg-red-50 p-4 text-sm text-red-800 ring-1 ring-red-200">
          We couldn’t load your accounts right now. Please refresh, or log in again if your session expired.
        </div>
      )}

      {/* Total + accounts */}
      <section className="mt-6 grid gap-4 lg:grid-cols-3">
        <div className="relative overflow-hidden rounded-3xl bg-brand p-6 text-brand-contrast shadow-lg shadow-brand/20">
          <div className="pointer-events-none absolute -right-10 -top-10 h-40 w-40 rounded-full bg-accent/25 blur-2xl" />
          <p className="relative text-sm text-white/70">Total deposits</p>
          <p className="relative mt-2 text-3xl font-bold tracking-tight">{data ? peso(total) : "—"}</p>
          <p className="relative mt-6 text-xs text-white/60">{asOf ? `As of ${stamp(asOf, tenant)}` : " "}</p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:col-span-2">
          {(data ? accounts : [null, null]).map((a, i) =>
            a ? (
              <div key={a.account_id} className="min-w-0 rounded-3xl bg-white p-5 shadow-sm ring-1 ring-black/5">
                <div className="flex items-center gap-3">
                  <span className="grid h-10 w-10 place-items-center rounded-xl bg-brand/5 text-brand">
                    {a.type === "checking" ? <CardIcon className="h-5 w-5" /> : <PiggyIcon className="h-5 w-5" />}
                  </span>
                  <div>
                    <div className="font-semibold">{a.product_name}</div>
                    <div className="text-xs text-ink/50">•••• {a.number_last4}</div>
                  </div>
                </div>
                <div className="mt-4 text-2xl font-bold tracking-tight">{peso(a.current_balance)}</div>
                <div className="mt-0.5 text-xs text-ink/50">
                  {a.available_balance !== a.current_balance ? `Available ${peso(a.available_balance)}` : "Available balance"}
                </div>
              </div>
            ) : (
              <div key={i} className="h-36 animate-pulse rounded-3xl bg-white ring-1 ring-black/5" />
            ),
          )}
        </div>
      </section>

      <section className="mt-6 grid gap-6 lg:grid-cols-3">
        {/* Transactions */}
        <div className="min-w-0 rounded-3xl bg-white p-6 shadow-sm ring-1 ring-black/5 lg:col-span-2">
          <h2 className="font-semibold">Recent transactions</h2>
          <ul className="mt-3 divide-y divide-black/5">
            {(data?.txs ?? []).map((t, i) => {
              const credit = Number(t.amount) >= 0;
              return (
                <li key={i} className="flex items-center gap-4 py-3 text-sm">
                  <span className="w-14 shrink-0 text-xs text-ink/50">{day(t.posted_at, tenant)}</span>
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-medium">{t.description}</div>
                    <div className="text-xs text-ink/45">{productOf(t.account_id)} •••• {t.number_last4}</div>
                  </div>
                  <span className={`shrink-0 font-semibold tabular-nums ${credit ? "text-emerald-700" : "text-ink"}`}>
                    {credit ? "+" : "−"}{peso(Math.abs(Number(t.amount)))}
                  </span>
                </li>
              );
            })}
            {data && data.txs.length === 0 && <li className="py-6 text-sm text-ink/50">No recent transactions.</li>}
            {!data && !error && <li className="py-6 text-sm text-ink/40">Loading…</li>}
          </ul>
        </div>

        {/* Loans */}
        <div className="min-w-0 rounded-3xl bg-white p-6 shadow-sm ring-1 ring-black/5">
          <h2 className="font-semibold">Loans</h2>
          <div className="mt-3 space-y-3">
            {(data?.loans ?? []).map((l) => (
              <div key={l.loan_id} className="rounded-2xl bg-surface p-4">
                <div className="flex items-center gap-2">
                  <HomeIcon className="h-4 w-4 text-brand" />
                  <span className="font-medium">{LOAN_NAMES[l.type] ?? l.type}</span>
                  <span className={`ml-auto rounded-full px-2 py-0.5 text-[11px] font-semibold ${l.status === "past_due" ? "bg-red-100 text-red-700" : "bg-emerald-100 text-emerald-700"}`}>
                    {l.status === "past_due" ? "Past due" : "Current"}
                  </span>
                </div>
                <div className="mt-2 text-xs text-ink/50">Outstanding balance · •••• {l.number_last4}</div>
                <div className="text-xl font-bold tracking-tight">{peso(l.outstanding_balance)}</div>
                {l.next_due_date && l.next_due_amount && (
                  <div className="mt-2 text-xs text-ink/60">
                    Next payment <span className="font-semibold text-ink">{peso(l.next_due_amount)}</span> due {dateOnly(l.next_due_date)}
                  </div>
                )}
              </div>
            ))}
            {data && data.loans.length === 0 && <p className="text-sm text-ink/50">No loans.</p>}
          </div>
        </div>
      </section>
    </div>
  );
}
