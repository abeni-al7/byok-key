// A visitor's own AI API key, kept in this browser only.
//
// The same ~50 lines lived in three of my apps (Candor, agent-bench, pg-triage) with only the
// storage name changed. This package is that code with the parts I kept getting wrong fixed once.

/** The part of the Web Storage API we use. Lets tests pass a fake. */
export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface KeyStoreOptions {
  /** Storage for "this tab only". Defaults to window.sessionStorage. */
  session?: StorageLike;
  /** Storage for "remember on this device". Defaults to window.localStorage. */
  local?: StorageLike;
  /** Where change events are sent and heard. Defaults to window. */
  events?: EventTarget;
}

export interface SaveOptions {
  /** true keeps the key on this device until forget(). false (default) keeps it for this tab only. */
  remember?: boolean;
}

export interface KeyStore {
  /** The current key, or "" when there is none (also "" on the server). */
  get(): string;
  /** Where the key is kept now: "tab", "device" or null. */
  where(): "tab" | "device" | null;
  save(key: string, options?: SaveOptions): void;
  forget(): void;
  /** Called when the key is saved or forgotten in this tab or another tab. Returns an unsubscribe function. */
  subscribe(listener: () => void): () => void;
}

const hasWindow = () => typeof window !== "undefined";

/**
 * Create a store for one app's key. `name` keeps apps on the same origin apart,
 * for example createKeyStore("candor") saves under "candor:api-key".
 */
export function createKeyStore(name: string, options: KeyStoreOptions = {}): KeyStore {
  if (!/^[a-z0-9][a-z0-9._-]*$/i.test(name)) {
    throw new TypeError(`byok-key: store name "${name}" should be letters, numbers, dot, dash or underscore`);
  }
  const storageKey = `${name}:api-key`;
  const eventName = `byok-key:${name}`;
  const session = () => options.session ?? (hasWindow() ? window.sessionStorage : undefined);
  const local = () => options.local ?? (hasWindow() ? window.localStorage : undefined);
  const events = () => options.events ?? (hasWindow() ? window : undefined);

  const tell = () => events()?.dispatchEvent(new Event(eventName));

  return {
    get() {
      return session()?.getItem(storageKey) ?? local()?.getItem(storageKey) ?? "";
    },
    where() {
      if (session()?.getItem(storageKey) != null) return "tab";
      if (local()?.getItem(storageKey) != null) return "device";
      return null;
    },
    save(key, { remember = false } = {}) {
      const clean = key.trim();
      if (!clean) throw new TypeError("byok-key: refusing to save an empty key; call forget() instead");
      // Clear both first so the key never sits in two places after the visitor changes their mind.
      session()?.removeItem(storageKey);
      local()?.removeItem(storageKey);
      (remember ? local() : session())?.setItem(storageKey, clean);
      tell();
    },
    forget() {
      session()?.removeItem(storageKey);
      local()?.removeItem(storageKey);
      tell();
    },
    subscribe(listener) {
      const target = events();
      if (!target) return () => {};
      // Our own event covers this tab. The browser's "storage" event only fires in *other* tabs.
      const onStorage = (e: Event) => {
        const changed = (e as StorageEvent).key;
        if (changed === undefined || changed === null || changed === storageKey) listener();
      };
      target.addEventListener(eventName, listener);
      target.addEventListener("storage", onStorage);
      return () => {
        target.removeEventListener(eventName, listener);
        target.removeEventListener("storage", onStorage);
      };
    },
  };
}

/** Cheap shape check for a Google AI Studio (Gemini) key, so a typo fails before any request. */
export function looksLikeGeminiKey(key: string): boolean {
  return /^AIza[0-9A-Za-z_-]{35}$/.test(key.trim());
}

export { guardKey, KeyLeakError } from "./guard.js";
