// The login error page sends the customer back to a fresh login, returning to where they started.
// Run: npm test
import assert from "node:assert/strict";
import { test } from "node:test";
import { returnPath, shouldAutoRetry } from "./loginRetry.ts";

const SITE = "http://localhost:3000";

test("returns to the page the login started from, as a path on this site", () => {
  assert.equal(returnPath("http://localhost:3000/dashboard", SITE), "/dashboard");
  assert.equal(returnPath("http://localhost:3000/products/housing-loan?x=1", SITE), "/products/housing-loan?x=1");
  assert.equal(returnPath("/help", SITE), "/help");
});

test("never sends the customer to another site (no open redirect)", () => {
  assert.equal(returnPath("https://evil.example/phish", SITE), "/");
  assert.equal(returnPath("//evil.example/phish", SITE), "/");
  const odd = returnPath("/\\evil.example", SITE);      // browsers read a backslash as "/"
  assert.ok(odd.startsWith("/") && !odd.startsWith("//") && !odd.includes("\\"), odd);
  assert.equal(returnPath("javascript:alert(1)", SITE), "/");
});

test("falls back to the home page without a usable value", () => {
  assert.equal(returnPath(undefined, SITE), "/");
  assert.equal(returnPath("", SITE), "/");
  assert.equal(returnPath("not a url", SITE), "/");
  assert.equal(returnPath("/api/auth/signin", SITE), "/");   // never loop back into next-auth
});

test("retries the login automatically only once a minute (no redirect loop)", () => {
  assert.equal(shouldAutoRetry(null, 100_000), true);
  assert.equal(shouldAutoRetry("not a number", 100_000), true);
  assert.equal(shouldAutoRetry("90000", 100_000), false);
  assert.equal(shouldAutoRetry("30000", 100_000), true);
});
