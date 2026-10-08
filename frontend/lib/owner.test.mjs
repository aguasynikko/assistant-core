// Issues #2 and #3: browser-side state must belong to the customer who is logged in now.
// Run: npm test   (Node's built-in test runner; Node 24 strips the TypeScript types)
import assert from "node:assert/strict";
import { test } from "node:test";
import { dataForOwner, keepStoredChat } from "./owner.ts";

test("a chat started while logged out continues after login (login round-trip)", () => {
  assert.equal(keepStoredChat(null, "user-a"), true);
  assert.equal(keepStoredChat(undefined, "user-a"), true);  // stored before this field existed
  assert.equal(keepStoredChat(null, null), true);
});

test("a logged-in customer's chat is shown only to that same customer", () => {
  assert.equal(keepStoredChat("user-a", "user-a"), true);
  assert.equal(keepStoredChat("user-a", "user-b"), false); // someone else logged in on this tab
  assert.equal(keepStoredChat("user-a", null), false);     // session expired; next visitor is anonymous
});

test("dashboard data is shown only if it was loaded for the current customer", () => {
  const loaded = { owner: "user-a", data: { accounts: ["a's account"] } };
  assert.deepEqual(dataForOwner(loaded, "user-a"), loaded.data);
  assert.equal(dataForOwner(loaded, "user-b"), null);
  assert.equal(dataForOwner(loaded, null), null);
  assert.equal(dataForOwner(null, "user-a"), null);
});
