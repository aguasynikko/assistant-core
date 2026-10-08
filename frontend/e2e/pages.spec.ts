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

const launcher = (page: Page) => page.getByRole("button", { name: /virtual assistant/i });

// ---- Checks the redesign switches on (expected failures until then) ----

test("Assistant: Esc closes it, focus stays inside, focus returns to the launcher — on in #12", async ({ page }) => {
  await page.goto("/");
  await launcher(page).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  for (let i = 0; i < 15; i++) {
    await page.keyboard.press("Tab");
    // Base UI's focus trap wraps from a hidden guard on the next animation frame; read focus after it.
    await page.evaluate(() => new Promise(requestAnimationFrame));
    expect(await dialog.evaluate((d) => d.contains(document.activeElement)), `focus left the Assistant after ${i + 1} Tab(s)`).toBe(true);
  }
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(launcher(page)).toBeFocused();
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

test.fixme("focus ring is at least 3:1 against its background — on in #11", async ({ page }) => {
  await page.goto("/");
  await withContrast(page);
  // Tab through the first links and buttons of the page; each focus indicator must stand out.
  for (let i = 0; i < 12; i++) {
    await page.keyboard.press("Tab");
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
});

test.fixme("chat placeholder is at least 4.5:1 — on in #13", async ({ page }) => {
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

test.fixme("no skipped heading levels — on in #14", async ({ page }) => {
  for (const path of Object.values(PAGES)) {
    await page.goto(path);
    const levels = await page.locator("h1, h2, h3, h4, h5, h6").evaluateAll((hs) => hs.map((h) => Number(h.tagName[1])));
    levels.forEach((level, i) => {
      if (i > 0) expect(level, `${path}: h${levels[i - 1]} → h${level}`).toBeLessThanOrEqual(levels[i - 1] + 1);
    });
  }
});

test.fixme("online banking login card doesn't mention test customers — on in #17", async ({ page }) => {
  await page.goto("/dashboard");
  await expect(page.getByRole("button", { name: "Log in to online banking" })).toBeVisible();
  await expect(page.locator("main")).not.toContainText(/test customer/i);
});
