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

describe("insetLines on a large coordinate space", () => {
  // The grid's cell count grows with the shape's area over the inset, independent of how many
  // edges there are. Sized as a flat array it allocates for millions of cells that are never
  // filled, and past 2^32 entries it throws outright, so a big shape with a fine inset is the
  // case to hold on to.
  const big = (size) => [
    [
      [0, 0],
      [size, 0],
      [size, size],
      [0, size],
      [0, 0],
    ],
  ];

  test("a fine inset on a very large shape still trims, and does not throw", () => {
    const size = 80_000;
    const lines = [
      [
        [0, size / 2],
        [size, size / 2],
      ],
    ];

    const out = insetLines(lines, big(size), 0.01);
    expect(out).toHaveLength(1);
    expect(out[0][0][0]).toBeCloseTo(0.01, 6);
    expect(out[0][1][0]).toBeCloseTo(size - 0.01, 6);
  });

  test("the result does not depend on the size of the coordinate space", () => {
    // The same geometry at two scales must trim proportionally.
    for (const [size, inset] of [
      [100, 5],
      [100_000, 5_000],
    ]) {
      const lines = [
        [
          [0, size / 2],
          [size, size / 2],
        ],
      ];
      const [[start, end]] = insetLines(lines, big(size), inset);
      expect(start[0] / size).toBeCloseTo(inset / size, 6);
      expect(end[0] / size).toBeCloseTo(1 - inset / size, 6);
    }
  });
});

describe("insetLines with malformed geometry", () => {
  const span = [
    [
      [0, 5],
      [10, 5],
    ],
  ];
  const withBadPoint = (bad) => [
    [
      [0, 0],
      [bad, 0],
      [10, 10],
      [0, 0],
    ],
  ];

  test("an edge that cannot be measured is ignored, whatever kind of bad it is", () => {
    // One rule for all of them, so the grid and a brute-force pass cannot disagree.
    const results = [NaN, Infinity, -Infinity].map((bad) => insetLines(span, withBadPoint(bad), 2));
    for (const result of results) expect(result).toStrictEqual(results[0]);
    expect(results[0].length).toBeGreaterThan(0);
  });

  test("a shape with nothing measurable leaves the lines alone", () => {
    expect(
      insetLines(span, [
        [
          [NaN, NaN],
          [NaN, NaN],
        ],
      ]),
    ).toStrictEqual(span);
  });

  test("malformed geometry returns promptly rather than spinning", () => {
    const started = Date.now();
    insetLines(span, withBadPoint(Infinity), 2);
    expect(Date.now() - started).toBeLessThan(200);
  });
});
