import { test } from "node:test";
import assert from "node:assert/strict";
import { renderToString } from "react-dom/server";
import { createKeyStore, type StorageLike } from "../src/index.ts";
import { useByokKey } from "../src/react.ts";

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

function Shows({ store }: { store: ReturnType<typeof createKeyStore> }) {
  const key = useByokKey(store);
  return <p>{key ? `ends in ${key.slice(-4)}` : "no key"}</p>;
}

test("server render never shows the key, even when one is saved", () => {
  const store = createKeyStore("r", { session: new MemoryStorage(), local: new MemoryStorage(), events: new EventTarget() });
  store.save("AIza-test-1234");
  const html = renderToString(<Shows store={store} />);
  assert.match(html, /no key/);
  assert.doesNotMatch(html, /1234/);
});
