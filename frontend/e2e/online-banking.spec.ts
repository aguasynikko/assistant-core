import { expect, test, type Page } from "@playwright/test";
import { expectReadable } from "./checks";

// Logged-in online banking with a stubbed session and synthetic account data: no Keycloak, no
// account-service, no LLM. Runs on any port. The real login is covered by demo.spec.ts.

const AS_OF = "2026-09-30T00:00:00Z"; // 8:00 AM PHT
const DATA = {
  balances: {
    accounts: [
      { account_id: "a1", type: "savings", product_name: "Regular Savings", number_last4: "6781", current_balance: "48340.75", available_balance: "48340.75", currency: "PHP", as_of: AS_OF },
      { account_id: "a2", type: "checking", product_name: "Checking Account", number_last4: "1234", current_balance: "12000.00", available_balance: "11500.00", currency: "PHP", as_of: AS_OF },
    ],
  },
  transactions: {
    transactions: [
      { account_id: "a1", number_last4: "6781", posted_at: "2026-09-29T02:00:00Z", description: "Payroll credit", amount: "25000.00" },
      { account_id: "a1", number_last4: "6781", posted_at: "2026-09-28T02:00:00Z", description: "Electric bill", amount: "-3200.50" },
    ],
  },
  loans: {
    loans: [
      { loan_id: "l1", type: "auto", number_last4: "3341", principal: "800000", outstanding_balance: "512000.00", next_due_date: "2026-09-15", next_due_amount: "18500.00", status: "past_due", as_of: AS_OF },
      { loan_id: "l2", type: "housing", number_last4: "9902", principal: "2500000", outstanding_balance: "2100000.00", next_due_date: "2026-10-15", next_due_amount: "21000.00", status: "current", as_of: AS_OF },
    ],
  },
};

async function loggedIn(page: Page, me: (resource: string) => { status: number; body: unknown } = (r) => ({ status: 200, body: DATA[r as keyof typeof DATA] })) {
  await page.route("**/api/auth/session", (route) =>
    route.fulfill({ json: { user: { name: "Test Customer" }, loggedIn: true, ownerKey: "test-user", expires: "2099-01-01T00:00:00.000Z" } }));
  await page.route("**/api/me/**", (route) => {
    const resource = new URL(route.request().url()).pathname.split("/").pop()!;
    const { status, body } = me(resource);
    return route.fulfill({ status, json: body });
  });
  // Never reach the real chat API from these checks.
  await page.route("**/api/chat", (route) => route.abort());
}

test("wide screens: the In-app assistant is docked beside the accounts, no launcher", async ({ page }) => {
  await loggedIn(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/dashboard");
  const dock = page.getByRole("complementary", { name: /assistant/i });
  await expect(dock).toBeVisible();
  await expect(dock.getByLabel("Your question")).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);

  const accounts = await page.getByRole("region", { name: "Deposit accounts" }).boundingBox();
  const side = await dock.boundingBox();
  expect(side!.x, "assistant sits to the right of the accounts").toBeGreaterThanOrEqual(accounts!.x + accounts!.width);
  expect(side!.y, "assistant starts level with the accounts").toBeLessThan(accounts!.y + accounts!.height);
  // About a 65/35 split: the banking canvas is the larger part, the assistant a full-height wing beside it.
  const share = side!.width / (accounts!.width + side!.width);
  expect(share, "assistant takes about a third of the width").toBeGreaterThan(0.28);
  expect(share).toBeLessThan(0.4);
  // No floating launcher competing with the docked assistant.
  await expect(page.getByRole("button", { name: /virtual assistant/i })).toHaveCount(await page.locator("main").getByRole("button", { name: /virtual assistant/i }).count());
});

test("narrower screens: the assistant opens from a bottom bar (phones) or a corner pill (tablets), not below the loans", async ({ page }) => {
  await loggedIn(page);
  for (const width of [375, 768]) {
    await page.setViewportSize({ width, height: 740 });
    await page.goto("/dashboard");
    await expect(page.getByRole("complementary", { name: /assistant/i })).toHaveCount(0);
    const bar = page.getByRole("button", { name: /virtual assistant/i });
    await expect(bar).toBeVisible();
    const box = await bar.boundingBox();
    expect(box!.y + box!.height, "it sits at the bottom of the screen").toBeGreaterThanOrEqual(740 - 32);
    if (width === 375) expect(box!.width, "a bar spanning the phone").toBeGreaterThanOrEqual(width - 1);
    else expect(box!.width, "a pill, not a bar").toBeLessThan(width / 2);
    await bar.click();
    await expect(page.getByRole("dialog").getByLabel("Your question")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
  }
  await page.setViewportSize({ width: 375, height: 740 });
  await page.goto("/dashboard");
  // Tables fit the phone: no sideways scrolling, masked numbers and current balances still shown.
  const scrolling = await page.locator("main table").evaluateAll((ts) => ts.filter((t) => t.parentElement!.scrollWidth > t.parentElement!.clientWidth).length);
  expect(scrolling, "tables scroll sideways at 375px").toBe(0);
  await expect(page.getByRole("region", { name: "Deposit accounts" }).getByText("•••• 6781").filter({ visible: true })).toBeVisible();
  await expect(page.getByRole("region", { name: "Deposit accounts" }).getByText("PHP 48,340.75").filter({ visible: true }).first()).toBeVisible();
  await expectReadable(page, 375);
  await expectReadable(page, 768);
});

test("accounts, transactions and loans are tables with masked numbers and an 'as of' time", async ({ page }) => {
  await loggedIn(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/dashboard");
  await expect(page.getByText("Balances as of Sep 30, 2026, 8:00 AM PHT")).toBeVisible();

  const accounts = page.getByRole("region", { name: "Deposit accounts" }).getByRole("table");
  await expect(accounts.getByRole("columnheader")).toHaveText(["Account", "Number", "Available", "Current"]);
  await expect(accounts.getByRole("row", { name: /Regular Savings/ })).toContainText("•••• 6781");
  await expect(accounts.getByRole("row", { name: /Regular Savings/ })).toContainText("PHP 48,340.75");

  const txs = page.getByRole("region", { name: "Recent transactions" }).getByRole("table");
  await expect(txs.getByRole("row", { name: /Electric bill/ })).toContainText("−PHP 3,200.50");
  await expect(txs.getByRole("row", { name: /Payroll credit/ })).toContainText("+PHP 25,000.00");

  const loans = page.getByRole("region", { name: "Loans" });
  await expect(loans.getByText("Past due", { exact: true })).toBeVisible();
  await expect(loans.getByText("Current", { exact: true })).toBeVisible();
  // Nothing on the page shows a full account number.
  await expect(page.locator("main")).not.toContainText(/\d{4}[- ]?\d{4}[- ]?\d{4}/);
});

test("a past-due loan shows an alert with next steps and a link to the repayment help", async ({ page }) => {
  await loggedIn(page);
  await page.goto("/dashboard");
  const alert = page.locator("main").getByRole("alert").filter({ hasText: /past due/i });
  await expect(alert).toContainText("Auto Loan");
  await expect(alert).toContainText("PHP 18,500.00");
  await expect(alert).toContainText("Sep 15, 2026");
  await expect(alert).toContainText(/\(02\) 8888-0000|call/i);
  const link = alert.getByRole("link", { name: /how to pay/i });
  await expect(link).toHaveAttribute("href", /^\/(products|help)\/auto-loan#repayment/);
  // The summary marks the late payment as past due beside its date, and leaves its amount to the alert.
  const summary = page.getByRole("region", { name: "Summary" });
  await expect(summary).toContainText("Past due");
  await expect(summary).toContainText("Sep 15, 2026");
  await expect(summary).not.toContainText("18,500");
});

test("no alert when every loan is current", async ({ page }) => {
  await loggedIn(page, (r) => ({ status: 200, body: r === "loans" ? { loans: [DATA.loans.loans[1]] } : DATA[r as keyof typeof DATA] }));
  await page.goto("/dashboard");
  await expect(page.getByRole("region", { name: "Loans" }).getByText("Current", { exact: true })).toBeVisible();
  await expect(page.locator("main").getByRole("alert")).toHaveCount(0);
});

test("an error tells the customer what to try next, and Retry loads the accounts", async ({ page }) => {
  let fail = true;
  await loggedIn(page, (r) => (fail ? { status: 502, body: { error: "unavailable" } } : { status: 200, body: DATA[r as keyof typeof DATA] }));
  await page.goto("/dashboard");
  const alert = page.locator("main").getByRole("alert");
  await expect(alert).toContainText(/couldn.t load/i);
  await expect(alert).toContainText("(02) 8888-0000");
  fail = false;
  await alert.getByRole("button", { name: "Try again" }).click();
  await expect(page.locator("main").getByRole("alert")).toHaveCount(1); // only the past-due alert remains
  await expect(page.getByRole("region", { name: "Deposit accounts" }).getByText("•••• 6781").filter({ visible: true })).toBeVisible();
});

test("an expired session asks the customer to log in again", async ({ page }) => {
  await loggedIn(page, () => ({ status: 401, body: { error: "login required" } }));
  await page.goto("/dashboard");
  const alert = page.locator("main").getByRole("alert");
  await expect(alert).toContainText(/session/i);
  await expect(alert.getByRole("button", { name: "Log in again" })).toBeVisible();
});

test("the summary marks a late payment past due beside its date, and more transactions on request", async ({ page }) => {
  await loggedIn(page);
  const row = (i: number) => ({ account_id: "a1", number_last4: "6781", posted_at: `2026-09-${String(28 - i).padStart(2, "0")}T02:00:00Z`, description: `Transfer ${i + 1}`, amount: "-100.00" });
  // The first page holds ten rows (so "Show more" is offered); the longer list holds twelve.
  await page.route("**/api/me/transactions?limit=10", (route) => route.fulfill({ json: { transactions: Array.from({ length: 10 }, (_, i) => row(i)) } }));
  await page.route("**/api/me/transactions?limit=50", (route) => route.fulfill({ json: { transactions: Array.from({ length: 12 }, (_, i) => row(i)) } }));
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/dashboard");

  const txs = page.getByRole("region", { name: "Recent transactions" });
  await expect(txs.getByRole("row")).toHaveCount(11); // header and ten rows
  await txs.getByRole("button", { name: "Show more transactions" }).click();
  await expect(txs.getByRole("row")).toHaveCount(13); // header and twelve rows

  // A late payment is marked past due right beside its date, in ink rather than red; its amount is said once, in the alert.
  const summary = page.getByRole("region", { name: "Summary" });
  const label = summary.getByText("Next payment", { exact: true });
  await expect(label).toBeVisible();
  await expect(label).not.toHaveClass(/text-negative/);
  await expect(summary.getByText("Sep 15, 2026", { exact: true })).toBeVisible();
  await expect(summary.getByText("Past due", { exact: true })).toBeVisible();
  await expect(summary.getByText("Amount in the alert above")).toBeVisible();
  await expect(summary).not.toContainText("18,500");
});

test("the currency code beside each figure is at least 11 px", async ({ page }) => {
  await loggedIn(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/dashboard");
  await expect(page.getByText("Regular Savings").first()).toBeVisible(); // figures are drawn once the data arrives
  const sizes = await page.locator("span", { hasText: /^PHP$/ }).evaluateAll((els) => els.map((el) => parseFloat(getComputedStyle(el).fontSize)));
  expect(sizes.length, "currency codes on the page").toBeGreaterThan(0);
  for (const size of sizes) expect(size).toBeGreaterThanOrEqual(11);
});

test("phones: the deposit accounts show each balance available to spend under the account name", async ({ page }) => {
  await loggedIn(page);
  await page.setViewportSize({ width: 375, height: 740 });
  await page.goto("/dashboard");
  const accounts = page.getByRole("region", { name: "Deposit accounts" });
  await expect(accounts.getByText("Regular Savings")).toBeVisible();
  const available = accounts.locator("span", { hasText: /^Available/ }).first();
  await expect(available).toBeVisible();
  await expect(available).toContainText("48,340.75");
});

test("phones: the first screen shows an account row, and the hotline in the alert is a tap-to-call link", async ({ page }) => {
  await loggedIn(page);
  await page.setViewportSize({ width: 375, height: 800 });
  await page.goto("/dashboard");
  const row = page.getByRole("region", { name: "Deposit accounts" }).getByText("Regular Savings");
  await expect(row).toBeVisible();
  const box = await row.boundingBox();
  expect(box!.y + box!.height, "the first account row is on the first screen, above the bottom bar").toBeLessThan(800 - 56);
  const call = page.locator("main").getByRole("alert").filter({ hasText: /past due/i }).getByRole("link", { name: "(02) 8888-0000" });
  await expect(call).toHaveAttribute("href", "tel:0288880000");
  expect((await call.boundingBox())!.height, "the number stays on one line").toBeLessThan(30);
});

test("wide screens: the docked assistant fits the screen below the header, and a suggestion does not scroll the page", async ({ page }) => {
  await loggedIn(page);
  for (const height of [720, 900]) {
    await page.setViewportSize({ width: 1440, height });
    await page.goto("/dashboard");
    const dock = page.getByRole("complementary", { name: /assistant/i });
    const input = dock.getByLabel("Your question");
    await expect(input).toBeVisible();
    const box = await input.boundingBox();
    expect(box!.y + box!.height, `the input is on the first screen at ${height}px`).toBeLessThanOrEqual(height);
    const header = await page.locator("header").first().boundingBox();
    expect((await dock.boundingBox())!.y, "the dock starts below the sticky header").toBeGreaterThanOrEqual(header!.y + header!.height);
    await dock.locator("button", { hasText: "?" }).first().click();
    await expect(input).not.toHaveValue("");
    expect(await page.evaluate(() => window.scrollY), "a suggestion does not move the page").toBe(0);
  }
});

test("wide screens: the docked assistant can be hidden, the accounts take the width, and it can be docked again", async ({ page }) => {
  await loggedIn(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/dashboard");
  const dock = page.getByRole("complementary", { name: /assistant/i });
  const accounts = page.getByRole("region", { name: "Deposit accounts" });
  const narrow = (await accounts.boundingBox())!.width;
  await dock.getByRole("button", { name: "Hide the assistant" }).click();
  await expect(dock).toHaveCount(0);
  expect((await accounts.boundingBox())!.width, "accounts use the freed width").toBeGreaterThan(narrow * 1.3);
  await page.getByRole("button", { name: "Ask the virtual assistant" }).click(); // the launcher tab comes back
  await page.getByRole("dialog").getByRole("button", { name: /Dock the assistant/ }).click();
  await expect(dock).toBeVisible();
});

test("a failed load shows the error alone, with no empty tables", async ({ page }) => {
  await loggedIn(page, () => ({ status: 502, body: { error: "unavailable" } }));
  await page.goto("/dashboard");
  await expect(page.locator("main").getByRole("alert")).toContainText(/couldn.t load/i);
  await expect(page.getByRole("region", { name: "Deposit accounts" })).toBeHidden();
  await expect(page.getByRole("region", { name: "Summary" })).toBeHidden();
});
