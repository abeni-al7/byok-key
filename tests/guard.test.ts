import { test } from "node:test";
import assert from "node:assert/strict";
import { guardKey, KeyLeakError } from "../src/index.ts";

const KEY = "AIza" + "x".repeat(35);
const GOOGLE = "generativelanguage.googleapis.com";

function recorder() {
  const seen: string[] = [];
  const fake = async (input: RequestInfo | URL) => {
    seen.push(input instanceof Request ? input.url : String(input));
    return new Response("ok");
  };
  return { seen, fake };
}

test("the key may go to the allowed host", async () => {
  const { seen, fake } = recorder();
  const f = guardKey(() => KEY, [GOOGLE], fake);
  await f(`https://${GOOGLE}/v1beta/models?key=${KEY}`);
  await f(`https://${GOOGLE}/v1beta/models`, { headers: { "x-goog-api-key": KEY } });
  assert.equal(seen.length, 2);
});

test("the key in a URL, header or body to another host is blocked", async () => {
  const { seen, fake } = recorder();
  const f = guardKey(() => KEY, [GOOGLE], fake);
  await assert.rejects(f(`https://logs.example.com/?k=${KEY}`), KeyLeakError);
  await assert.rejects(f("https://api.example.com/x", { headers: { authorization: `Bearer ${KEY}` } }), KeyLeakError);
  await assert.rejects(f("https://api.example.com/x", { method: "POST", body: JSON.stringify({ key: KEY }) }), KeyLeakError);
  await assert.rejects(f("https://api.example.com/x", { method: "POST", body: new URLSearchParams({ key: KEY }) }), KeyLeakError);
  assert.equal(seen.length, 0);
});

test("requests without the key pass through", async () => {
  const { seen, fake } = recorder();
  const f = guardKey(() => KEY, [GOOGLE], fake);
  await f("https://api.example.com/tickets", { method: "POST", body: JSON.stringify({ text: "hello" }) });
  await f(new Request("https://api.example.com/tickets"));
  assert.equal(seen.length, 2);
});

test("a body it cannot read is refused while a key is set", async () => {
  const { fake } = recorder();
  const f = guardKey(() => KEY, [GOOGLE], fake);
  await assert.rejects(f("https://api.example.com/upload", { method: "POST", body: new Blob(["?"]) }), KeyLeakError);
  await assert.rejects(f(new Request("https://api.example.com/x", { method: "POST", body: "anything" })), KeyLeakError);
});

test("with no key set, everything passes", async () => {
  const { seen, fake } = recorder();
  const f = guardKey(() => "", [GOOGLE], fake);
  await f("https://api.example.com/upload", { method: "POST", body: new Blob(["?"]) });
  assert.equal(seen.length, 1);
});

test("host check is exact, not a substring", async () => {
  const { fake } = recorder();
  const f = guardKey(() => KEY, [GOOGLE], fake);
  await assert.rejects(f(`https://${GOOGLE}.evil.example/?key=${KEY}`), KeyLeakError);
});
