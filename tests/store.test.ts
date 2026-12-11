import { test } from "node:test";
import assert from "node:assert/strict";
import { createKeyStore, looksLikeGeminiKey, type StorageLike } from "../src/index.ts";

class MemoryStorage implements StorageLike {
  data = new Map<string, string>();
  getItem(k: string) {
    return this.data.get(k) ?? null;
  }
  setItem(k: string, v: string) {
    this.data.set(k, v);
  }
  removeItem(k: string) {
    this.data.delete(k);
  }
}

function setup() {
  const session = new MemoryStorage();
  const local = new MemoryStorage();
  const events = new EventTarget();
  const store = createKeyStore("demo", { session, local, events });
  return { session, local, events, store };
}

test("tab-only by default, device when remember is true", () => {
  const { store, session, local } = setup();
  store.save("  key-one  ");
  assert.equal(store.get(), "key-one");
  assert.equal(store.where(), "tab");
  assert.equal(session.getItem("demo:api-key"), "key-one");

  store.save("key-two", { remember: true });
  assert.equal(store.where(), "device");
  assert.equal(session.getItem("demo:api-key"), null, "old tab copy must be removed");
  assert.equal(local.getItem("demo:api-key"), "key-two");
});

test("forget removes the key from both places", () => {
  const { store, local } = setup();
  store.save("k", { remember: true });
  store.forget();
  assert.equal(store.get(), "");
  assert.equal(store.where(), null);
  assert.equal(local.data.size, 0);
});

test("empty key is refused", () => {
  const { store } = setup();
  assert.throws(() => store.save("   "), TypeError);
});

test("bad store names are refused", () => {
  assert.throws(() => createKeyStore("has space"), TypeError);
});

test("listeners hear saves in this tab and storage events from other tabs, and can unsubscribe", () => {
  const { store, events } = setup();
  let calls = 0;
  const off = store.subscribe(() => calls++);
  store.save("k");
  store.forget();
  assert.equal(calls, 2);

  const other = new Event("storage") as Event & { key: string };
  Object.defineProperty(other, "key", { value: "demo:api-key" });
  events.dispatchEvent(other);
  assert.equal(calls, 3);

  const unrelated = new Event("storage");
  Object.defineProperty(unrelated, "key", { value: "something-else" });
  events.dispatchEvent(unrelated);
  assert.equal(calls, 3, "a change to another storage key is ignored");

  off();
  store.save("k2");
  assert.equal(calls, 3);
});

test("two apps on one origin don't see each other's key", () => {
  const session = new MemoryStorage();
  const local = new MemoryStorage();
  const events = new EventTarget();
  const a = createKeyStore("app-a", { session, local, events });
  const b = createKeyStore("app-b", { session, local, events });
  a.save("secret-a");
  assert.equal(b.get(), "");
});

test("works on the server: no window means no key and no crash", () => {
  const store = createKeyStore("ssr");
  assert.equal(store.get(), "");
  assert.equal(store.where(), null);
  assert.doesNotThrow(() => store.subscribe(() => {})());
});

test("Gemini key shape check", () => {
  assert.equal(looksLikeGeminiKey("AIza" + "a".repeat(35)), true);
  assert.equal(looksLikeGeminiKey(" AIza" + "B_-9".repeat(8) + "abc "), true);
  assert.equal(looksLikeGeminiKey("sk-" + "a".repeat(40)), false);
  assert.equal(looksLikeGeminiKey("AIza123"), false);
});
