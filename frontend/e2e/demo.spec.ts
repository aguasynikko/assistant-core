import { expect, test, type Page } from "@playwright/test";
import { expectReadable, WIDTHS } from "./checks";

// Checkpoint 4 scenarios in one conversation, in order. The two FAQ questions and one personal reply (ADR 0001) are worded
// by the LLM (the limit is 3 per run); the rest are fixed templates or the retrieval fallback,
// which cost router calls only.

const PRESENTER = { username: "maria", password: "Demo-Bank-2026!" }; // keycloak/realm-export.json
const ANSWER = { timeout: 60_000 };

test.describe.configure({ mode: "serial" });

let page: Page;
test.beforeAll(async ({ browser }) => {
  page = await browser.newPage();
  await page.goto("/");
  // The launcher is the Sheet trigger: Announcements that ask the Assistant share its accessible name,
  // and before the widget hydrates `.last()` would click one (sending its question).
  await page.locator('[data-slot="sheet-trigger"]').and(page.getByRole("button", { name: /virtual assistant/i })).click();
});
test.afterAll(async () => page.close());

async function ask(question: string) {
  const input = page.getByLabel("Your question");
  await input.fill(question);
  const send = page.getByRole("button", { name: "Send" });
  await expect(send).toBeEnabled(ANSWER); // disabled while the previous answer streams
  await send.click();
}

// The newest assistant message, once it has stopped streaming. Each message is an article
// labelled "<bank> Assistant" (the customer's are labelled "You").
async function lastAnswer() {
  await expect(page.getByLabel("Typing")).toHaveCount(0, ANSWER);
  return page.getByRole("dialog").getByRole("article", { name: /Assistant$/ }).last();
}

test("out-of-scope question gets a polite decline", async () => {
  await ask("How do I cook chicken adobo?");
  await expect(await lastAnswer()).toContainText("outside what I can help with", ANSWER);
});

test("unanswerable question offers an agent", async () => {
  await ask("What is the annual fee of your credit card?");
  await expect((await lastAnswer()).getByText("Talk to an agent")).toBeVisible(ANSWER);
});

test("English FAQ is answered with a source", async () => {
  await ask("What are the requirements for a housing loan?");
  const chat = await lastAnswer();
  await expect(chat.getByText(/^Sources?$/)).toBeVisible(ANSWER);
  await expect(chat.getByRole("link", { name: "Housing Loan" }).first()).toBeVisible();
  await expect(chat.getByText(/Effective [A-Z][a-z]+ \d{1,2}, \d{4}/).first()).toBeVisible();
  await expect(chat).not.toContainText(/undefined|NaN/);
});

test("Filipino FAQ is answered", async () => {
  await ask("Magkano ang maintaining balance ng Regular Savings?");
  await expect(await lastAnswer()).toContainText("2,000", ANSWER);
});

test("balance asks for login, then the question is resent and answered", async () => {
  await ask("What's my savings balance?");
  await (await lastAnswer()).getByRole("button", { name: "Log in securely" }).click(ANSWER);

  await page.locator("#username").fill(PRESENTER.username);
  await page.locator("#password").fill(PRESENTER.password);
  await page.locator("#kc-login").click();

  // Back on the site: the widget reopens by itself and resends the pending question.
  const chat = page.getByRole("dialog");
  await expect(chat.getByText(/Secure session/)).toBeVisible(ANSWER);
  await expect(chat).toContainText("Here are your account balances", ANSWER);
  const answer = await lastAnswer();
  await expect(answer).toContainText("••••6781");
  await expect(answer).not.toContainText(/\d{4}-\d{4}-\d{4}/); // never a full account number
});

test("transactions", async () => {
  await ask("Show my last 5 transactions");
  await expect(await lastAnswer()).toContainText(/Here are your last \d+ transactions/, ANSWER);
});

test("loan status", async () => {
  await ask("What's the status of my housing loan?");
  const chat = await lastAnswer();
  await expect(chat).toContainText("Here is your loan status", ANSWER);
  await expect(chat).toContainText("••••3341");
});

test("online banking is readable at every width", async () => {
  await page.goto("/dashboard");
  await expect(page.getByRole("heading", { name: "Deposit accounts" })).toBeVisible();
  await expect(page.getByText("••••").first()).toBeVisible();
  for (const width of WIDTHS) await expectReadable(page, width);
});

test("logout clears the session and the chat", async () => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.getByRole("button", { name: /Maria/ }).click();
  await page.getByRole("menuitem", { name: "Log out" }).click();
  await page.waitForURL("/"); // via the Keycloak logout page, back to the site

  await expect(page.getByRole("button", { name: "Log in" })).toBeVisible();
  // The widget starts a fresh, empty conversation; the old one (with account figures) is gone.
  const stored = await page.evaluate(() => JSON.parse(sessionStorage.getItem("assistant-chat") ?? "{}"));
  expect(stored.messages ?? []).toEqual([]);
  await page.goto("/dashboard");
  await expect(page.getByRole("button", { name: "Log in to online banking" })).toBeVisible();
});
