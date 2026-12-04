import assert from "node:assert/strict";
import test from "node:test";

const { pushUnique } = await import("../lib/unique-values.ts");

test("pushUnique ignores falsy values before normalizing and leaves seen untouched", () => {
  const target = [];
  const seen = new Set();
  let normalizeCalls = 0;
  // Even a normalizer that would produce a value must not run for falsy input.
  const normalize = () => {
    normalizeCalls += 1;
    return "fallback";
  };

  assert.equal(pushUnique(target, seen, undefined, normalize), undefined);
  assert.equal(pushUnique(target, seen, "", normalize), undefined);

  assert.deepEqual(target, []);
  assert.deepEqual([...seen], []);
  assert.equal(normalizeCalls, 0);
});

test("pushUnique skips a value that normalizes to an empty string", () => {
  const target = [];
  const seen = new Set(["recorded-skill"]);

  assert.equal(pushUnique(target, seen, "   ", (value) => value.trim()), undefined);

  assert.deepEqual(target, []);
  assert.deepEqual([...seen], ["recorded-skill"]);
});

test("pushUnique skips a value already in seen and keeps the first occurrence's position", () => {
  const target = ["src/first.ts"];
  const seen = new Set(["src/first.ts"]);

  pushUnique(target, seen, "src/first.ts");
  pushUnique(target, seen, "src/second.ts");
  pushUnique(target, seen, "src/second.ts");
  pushUnique(target, seen, "src/third.ts");

  assert.deepEqual(target, ["src/first.ts", "src/second.ts", "src/third.ts"]);
  assert.deepEqual([...seen], ["src/first.ts", "src/second.ts", "src/third.ts"]);
});

test("pushUnique collapses raw values that normalize to the same string, first one wins", () => {
  const target = [];
  const seen = new Set();
  const normalize = (value) => value.trim().toLowerCase();

  pushUnique(target, seen, " A/B ", normalize);
  pushUnique(target, seen, "c/d", normalize);
  // The duplicate arrives last, so "first one wins" also means it keeps index 0
  // and neither replaces the earlier entry nor appends another one.
  pushUnique(target, seen, "a/b", normalize);

  assert.deepEqual(target, ["a/b", "c/d"]);
  assert.deepEqual([...seen], ["a/b", "c/d"]);
});

test("pushUnique mutates the caller's array and seen set in place and returns undefined", () => {
  const target = ["src/first.ts"];
  const seen = new Set(["src/first.ts"]);
  const targetAlias = target;
  const seenAlias = seen;

  const result = pushUnique(target, seen, " src/second.ts ", (value) => value.trim());

  assert.equal(result, undefined);
  assert.equal(target, targetAlias);
  assert.equal(seen, seenAlias);
  assert.deepEqual(targetAlias, ["src/first.ts", "src/second.ts"]);
  assert.deepEqual([...seenAlias], ["src/first.ts", "src/second.ts"]);
});
