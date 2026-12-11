# byok-key

Keep a visitor's own AI API key in their browser, and make sure it only goes to the AI provider.

I build small AI apps where the visitor brings their own Gemini key (Candor, agent-bench, pg-triage). The key never
reaches my server: the browser talks to Google directly. All three apps had the same ~50 lines for this, copied with
only the storage name changed. When I fixed something in one, the other two kept the old bug. This package is that
code, written once, with tests.

It does three things:

1. **Stores the key** for this tab only (sessionStorage) or on this device (localStorage), under a name per app.
2. **Tells you when it changes**, in this tab and in other tabs, so every part of the page shows the same state.
3. **Guards fetch**: a wrapped `fetch` that refuses any request carrying the key to a host you did not allow.

No dependencies. React is optional (only for `byok-key/react`).

## Install

It is not on npm yet. Install it from GitHub (the `prepare` script builds `dist/` on install):

```sh
npm install github:abeni-al7/byok-key
```

## Use

```ts
import { createKeyStore, guardKey, looksLikeGeminiKey } from "byok-key";

export const keys = createKeyStore("my-app"); // saved as "my-app:api-key"

// From your "Use key" form
if (!looksLikeGeminiKey(input)) throw new Error("This does not look like a Gemini API key");
keys.save(input, { remember: false }); // this tab only; { remember: true } keeps it on this device

// Every request in the app goes through this fetch
export const safeFetch = guardKey(keys.get, ["generativelanguage.googleapis.com"]);
```

With the Google SDK, pass the guarded fetch where the SDK accepts one, or set it as the page's fetch early.

In React:

```tsx
import { useByokKey, useByokKeyPlace } from "byok-key/react";
import { keys } from "./keys";

function KeyStatus() {
  const key = useByokKey(keys);
  const place = useByokKeyPlace(keys);
  if (!key) return <KeyForm />;
  return (
    <p>
      Key ending in <code>{key.slice(-4)}</code>, kept {place === "device" ? "on this device" : "for this tab only"}.
      <button onClick={() => keys.forget()}>Forget key</button>
    </p>
  );
}
```

## API

| Export | What it does |
| --- | --- |
| `createKeyStore(name, options?)` | Returns a store with `get()`, `where()`, `save(key, { remember })`, `forget()`, `subscribe(fn)`. `options` lets you pass your own `session`, `local` and `events` (tests use in-memory fakes). |
| `looksLikeGeminiKey(key)` | Shape check for a Google AI Studio key (`AIza` + 35 characters). Catches a bad paste before any request. |
| `guardKey(getKey, allowedHosts, baseFetch?)` | A `fetch` that throws `KeyLeakError` when a request to any other host carries the key in its URL, headers or string body. |
| `useByokKey(store)` | React hook: the current key, `""` on the server. |
| `useByokKeyPlace(store)` | React hook: `"tab"`, `"device"` or `null`. |

## Decisions

- **Tab-only by default.** A key in localStorage stays after the visitor closes the tab, and many people try a demo on
  a shared computer. So `remember` is opt-in, and the UI should say where the key is kept.
- **`save()` clears both storages first.** A visitor who switches from "this tab" to "remember" must not end with two
  copies, or "Forget key" would only forget one of them. The apps already did this; it is kept, with a test.
- **`useSyncExternalStore` instead of `useState` + `useEffect`.** The hook in my apps returned `""` on the first render
  and only read storage in an effect. So a returning visitor got the "paste your key" form for one render, then the
  "key ready" state. The apps also read "kept on this device or this tab" straight from storage during render, so it
  did not update on its own. `useByokKeyPlace` fixes that. With `useSyncExternalStore` the first client render already has the key, and the server snapshot is always
  `""`, so the key is never in server HTML.
- **The guard looks at the request, not at which code made it.** I first thought about wrapping only my Gemini calls.
  But a leak usually comes from code you did not think about: an error reporter that sends the request, a log line, an
  analytics call. Checking every request for the key catches those too.
- **Unreadable bodies are refused, not allowed.** A `Blob`, `FormData` or stream body can't be read without consuming
  it. If a key is set and such a request goes to another host, the guard rejects it. This can block a real upload; the
  fix is to add that host or send the upload before the key is set. I chose a false alarm over a silent leak.

## What went wrong

- My first `guardKey` refused every `Request` object sent to another host while a key was set, even a plain GET.
  That would have broken normal page requests in any app that uses `Request`. Now it reads the URL and headers of a
  `Request`, and only refuses one that has a body it cannot read.
- The React test failed with "React is not defined". `tsx` only applies the JSX setting to files the tsconfig
  includes, and the tests were outside it. I split the config: `tsconfig.json` type-checks `src` and `tests`, and
  `tsconfig.build.json` builds only `src` into `dist`.
- The browser's `storage` event only fires in *other* tabs, not the one that saved. The store sends its own event
  for the same tab, and a test checks both paths. (My apps got this right; it is the easiest part to break when
  rewriting.)

## Limits

- This protects against mistakes in your own page, not against a malicious script on the page. Any script on the
  same origin can read sessionStorage and localStorage. Use a strict Content Security Policy for that part (Candor
  allows `connect-src` to Google only).
- The guard only sees requests made through the fetch it returns. `XMLHttpRequest`, `navigator.sendBeacon` and
  image tags are not covered.
- `looksLikeGeminiKey` only checks the shape. A real check needs one cheap call to the provider.

## Development

```sh
npm install
npm test        # node:test via tsx: store, guard and a server render with React
npm run typecheck
npm run build   # dist/ with .d.ts files
```

## How I used AI

Most of this code was written with Claude Code, starting from the key code in my three apps. The decisions above
come from how those apps work. The tests, the type check and `npm pack --dry-run` are what I use to check it.

## License

MIT
