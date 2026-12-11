const hasWindow = () => typeof window !== "undefined";

/** Thrown by guardKey() when a request would carry the key to a host that is not allowed. */
export class KeyLeakError extends Error {
  constructor(public readonly host: string) {
    super(`byok-key: blocked a request that carried the API key to ${host}`);
    this.name = "KeyLeakError";
  }
}

type FetchLike = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;

/**
 * Wrap fetch so the key can only travel to the hosts you list.
 *
 *   const safeFetch = guardKey(store.get, ["generativelanguage.googleapis.com"]);
 *
 * It looks for the key in the URL, the headers and a string body. Requests that don't carry the
 * key pass through untouched. Bodies it cannot read (streams, FormData, Blob) to a host that is not
 * allowed are refused while a key is set, because they might carry it.
 */
export function guardKey(getKey: () => string, allowedHosts: string[], baseFetch?: FetchLike): FetchLike {
  const allowed = new Set(allowedHosts.map((h) => h.toLowerCase()));
  return (input, init) => {
    const doFetch = baseFetch ?? (globalThis.fetch as FetchLike);
    const key = getKey();
    const url = new URL(input instanceof Request ? input.url : String(input), hasWindow() ? window.location.href : undefined);
    const host = url.host.toLowerCase();
    if (!key || allowed.has(host)) return doFetch(input, init);

    const headers = new Headers(input instanceof Request ? input.headers : undefined);
    new Headers(init?.headers).forEach((v, k) => headers.set(k, v));
    let headerText = "";
    headers.forEach((v, k) => (headerText += `${k}:${v}\n`));

    const body = init?.body;
    const requestBody = input instanceof Request && !["GET", "HEAD"].includes(input.method);
    const bodyUnreadable = requestBody || (body != null && typeof body !== "string" && !(body instanceof URLSearchParams));
    const bodyText = typeof body === "string" ? body : body instanceof URLSearchParams ? body.toString() : "";

    if (url.href.includes(key) || headerText.includes(key) || bodyText.includes(key) || bodyUnreadable) {
      return Promise.reject(new KeyLeakError(host));
    }
    return doFetch(input, init);
  };
}
