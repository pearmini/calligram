import {describe, expect, test} from "vitest";
import {insetLines} from "../src/inset.js";

// A 100×100 square as a polyline.
const square = [
  [
    [0, 0],
    [100, 0],
    [100, 100],
    [0, 100],
    [0, 0],
  ],
];

// Horizontal hachure lines spanning the full width at y = 10, 50, 90.
const hlines = [
  [
    [0, 10],
    [100, 10],
  ],
  [
    [0, 50],
    [100, 50],
  ],
  [
    [0, 90],
    [100, 90],
  ],
];

describe("insetLines", () => {
  test("returns lines unchanged when inset is 0", () => {
    expect(insetLines(hlines, square, 0)).toBe(hlines);
  });

  test("returns lines unchanged when inset is negative", () => {
    expect(insetLines(hlines, square, -5)).toBe(hlines);
  });

  test("trims lines away from the boundary", () => {
    const result = insetLines(hlines, square, 10);
    // Every output segment should be shorter than the original 100-unit span.
    for (const [[x1], [x2]] of result) {
      expect(x2 - x1).toBeLessThan(100);
    }
    // Every output segment should start after x=0 and end before x=100.
    for (const [[x1], [x2]] of result) {
      expect(x1).toBeGreaterThan(0);
      expect(x2).toBeLessThan(100);
    }
  });

  test("larger inset trims more", () => {
    const small = insetLines(hlines, square, 5);
    const large = insetLines(hlines, square, 20);
    // The middle line (y=50) is far from top/bottom edges, so both insets produce it.
    const midSmall = small.find(([[, y]]) => Math.abs(y - 50) < 1);
    const midLarge = large.find(([[, y]]) => Math.abs(y - 50) < 1);
    expect(midSmall).toBeDefined();
    expect(midLarge).toBeDefined();
    const widthSmall = midSmall[1][0] - midSmall[0][0];
    const widthLarge = midLarge[1][0] - midLarge[0][0];
    expect(widthLarge).toBeLessThan(widthSmall);
  });

  test("eliminates lines too close to the boundary", () => {
    // With inset=15, the line at y=10 is within 10 of the top edge and within 15 of
    // the inset boundary, so it should be eliminated or heavily trimmed.
    const result = insetLines(hlines, square, 15);
    const nearTop = result.filter(([[, y]]) => Math.abs(y - 10) < 1);
    // Either gone entirely or very short.
    for (const [[x1], [x2]] of nearTop) {
      expect(x2 - x1).toBeLessThan(80);
    }
  });

  test("works with an empty edge list", () => {
    expect(insetLines(hlines, [], 10)).toEqual(hlines);
  });

  test("works with an empty lines list", () => {
    expect(insetLines([], square, 10)).toEqual([]);
  });

  test("handles concave shapes", () => {
    // An L-shaped polyline.
    const lShape = [
      [
        [0, 0],
        [100, 0],
        [100, 50],
        [50, 50],
        [50, 100],
        [0, 100],
        [0, 0],
      ],
    ];
    const lines = [
      [
        [0, 25],
        [100, 25],
      ],
      [
        [0, 75],
        [100, 75],
      ],
    ];
    const result = insetLines(lines, lShape, 5);
    // Should produce valid segments (non-zero length).
    expect(result.length).toBeGreaterThan(0);
    for (const [[x1], [x2]] of result) {
      expect(x2 - x1).toBeGreaterThan(0);
    }
  });
});
