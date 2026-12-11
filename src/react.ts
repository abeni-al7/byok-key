import { useSyncExternalStore } from "react";
import type { KeyStore } from "./index.js";

const serverKey = () => "";

/**
 * The current key from a store, re-rendered when it is saved or forgotten in any tab.
 *
 * Uses useSyncExternalStore, so the first client render already has the saved key
 * (no "paste your key" flash for a returning visitor) and the server always renders "".
 */
export function useByokKey(store: KeyStore): string {
  return useSyncExternalStore(store.subscribe, store.get, serverKey);
}

/** Where the key is kept ("tab", "device" or null), kept in sync like useByokKey. */
export function useByokKeyPlace(store: KeyStore): "tab" | "device" | null {
  return useSyncExternalStore(store.subscribe, store.where, () => null);
}
