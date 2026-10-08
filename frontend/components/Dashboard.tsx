"use client";

import { signIn, useSession } from "next-auth/react";
import { useEffect, useState } from "react";
import { ChatIcon, InfoIcon, LockIcon } from "./Icons";
import { openChat } from "./OpenChatButton";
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

  if (status === "loading") return <div className="mx-auto max-w-6xl px-4 py-16 text-muted-foreground">Loading…</div>;

  if (!loggedIn) {
    return (
      <div className="mx-auto grid max-w-6xl place-items-center px-4 py-16">
        <div className="w-full max-w-md rounded-[var(--radius-panel)] border border-border border-t-[3px] border-t-primary bg-white p-8">
          <div className="flex items-center gap-3">
            <LockIcon className="h-6 w-6 text-primary" />
            <h1 className="text-2xl font-bold">Online banking</h1>
          </div>
          <p className="mt-3 leading-relaxed text-muted-foreground">
            Log in to see your accounts, recent transactions and loans, and ask the assistant about them.
          </p>
          <button
            onClick={() => signIn("keycloak", { callbackUrl: "/dashboard" })}
            className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-[4px] bg-primary px-5 py-3 font-semibold text-primary-foreground hover:bg-primary/90"
          >
            <LockIcon className="h-4 w-4" /> Log in to online banking
          </button>
          <p className="mt-4 flex gap-2 border-t border-border pt-4 text-[13px] text-muted-foreground">
            <InfoIcon className="mt-px h-4 w-4 shrink-0" />Demo: use one of the test customers (e.g. maria).
          </p>
        </div>
      </div>
    );
  }

  const accounts = data?.accounts ?? [];
  const loans = data?.loans ?? [];
  const total = accounts.reduce((s, a) => s + Number(a.current_balance), 0);
  const owed = loans.reduce((s, l) => s + Number(l.outstanding_balance), 0);
  const next = loans
    .filter((l) => l.next_due_date && l.next_due_amount)
    .sort((a, b) => (a.next_due_date! < b.next_due_date! ? -1 : 1))[0];
  const productOf = (id: string) => accounts.find((a) => a.account_id === id)?.product_name ?? "Account";
  const asOf = accounts[0]?.as_of;
  const th = "px-4 py-2.5 text-[13px] font-semibold uppercase tracking-wide text-foreground";

  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      {/* Welcome */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-5">
        <div>
          <h1 className="text-2xl font-bold sm:text-3xl">{greeting(tenant)}, {auth?.user?.name}</h1>
          <p className="num mt-1 text-sm text-muted-foreground">{asOf ? `Balances as of ${stamp(asOf, tenant)}` : "Loading your accounts…"}</p>
        </div>
        <button
          onClick={() => openChat()}
          className="inline-flex items-center gap-2 rounded-[4px] border border-primary/40 bg-white px-4 py-2 text-sm font-semibold text-primary hover:bg-muted"
        >
          <ChatIcon className="h-4 w-4" /> Ask about your accounts
        </button>
      </div>

      {error && (
        <p role="alert" className="mt-6 border-l-[3px] border-negative bg-white px-4 py-3 text-sm text-negative">
          We couldn’t load your accounts right now. Please refresh, or log in again if your session expired.
        </p>
      )}

      {/* Summary: gap-px over a border-coloured background draws the dividers */}
      <section aria-label="Summary" className="mt-6 grid gap-px overflow-hidden rounded-[var(--radius-panel)] border border-border bg-border sm:grid-cols-3">
        <div className="bg-white px-5 py-4">
          <p className="text-[13px] font-semibold uppercase tracking-wide text-muted-foreground">Total deposits</p>
          <p className="num mt-1 text-2xl font-bold text-primary">{data ? peso(total) : "—"}</p>
        </div>
        <div className="bg-white px-5 py-4">
          <p className="text-[13px] font-semibold uppercase tracking-wide text-muted-foreground">Loan balance</p>
          <p className="num mt-1 text-2xl font-bold">{data ? peso(owed) : "—"}</p>
        </div>
        <div className="bg-white px-5 py-4">
          <p className="text-[13px] font-semibold uppercase tracking-wide text-muted-foreground">Next loan payment</p>
          <p className="num mt-1 text-2xl font-bold">{next ? peso(next.next_due_amount!) : "—"}</p>
          {next && <p className="num text-[13px] text-muted-foreground">Due {dateOnly(next.next_due_date!)}</p>}
        </div>
      </section>

      {/* Deposit accounts */}
      <section aria-labelledby="acc-h" className="mt-6 rounded-[var(--radius-panel)] border border-border bg-white">
        <h2 id="acc-h" className="border-b border-border px-5 py-3 text-lg font-semibold">Deposit accounts</h2>
        <div className="overflow-x-auto">
          <table className="num w-full min-w-[34rem] border-collapse text-left text-[15px]">
            <thead className="border-b-2 border-primary bg-muted">
              <tr>
                <th scope="col" className={th}>Account</th>
                <th scope="col" className={th}>Number</th>
                <th scope="col" className={`${th} text-right`}>Available</th>
                <th scope="col" className={`${th} text-right`}>Current</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {accounts.map((a) => (
                <tr key={a.account_id}>
                  <td className="px-4 py-3 font-semibold">{a.product_name}</td>
                  <td className="px-4 py-3 text-muted-foreground">•••• {a.number_last4}</td>
                  <td className="px-4 py-3 text-right">{peso(a.available_balance)}</td>
                  <td className="px-4 py-3 text-right font-semibold">{peso(a.current_balance)}</td>
                </tr>
              ))}
              {!data && !error && <tr><td colSpan={4} className="px-4 py-5 text-muted-foreground">Loading…</td></tr>}
            </tbody>
          </table>
        </div>
      </section>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        {/* Transactions */}
        <section aria-labelledby="tx-h" className="min-w-0 rounded-[var(--radius-panel)] border border-border bg-white lg:col-span-2">
          <h2 id="tx-h" className="border-b border-border px-5 py-3 text-lg font-semibold">Recent transactions</h2>
          <div className="overflow-x-auto">
            <table className="num w-full min-w-[34rem] border-collapse text-left text-[15px]">
              <thead className="border-b-2 border-primary bg-muted">
                <tr>
                  <th scope="col" className={th}>Date</th>
                  <th scope="col" className={th}>Description</th>
                  <th scope="col" className={th}>Account</th>
                  <th scope="col" className={`${th} text-right`}>Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {(data?.txs ?? []).map((t, i) => {
                  const credit = Number(t.amount) >= 0;
                  return (
                    <tr key={i}>
                      <td className="whitespace-nowrap px-4 py-3 text-muted-foreground">{day(t.posted_at, tenant)}</td>
                      <td className="px-4 py-3">{t.description}</td>
                      <td className="whitespace-nowrap px-4 py-3 text-[13px] text-muted-foreground">{productOf(t.account_id)} •••• {t.number_last4}</td>
                      <td className={`whitespace-nowrap px-4 py-3 text-right font-semibold ${credit ? "text-positive" : "text-foreground"}`}>
                        {credit ? "+" : "−"}{peso(Math.abs(Number(t.amount)))}
                      </td>
                    </tr>
                  );
                })}
                {data && data.txs.length === 0 && <tr><td colSpan={4} className="px-4 py-5 text-muted-foreground">No recent transactions.</td></tr>}
                {!data && !error && <tr><td colSpan={4} className="px-4 py-5 text-muted-foreground">Loading…</td></tr>}
              </tbody>
            </table>
          </div>
        </section>

        {/* Loans */}
        <section aria-labelledby="loan-h" className="min-w-0 rounded-[var(--radius-panel)] border border-border bg-white">
          <h2 id="loan-h" className="border-b border-border px-5 py-3 text-lg font-semibold">Loans</h2>
          <ul className="divide-y divide-border">
            {loans.map((l) => (
              <li key={l.loan_id} className="px-5 py-4">
                <div className="flex items-center gap-2">
                  <span className="font-semibold">{LOAN_NAMES[l.type] ?? l.type}</span>
                  <span className={`ml-auto rounded-[3px] border px-1.5 py-px text-[12px] font-semibold uppercase tracking-wide ${l.status === "past_due" ? "border-negative/40 bg-negative/5 text-negative" : "border-positive/40 bg-positive/5 text-positive"}`}>
                    {l.status === "past_due" ? "Past due" : "Current"}
                  </span>
                </div>
                <div className="num mt-0.5 text-[13px] text-muted-foreground">•••• {l.number_last4}</div>
                <dl className="num mt-3 grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
                  <dt className="text-muted-foreground">Outstanding</dt>
                  <dd className="text-right font-semibold">{peso(l.outstanding_balance)}</dd>
                  {l.next_due_date && l.next_due_amount && (
                    <>
                      <dt className="text-muted-foreground">Next payment</dt>
                      <dd className="text-right font-semibold">{peso(l.next_due_amount)}</dd>
                      <dt className="text-muted-foreground">Due date</dt>
                      <dd className={`text-right ${l.status === "past_due" ? "font-semibold text-negative" : ""}`}>{dateOnly(l.next_due_date)}</dd>
                    </>
                  )}
                </dl>
              </li>
            ))}
            {data && loans.length === 0 && <li className="px-5 py-5 text-sm text-muted-foreground">No loans.</li>}
            {!data && !error && <li className="px-5 py-5 text-sm text-muted-foreground">Loading…</li>}
          </ul>
        </section>
      </div>
    </div>
  );
}
