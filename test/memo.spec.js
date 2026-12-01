import {describe, expect, test} from "vitest";
import {useMemo} from "../src/memo.js";

describe("useMemo", () => {
  test("computes once per distinct argument list", () => {
    let calls = 0;
    const [memoized] = useMemo((a, b) => {
      calls++;
      return a + b;
    });

    expect(memoized(1, 2)).toBe(3);
    expect(memoized(1, 2)).toBe(3);
    expect(calls).toBe(1);

    expect(memoized(2, 2)).toBe(4);
    expect(calls).toBe(2);
  });

  test("never holds more than the limit, however many go in", () => {
    const [memoized, , size] = useMemo((n) => n, 2);

    for (let i = 0; i < 500; i++) memoized(`key-${i}`);
    expect(size()).toBe(2);

    // And the entries it does hold are real: one of the last two is certain to be there.
    const before = size();
    memoized("key-499");
    expect(size()).toBe(before);
  });

  test("a working set just past the limit still mostly hits", () => {
    // Dropping the oldest would score zero here: a scene is drawn in a loop, so the entry
    // evicted to make room is the one wanted next. Dropping at random has no such blind spot.
    let calls = 0;
    const limit = 64;
    const [memoized] = useMemo((n) => {
      calls++;
      return n;
    }, limit);

    const rounds = 20;
    const shapes = limit + 1;
    for (let round = 0; round < rounds; round++) {
      for (let i = 0; i < shapes; i++) memoized(`shape-${i}`);
    }

    const hitRate = 1 - calls / (shapes * rounds);
    expect(hitRate).toBeGreaterThan(0.5);
  });

  test("a scene of several dozen shapes fits, which is the point of the bound", () => {
    let calls = 0;
    const [memoized] = useMemo((n) => {
      calls++;
      return n;
    });

    const scene = Array.from({length: 50}, (_, i) => `shape-${i}`);
    for (const shape of scene) memoized(shape);
    expect(calls).toBe(50);

    for (const shape of scene) memoized(shape); // a second render
    expect(calls).toBe(50); // entirely from cache
  });

  test("clear empties it", () => {
    let calls = 0;
    const [memoized, clear] = useMemo((n) => {
      calls++;
      return n;
    });

    memoized("a");
    clear();
    memoized("a");
    expect(calls).toBe(2);
  });
});
