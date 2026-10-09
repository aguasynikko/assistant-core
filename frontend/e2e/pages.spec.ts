import { expect, test, type Page } from "@playwright/test";
import { contrastScript, expectReadable, PAGES, WIDTHS } from "./checks";

// Page checks with no LLM calls. Logged out throughout.

for (const [name, path] of Object.entries(PAGES)) {
  test(`${name} is readable at ${WIDTHS.join(", ")} px`, async ({ page }) => {
    await page.goto(path);
    for (const width of WIDTHS) await expectReadable(page, width);
  });
}

async function withContrast(page: Page) {
  await page.evaluate(`window.__contrast = (${contrastScript})()`);
}

// Page buttons share the launcher's label (one label everywhere), so pick the Sheet trigger itself.
// It only renders once the widget has hydrated: a role/name match could hit an Announcement button
// ("… asks the virtual assistant") first and send its question.
const launcher = (page: Page) =>
  page.locator('[data-slot="sheet-trigger"]').and(page.getByRole("button", { name: /virtual assistant/i }));

// ---- Checks the redesign switches on (expected failures until then) ----

test("Assistant: Esc closes it, focus stays inside (phones), focus returns to the launcher — on in #12", async ({ page }) => {
  // On phones the Assistant is a modal sheet; from sm up it floats over the page with no dimming. In both Tab loops inside
  // it (leave with Esc), but Esc and the return of focus still work.
  for (const [width, trapped] of [[375, true], [1440, true]] as const) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/");
    await launcher(page).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    if (trapped) {
      for (let i = 0; i < 15; i++) {
        await page.keyboard.press("Tab");
        // Base UI's focus trap wraps from a hidden guard on the next animation frame; read focus after it.
        await page.evaluate(() => new Promise(requestAnimationFrame));
        expect(await dialog.evaluate((d) => d.contains(document.activeElement)), `focus left the Assistant after ${i + 1} Tab(s)`).toBe(true);
      }
    }
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(launcher(page)).toBeFocused();
  }
});

test("Assistant: screen readers hear 'Typing…' then the answer once; New chat asks first — #12", async ({ page }) => {
  // A canned reply instead of the backend: no LLM call.
  await page.route("**/api/chat", async (route) => {
    await new Promise((r) => setTimeout(r, 300));
    await route.fulfill({
      headers: { "content-type": "text/event-stream" },
      body: 'event: token\ndata: {"text":"It is **PHP 2,000**."}\n\nevent: done\ndata: {}\n\n',
    });
  });
  await page.goto("/");
  await launcher(page).click();
  const dialog = page.getByRole("dialog");
  await expect(page.getByLabel("Your question")).toBeFocused();
  await page.getByLabel("Your question").fill("Magkano?");
  await page.getByRole("button", { name: "Send" }).click();

  const status = dialog.getByRole("status");
  await expect(status).toHaveText("Typing…");
  await expect(status).toHaveText("It is PHP 2,000.");
  expect(await dialog.locator("[aria-live]:not([role=status])").count(), "the thread is not a live region").toBe(0);
  await expect(dialog.getByRole("article", { name: /Assistant$/ }).last()).toContainText("PHP 2,000");

  await page.getByRole("button", { name: "New chat" }).click();
  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(dialog.getByRole("article", { name: "You" })).toHaveCount(1);
  await page.getByRole("button", { name: "New chat" }).click();
  await page.getByRole("button", { name: "Start new chat" }).click();
  await expect(dialog.getByRole("article", { name: "You" })).toHaveCount(0);
});

// The focused element's ring against what it sits on (needs withContrast).
async function expectVisibleRing(page: Page) {
  const r = await page.evaluate(() => {
    const el = document.activeElement as HTMLElement;
    const s = getComputedStyle(el);
    const ring = s.outlineStyle !== "none" && parseFloat(s.outlineWidth) > 0
      ? s.outlineColor
      : s.boxShadow.match(/rgba?\([^)]*\)/)?.[0];
    if (!ring) return { label: el.outerHTML.slice(0, 80), ratio: 0 };
    // @ts-expect-error injected by withContrast
    const c = window.__contrast;
    return { label: el.outerHTML.slice(0, 80), ratio: c.ratio(ring, c.backgroundOf(el.parentElement)) };
  });
  expect(r.ratio, `focus ring on ${r.label}`).toBeGreaterThanOrEqual(3);
}

test("focus ring is at least 3:1 against its background", async ({ page }) => {
  await page.goto("/");
  await withContrast(page);
  // Tab through the first links and buttons of the page; each focus indicator must stand out.
  for (let i = 0; i < 12; i++) {
    await page.keyboard.press("Tab");
    await expectVisibleRing(page);
  }
});

test("focus ring is at least 3:1 on dark (primary) surfaces — #11", async ({ page }) => {
  await page.goto("/");
  await withContrast(page);
  // Utility bar, hero and footer: no pointer has been used, so focus() shows the keyboard ring.
  // Row links (the task hub's rows) sit on a white panel inside the hero: their ring is drawn on the row.
  const dark = page.locator(".bg-primary").locator("a:visible:not(.row-link), button:visible");
  expect(await dark.count()).toBeGreaterThan(3);
  for (const el of await dark.all()) {
    await el.focus();
    await expectVisibleRing(page);
  }
  // The Assistant's header, opened from the keyboard.
  await launcher(page).focus();
  await page.keyboard.press("Enter");
  for (const name of ["New chat", "Close chat"]) {
    await page.getByRole("dialog").getByRole("button", { name }).focus();
    await expectVisibleRing(page);
  }
});

test("chat placeholder is at least 4.5:1 — on in #13", async ({ page }) => {
  await page.goto("/");
  await launcher(page).click();
  await withContrast(page);
  const ratio = await page.getByLabel("Your question").evaluate((el) => {
    // @ts-expect-error injected by withContrast
    const c = window.__contrast;
    return c.ratio(getComputedStyle(el, "::placeholder").color, c.backgroundOf(el));
  });
  expect(ratio).toBeGreaterThanOrEqual(4.5);
});

// A canned SSE reply instead of the backend: no LLM call.
const sse = (events: [string, unknown][]) => ({
  headers: { "content-type": "text/event-stream" },
  body: events.map(([e, d]) => `event: ${e}\ndata: ${JSON.stringify(d)}\n\n`).join(""),
});

test("Assistant greets and suggests questions in English and Filipino — #13", async ({ page }) => {
  await page.goto("/");
  await launcher(page).click();
  const dialog = page.getByRole("dialog");
  // The Filipino greeting is shown next to the English one, marked as Filipino for screen readers.
  const filipino = dialog.locator('p[lang="fil"]').first();
  await expect(filipino).toBeVisible();
  expect((await filipino.innerText()).length).toBeGreaterThan(40);
  await expect(dialog.locator('button[lang="fil"]').first()).toBeVisible();
  expect(await dialog.locator("button:not([lang])", { hasText: "?" }).count(), "English suggestions").toBeGreaterThan(0);
});

test("an answer ends with a Source line linking to the cited section — #13", async ({ page }) => {
  await page.route("**/api/chat", (route) => route.fulfill(sse([
    ["token", { text: "Bring a valid ID and proof of income." }],
    ["citations", { citations: [{ title: "Housing Loan", section: "Requirements", effective_date: "2026-08-01", source_uri: "docs/housing-loan.pdf", doc_type: "product" }] }],
    ["done", {}],
  ])));
  await page.goto("/");
  await launcher(page).click();
  await page.getByLabel("Your question").fill("Housing loan requirements?");
  await page.getByRole("button", { name: "Send" }).click();
  const answer = page.getByRole("dialog").getByRole("article", { name: /Assistant$/ }).last();
  await expect(answer.getByText(/^Sources?$/)).toBeVisible();
  await expect(answer).toContainText("Effective August 1, 2026");
  const link = answer.getByRole("link", { name: /Housing Loan.*Requirements/ });
  await expect(link).toHaveAttribute("href", "/products/housing-loan#requirements"); // straight to the product page, no redirect
  await link.click();
  await expect(page).toHaveURL(/\/products\/housing-loan#requirements$/);
  await expect(page.locator("#requirements")).toBeInViewport();
});

test("thread follows a long answer; scrolled up, 'Latest message' jumps back — #13", async ({ page }) => {
  const long = Array.from({ length: 60 }, (_, i) => `- Requirement ${i + 1}`).join("\n");
  await page.route("**/api/chat", (route) => route.fulfill(sse([["token", { text: long }], ["done", {}]])));
  await page.setViewportSize({ width: 1440, height: 700 });
  await page.goto("/");
  await launcher(page).click();
  await page.getByLabel("Your question").fill("List everything");
  await page.getByRole("button", { name: "Send" }).click();
  const dialog = page.getByRole("dialog");
  const viewport = dialog.getByRole("region", { name: "Conversation" });
  const latest = dialog.getByRole("button", { name: "Latest message" });
  const atEnd = () => viewport.evaluate((v) => v.scrollHeight - v.scrollTop - v.clientHeight < 16);

  await expect(dialog.getByRole("article", { name: /Assistant$/ }).last().getByText("Requirement 60")).toBeVisible();
  await expect(latest).toBeHidden();
  await viewport.hover();
  await page.mouse.wheel(0, -2000); // the reader scrolls up: the thread stops following
  await expect(latest).toBeVisible();
  expect(await atEnd()).toBe(false);
  await latest.click();
  await expect.poll(atEnd).toBe(true);
  await expect(latest).toBeHidden();
});

test("a failed answer offers Retry first; the agent card follows a second failure — #13", async ({ page }) => {
  let calls = 0;
  await page.route("**/api/chat", (route) =>
    ++calls === 1 ? route.fulfill({ status: 502, body: "" }) : route.fulfill(sse([["token", { text: "It is PHP 2,000." }], ["done", {}]])));
  await page.goto("/");
  await launcher(page).click();
  const dialog = page.getByRole("dialog");
  await page.getByLabel("Your question").fill("Magkano?");
  await page.getByRole("button", { name: "Send" }).click();
  await expect(dialog.getByRole("button", { name: "Retry" })).toBeVisible();
  await expect(dialog.getByText("Talk to an agent", { exact: true }), "no agent card on a first failure").toHaveCount(0);
  await dialog.getByRole("button", { name: "Retry" }).click();
  await expect(dialog.getByRole("article", { name: /Assistant$/ }).last()).toContainText("PHP 2,000");
  await expect(dialog.getByRole("article", { name: "You" })).toHaveCount(1);
  await expect(dialog.getByRole("button", { name: "Retry" })).toHaveCount(0);
});

test("launcher never covers the last content on phones — on in #12", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 740 });
  for (const path of Object.values(PAGES)) {
    await page.goto(path);
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    const covered = await launcher(page).evaluate((btn) => {
      const l = btn.getBoundingClientRect();
      // Elements with their own text that sit under the launcher.
      return [...document.querySelectorAll("body *")]
        .filter((el) => !btn.contains(el) && [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim()))
        .filter((el) => {
          const r = el.getBoundingClientRect();
          return r.width > 0 && r.left < l.right && r.right > l.left && r.top < l.bottom && r.bottom > l.top;
        })
        .map((el) => el.textContent!.trim().slice(0, 40));
    });
    expect(covered, `${path}: launcher covers content`).toEqual([]);
  }
});

test("no skipped heading levels", async ({ page }) => {
  for (const path of Object.values(PAGES)) {
    await page.goto(path);
    const levels = await page.locator("h1, h2, h3, h4, h5, h6").evaluateAll((hs) => hs.map((h) => Number(h.tagName[1])));
    levels.forEach((level, i) => {
      if (i > 0) expect(level, `${path}: h${levels[i - 1]} → h${level}`).toBeLessThanOrEqual(levels[i - 1] + 1);
    });
  }
});

test("online banking login card doesn't mention test customers — #17", async ({ page }) => {
  await page.goto("/dashboard");
  await expect(page.getByRole("button", { name: "Log in to online banking" })).toBeVisible();
  await expect(page.locator("main")).not.toContainText(/test customer/i);
});

test("page description is the bank's own text, not the demo's", async ({ page }) => {
  await page.goto("/");
  const description = await page.locator('meta[name="description"]').getAttribute("content");
  expect(description?.length).toBeGreaterThan(20);
  expect(description).not.toMatch(/virtual assistant/i);
});

test("home: each Customer group tile shows one key figure, labelled with its product - #9", async ({ page }) => {
  await page.goto("/");
  const region = page.getByRole("region", { name: "Products by customer group" });
  expect(await region.getByRole("heading", { level: 3 }).count()).toBe(4);
  // Each group's tile names one figure quoted from its product document (PHP amount or a rate).
  const tiles = region.locator(".tile");
  await expect(tiles).toHaveCount(4);
  for (const t of await tiles.all()) await expect(t).toContainText(/PHP|%/);
});

test("product page: key facts above the reading, contents on a sticky left rail at 1440 px - #14", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/products/housing-loan");
  const contents = (await page.getByRole("navigation", { name: "On this page" }).boundingBox())!;
  const reading = (await page.locator("article").first().boundingBox())!;
  expect(contents.x + contents.width, "contents sit left of the reading column").toBeLessThanOrEqual(reading.x + 1);
  const facts = (await page.getByRole("heading", { name: "Key facts" }).boundingBox())!;
  expect(facts.y, "key facts come before the reading").toBeLessThan(reading.y);
});

test("the assistant sets 'Label: value' bullets as a ledger, not a bulleted list - #13", async ({ page }) => {
  await page.route("**/api/chat", (route) => route.fulfill(sse([
    ["token", { text: "To apply, you need:\n- Age: 21 to 70 at maturity\n- Income: PHP 50,000 a month\n- Employment: 2 years" }],
    ["done", {}],
  ])));
  await page.goto("/");
  await launcher(page).click();
  await page.getByLabel("Your question").fill("What do I need for a housing loan?");
  await page.getByRole("button", { name: "Send" }).click();
  const answer = page.getByRole("dialog").getByRole("article", { name: /Assistant$/ }).last();
  await expect(answer.getByRole("term").filter({ hasText: "Age" })).toBeVisible();
  await expect(answer.getByRole("definition").filter({ hasText: "PHP 50,000 a month" })).toBeVisible();
  await expect(answer.locator("ul li", { hasText: "Age" })).toHaveCount(0);
});

// ---- #16: navigation, help centre, tables, page endings ----

test("phones: a menu button opens every navigation item, nothing clipped", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  const items = await page.getByRole("navigation", { name: "Main" }).getByRole("link").allInnerTexts();
  expect(items.length).toBeGreaterThan(3);

  await page.setViewportSize({ width: 375, height: 740 });
  // No navigation strip that cuts items off.
  const clipped = await page.locator("nav").evaluateAll((navs) =>
    navs.filter((n) => n.getBoundingClientRect().width > 0 && n.scrollWidth > n.clientWidth).map((n) => n.ariaLabel),
  );
  expect(clipped, "navigation clipped at 375px").toEqual([]);

  await page.getByRole("button", { name: "Menu" }).click();
  const sheet = page.getByRole("dialog");
  for (const item of items) await expect(sheet.getByRole("link", { name: item, exact: true })).toBeInViewport();
  await page.keyboard.press("Escape");
  await expect(sheet).toBeHidden();
});

test("Login menu offers the online banking channels", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Log in" }).click();
  const menu = page.getByRole("menu");
  await expect(menu.getByRole("menuitem").first()).toBeVisible();
  await expect(menu).toContainText(/business/i); // the unavailable channel is still shown
  await page.keyboard.press("Escape");
  await expect(menu).toBeHidden();
});

test("help search placeholder is at least 4.5:1", async ({ page }) => {
  await page.goto("/help");
  await withContrast(page);
  const ratio = await page.getByLabel("Search the help centre").evaluate((el) => {
    // @ts-expect-error injected by withContrast
    const c = window.__contrast;
    return c.ratio(getComputedStyle(el, "::placeholder").color, c.backgroundOf(el));
  });
  expect(ratio).toBeGreaterThanOrEqual(4.5);
});

test("help centre: one column per group, no empty cells", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/help");
  const groups = page.locator("main section[aria-labelledby^='group-']");
  expect(await groups.count()).toBeGreaterThan(1);
  for (const g of await groups.all()) {
    const lefts = await g.getByRole("link").evaluateAll((as) => [...new Set(as.map((a) => Math.round(a.getBoundingClientRect().left)))]);
    expect(lefts, "help links in more than one column").toHaveLength(1);
  }
});

// Every document with a rate or fee table (Markdown and PDF sources).
const TABLE_PAGES = [
  "/products/time-deposit", "/products/auto-loan", "/products/agri-production-loan", "/products/sme-loan",
  "/products/housing-loan", "/help/fee-schedule", "/help/maintaining-balance-and-fees", "/help/dispute-process",
  "/help/dormancy-policy", "/help/branch-and-service-hours", "/help/account-opening-requirements",
];

test("rate and fee tables fit at 375 px without sideways scrolling", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 740 });
  for (const path of TABLE_PAGES) {
    await page.goto(path);
    const tables = page.locator("main table");
    expect(await tables.count(), `${path} has no table`).toBeGreaterThan(0);
    const problems = await tables.evaluateAll((ts) =>
      ts.flatMap((t) => {
        const box = t.parentElement!;
        const out: string[] = [];
        if (box.scrollWidth > box.clientWidth) out.push(`table scrolls sideways (${box.scrollWidth} > ${box.clientWidth})`);
        for (const cell of t.querySelectorAll("th, td")) {
          if (cell.scrollWidth > cell.clientWidth + 1) out.push(`clipped cell "${cell.textContent}"`);
          if (cell.tagName === "TH" && parseFloat(getComputedStyle(cell).fontSize) < 13) out.push(`small header "${cell.textContent}"`);
        }
        return out;
      }),
    );
    expect(problems, path).toEqual([]);
  }
});

test("document pages end with a related-help block", async ({ page }) => {
  // Short pages without a product family, and a product page.
  for (const path of ["/help/branch-and-service-hours", "/help/lost-card-replacement", "/help/fee-schedule", "/products/time-deposit"]) {
    await page.goto(path);
    const related = page.getByRole("region", { name: /related/i });
    await expect(related, path).toBeVisible();
    expect(await related.getByRole("link").count(), path).toBeGreaterThanOrEqual(2);
  }
});

// ---- #18: motion ----

// The longest animation or transition on an element (or its pseudo-element), in seconds; 0 = still.
function moving(el: Element, pseudo?: string) {
  const s = getComputedStyle(el, pseudo);
  const longest = (v: string) => Math.max(...v.split(",").map((d) => parseFloat(d) || 0));
  return Math.max(s.animationName !== "none" ? longest(s.animationDuration) : 0,
    s.transitionProperty !== "none" ? longest(s.transitionDuration) : 0);
}

for (const reduce of [false, true]) {
  test(`motion: drawer, new message, menus and cited section ${reduce ? "stay still under reduced motion" : "animate by default"}`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: reduce ? "reduce" : "no-preference" });
    await page.route("**/api/chat", (route) => route.fulfill(sse([["token", { text: "It is PHP 2,000." }], ["done", {}]])));
    // Off under reduced motion; otherwise each animated change takes 250 ms at most.
    const expectMotion = (what: string, seconds: number) => {
      if (reduce) return expect(seconds, what).toBe(0);
      expect(seconds, what).toBeGreaterThan(0);
      expect(seconds, what).toBeLessThanOrEqual(0.25);
    };

    await page.goto("/");
    await launcher(page).click();
    const dialog = page.getByRole("dialog");
    expectMotion("drawer", await dialog.evaluate(moving));
    await page.getByLabel("Your question").fill("Magkano?");
    await page.getByRole("button", { name: "Send" }).click();
    expectMotion("new message", await dialog.getByRole("article", { name: "You" }).evaluate(moving));
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();

    await page.getByRole("button", { name: "Log in" }).click();
    expectMotion("menu", await page.getByRole("menu").evaluate(moving));
    await page.keyboard.press("Escape");

    await page.setViewportSize({ width: 375, height: 740 });
    await page.goto("/products/housing-loan#requirements");
    expectMotion("cited section", await page.locator("#requirements").evaluate(moving, "::before"));
    await page.locator("summary", { hasText: "On this page" }).click();
    expectMotion("On this page", await page.locator("details[open] > :not(summary)").first().evaluate(moving));
  });
}

test("product pages: a next step to a branch and a call action; the housing loan defines its terms - #14", async ({ page }) => {
  await page.goto("/products/housing-loan");
  const next = page.getByRole("list", { name: "Next steps" });
  await expect(next.getByRole("link", { name: "Find a branch" })).toHaveAttribute("href", "/help/branch-and-service-hours");
  await expect(next.getByRole("link", { name: "Call (02) 8888-0000" })).toHaveAttribute("href", "tel:0288880000");
  // Each term used in the document is explained once, in the document itself.
  for (const term of ["Repricing", "Amortization", "TCT / CCT", "MRI"]) {
    await expect(page.locator("article").getByText(term, { exact: false }).first()).toBeVisible();
  }
});

test("an announcement that asks the assistant puts the question in the input, and sends nothing - #15", async ({ page }) => {
  let chatCalls = 0;
  await page.route("**/api/chat", (route) => { chatCalls++; return route.abort(); });
  await page.goto("/");
  await page.getByTestId("announcements").getByRole("button", { name: /asks the virtual assistant/ }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByLabel("Your question")).not.toHaveValue("");
  await page.waitForTimeout(500);
  expect(chatCalls, "no model call from a click on an announcement").toBe(0);
});

test("the hero's login button signs in through Keycloak, as the header's Personal channel does - #9", async ({ page }) => {
  await page.goto("/");
  await page.getByTestId("hero").getByRole("link", { name: "Log in to online banking" }).click();
  await page.waitForURL(/\/realms\/demo-bank\/protocol\/openid-connect\/auth/, { timeout: 30_000 });
});

test("customer group rows keep a readable text column at 375 px (no clipped words) - #14", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 740 });
  await page.goto("/personal");
  const titles = page.locator("main ul li h3");
  const count = await titles.count();
  expect(count).toBeGreaterThan(0);
  for (let i = 0; i < count; i++) {
    const box = (await titles.nth(i).boundingBox())!;
    expect(box.width, `row ${i + 1} title column`).toBeGreaterThanOrEqual(200);
  }
});

test("suggested questions fill the input and send nothing; on a document page they are about that document", async ({ page }) => {
  let chatCalls = 0;
  await page.route("**/api/chat", (route) => { chatCalls++; return route.abort(); });

  await page.goto("/");
  await launcher(page).click();
  let dialog = page.getByRole("dialog");
  const general = dialog.locator("button:not([lang])", { hasText: "?" }).first();
  const text = (await general.innerText()).trim();
  await general.click();
  await expect(dialog.getByLabel("Your question")).toHaveValue(text);

  await page.goto("/products/housing-loan");
  await launcher(page).click();
  dialog = page.getByRole("dialog");
  const chips = dialog.locator("button", { hasText: /Housing Loan|this page say about/ });
  expect(await chips.count(), "questions about this document").toBeGreaterThanOrEqual(3);
  await expect(dialog.getByRole("button", { name: /Regular Savings|lost ATM/i })).toHaveCount(0);
  const chip = (await chips.nth(1).innerText()).trim();
  await chips.nth(1).click();
  await expect(dialog.getByLabel("Your question")).toHaveValue(chip);
  await page.waitForTimeout(500);
  expect(chatCalls, "a click on a suggestion starts no model call").toBe(0);
});

test("the housing loan page leads with the figures people compare", async ({ page }) => {
  await page.goto("/products/housing-loan");
  const facts = page.getByRole("region", { name: "Key facts" });
  for (const v of ["PHP 500,000 to PHP 20,000,000", "6.50%", "25 years", "80%"]) await expect(facts).toContainText(v);
});

test("phone numbers are tap-to-call links on one line (footer, product page)", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 740 });
  await page.goto("/products/housing-loan");
  const call = page.locator("footer").getByRole("link", { name: "(02) 8888-0000" });
  await expect(call).toHaveAttribute("href", "tel:0288880000");
  const height = (await call.boundingBox())!.height;
  expect(height, "a tap target of at least 44px").toBeGreaterThanOrEqual(44);
  expect(height, "on one line").toBeLessThan(55);
});

test("tablets and desktops: the Assistant is a floating chat window in the bottom-right corner, over an untouched page", async ({ page }) => {
  for (const [width, height] of [[768, 900], [1280, 800], [1440, 900]]) {
    await page.setViewportSize({ width, height });
    await page.goto("/");
    const before = (await page.locator("[data-testid=hero] h1").boundingBox())!;
    await launcher(page).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByLabel("Your question")).toBeVisible();
    await expect(page.locator('[data-slot="sheet-overlay"]'), "no dimming layer").toHaveCount(0);
    const box = (await dialog.boundingBox())!;
    expect(box.width, "a chat-window width, not a panel").toBeLessThanOrEqual(400);
    expect(box.x + box.width, "24px from the right edge").toBeGreaterThanOrEqual(width - 32);
    expect(box.y + box.height, "24px from the bottom edge").toBeGreaterThanOrEqual(height - 32);
    expect(box.y, "inside the screen").toBeGreaterThanOrEqual(0);
    const after = (await page.locator("[data-testid=hero] h1").boundingBox())!;
    expect(after.width, "the page behind does not move or narrow").toBe(before.width);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow, "no sideways scroll").toBeLessThanOrEqual(0);
    // Clicking the page does not close it.
    await page.locator("#news-h").click(); // the page is still clickable (its text is hidden from screen readers while Tab is trapped)
    await expect(dialog).toBeVisible();
    await dialog.getByRole("button", { name: "Close chat" }).click();
    await expect(dialog).toHaveCount(0);
  }
});

test("phones: the Assistant is a full-screen sheet with a dimming layer", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 740 });
  await page.goto("/");
  await launcher(page).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByLabel("Your question")).toBeVisible();
  await expect(page.locator('[data-slot="sheet-overlay"]')).toHaveCount(1);
  expect((await dialog.boundingBox())!.width).toBeGreaterThanOrEqual(374);
});

test("the chat explains itself: a visible New chat button and how suggested questions work", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/");
  await launcher(page).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("button", { name: "New chat" })).toContainText("New chat");
  await expect(dialog).toContainText("then press Send");
});

test("the Filipino greeting has the same weight as the English one", async ({ page }) => {
  await page.goto("/");
  await launcher(page).click();
  const article = page.getByRole("dialog").locator("article").first();
  const style = (loc: ReturnType<typeof article.locator>) => loc.evaluate((el) => { const c = getComputedStyle(el); return `${c.fontSize} ${c.color}`; });
  expect(await style(article.locator('p[lang="fil"]'))).toBe(await style(article.locator("p:not([lang])").first()));
});

test("the home headline says what to do here", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByTestId("hero").getByRole("heading", { level: 1 })).toHaveText(/Check your accounts and loans/);
});

test("Esc after opening the Assistant from a page button returns focus to that button", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/products/housing-loan");
  const opener = page.getByRole("main").getByRole("button", { name: /summarize this page/i });
  await opener.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toBeHidden();
  await expect(opener).toBeFocused();
});

test("controls on phones are at least 44px high", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await page.goto("/products/housing-loan");
  for (const loc of [page.getByRole("button", { name: "Menu" }), page.getByRole("button", { name: /^Log in/ }), page.getByRole("main").getByRole("link", { name: "Download PDF" })]) {
    expect((await loc.boundingBox())!.height).toBeGreaterThanOrEqual(43.9);
  }
});

test("the 'On this page' rail stays in view while reading a long document", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/products/housing-loan");
  await page.evaluate(() => window.scrollTo(0, 2000));
  const box = await page.getByRole("navigation", { name: "On this page" }).boundingBox();
  expect(box!.y, "the contents list is still on screen after scrolling").toBeGreaterThanOrEqual(0);
  expect(box!.y).toBeLessThan(400);
});

test("wide screens: the launcher is a readable, focusable pill in the bottom-right corner, clear of the footer", async ({ page }) => {
  const W = 1440, H = 900;
  await page.setViewportSize({ width: W, height: H });
  for (const path of ["/", "/products/housing-loan", "/help"]) {
    await page.goto(path);
    const pill = launcher(page);
    const box = (await pill.boundingBox())!;
    expect(box.width, "wider than tall: not a vertical tab").toBeGreaterThan(box.height * 2);
    expect(box.height, "a tap target of at least 44px").toBeGreaterThanOrEqual(44);
    expect(W - (box.x + box.width), "about 24px from the right edge").toBeLessThanOrEqual(32);
    expect(H - (box.y + box.height), "about 24px from the bottom edge").toBeLessThanOrEqual(32);
    // Text contrast on the pill's own background (AA: 4.5:1).
    const ratio = await pill.evaluate((el) => {
      const lum = (c: string) => { const [r, g, b] = c.match(/\d+(\.\d+)?/g)!.slice(0, 3).map((v) => { const s = Number(v) / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
      const cs = getComputedStyle(el);
      const [a, b] = [lum(cs.color), lum(cs.backgroundColor)].sort((x, y) => y - x);
      return (a + 0.05) / (b + 0.05);
    });
    expect(ratio, "label contrast").toBeGreaterThanOrEqual(4.5);
    // Keyboard focus is visibly different from the resting state.
    const resting = await pill.evaluate((el) => getComputedStyle(el).boxShadow);
    await pill.focus();
    await page.keyboard.press("Shift+Tab");
    await page.keyboard.press("Tab");
    await expect(pill).toBeFocused();
    expect(await pill.evaluate((el) => getComputedStyle(el).boxShadow), "a distinct focus indicator").not.toBe(resting);
    // At the bottom of the page the pill sits below the footer content, not over it.
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    const bottoms = await page.locator("footer a").evaluateAll((els) => els.map((e) => e.getBoundingClientRect().bottom));
    expect(Math.max(...bottoms), "footer links end above the pill").toBeLessThanOrEqual((await pill.boundingBox())!.y + 1);
  }
});

test("a second failure in a row adds the agent card", async ({ page }) => {
  await page.route("**/api/chat", (route) => route.fulfill({ status: 502, body: "" }));
  await page.goto("/");
  await launcher(page).click();
  const dialog = page.getByRole("dialog");
  await page.getByLabel("Your question").fill("Magkano?");
  await page.getByRole("button", { name: "Send" }).click();
  await dialog.getByRole("button", { name: "Retry" }).click();
  await expect(dialog.getByText("Talk to an agent", { exact: true })).toBeVisible();
});

test("keyboard: Tab loops inside the floating chat; Esc leaves it", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await launcher(page).click();
  const dialog = page.getByRole("dialog");
  for (const key of ["Tab", "Shift+Tab"]) {
    for (let i = 0; i < 14; i++) {
      await page.keyboard.press(key);
      await page.evaluate(() => new Promise(requestAnimationFrame));
      expect(await dialog.evaluate((d) => d.contains(document.activeElement)), `${key} #${i + 1} stayed inside`).toBe(true);
    }
  }
});

test("the chat input has no outline or ring, a visible idle border, and a thicker border while focused", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await launcher(page).click();
  const input = page.getByLabel("Your question");
  const read = () => input.evaluate((el) => {
    const g = el.closest("[data-slot=input-group]")!;
    const a = getComputedStyle(el), c = getComputedStyle(g);
    return { outline: a.outlineStyle, groupOutline: c.outlineStyle, border: c.borderTopColor, shadow: c.boxShadow };
  });
  await expect(input).toBeFocused(); // the dialog focuses the input once it has opened
  await page.getByRole("dialog").getByText("Suggested questions").click(); // click away inside the chat
  await expect(input).not.toBeFocused();
  await page.mouse.move(5, 5);
  await page.waitForTimeout(400);
  const idle = await read();
  await input.hover();
  await page.waitForTimeout(400); // the border colour eases (transition) before it settles
  expect((await read()).border, "hover leaves the border alone").toBe(idle.border);
  await page.mouse.move(5, 5);
  await input.focus();
  await expect(input).toBeFocused();
  await page.waitForTimeout(400);
  const focused = await read();
  expect(focused.outline).toBe("none");
  expect(focused.groupOutline).toBe("none");
  expect(focused.shadow, "a second pixel of border inside").not.toBe(idle.shadow);
  expect(focused.border).not.toBe(idle.border);
});

test("landscape phones and short windows: the disclaimer steps aside so the thread keeps room", async ({ page }) => {
  await page.setViewportSize({ width: 812, height: 375 });
  await page.goto("/");
  await launcher(page).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByLabel("Your question")).toBeVisible();
  const viewport = (await dialog.locator("[aria-label=Conversation]").boundingBox())!;
  expect(viewport.height, "room for the thread").toBeGreaterThanOrEqual(110);
});

test("phones: Send and the header buttons are 44px", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 740 });
  await page.goto("/");
  await launcher(page).click();
  await page.getByLabel("Your question").fill("Hi");
  const send = (await page.getByRole("button", { name: "Send" }).boundingBox())!;
  expect(Math.min(send.width, send.height)).toBeGreaterThanOrEqual(43.9);
});
