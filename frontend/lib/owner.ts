// Browser-side state (the saved chat, the online banking figures) belongs to one customer.
// The owner is the login system's opaque user id from the session (`ownerKey`), or null when
// nobody is logged in. Two customers can use the same browser tab one after the other, e.g. on a
// shared computer when a session simply expires, so state is checked against the current owner.

export type OwnerKey = string | null;

/** Whether a saved chat may be shown to the current visitor. */
export function keepStoredChat(storedOwner: OwnerKey | undefined, currentOwner: OwnerKey): boolean {
  // Started while logged out: it holds no account data, and it must survive the login
  // round-trip so the pending question can be resent.
  if (!storedOwner) return true;
  // Belonged to a logged-in customer: only that customer may see it again.
  return storedOwner === currentOwner;
}

/** Account data loaded for one customer, or null if it was loaded for someone else. */
export function dataForOwner<T>(loaded: { owner: string; data: T } | null, currentOwner: OwnerKey): T | null {
  return loaded && currentOwner && loaded.owner === currentOwner ? loaded.data : null;
}
