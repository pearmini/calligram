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

  test("keeps only the most recent entries", () => {
    let calls = 0;
    const [memoized] = useMemo((n) => {
      calls++;
      return n;
    }, 2);

    memoized("a");
    memoized("b");
    memoized("c"); // "a" falls out here
    expect(calls).toBe(3);

    memoized("c");
    memoized("b");
    expect(calls).toBe(3); // both still held

    memoized("a");
    expect(calls).toBe(4); // recomputed, as it was evicted
  });

  test("a hit counts as use, so the stale entry is the one evicted", () => {
    let calls = 0;
    const [memoized] = useMemo((n) => {
      calls++;
      return n;
    }, 2);

    memoized("a");
    memoized("b");
    memoized("a"); // "a" is now the newer of the two
    memoized("c"); // so "b" goes, not "a"
    expect(calls).toBe(3);

    memoized("a");
    expect(calls).toBe(3); // kept

    memoized("b");
    expect(calls).toBe(4); // evicted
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
