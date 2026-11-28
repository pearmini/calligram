import "./measure.js";
import {afterEach, describe, expect, test} from "vitest";
import {prepareMemo as _prepareMemo} from "../src/prepareMemo.js";
import {pointsOnPath} from "points-on-path";
import * as cm from "../src/index.js";

const defaultLayoutFont = {
  fontSize: 16,
  fontFamily: "Inter",
  fontStyle: "normal",
  fontVariant: "normal",
  fontWeight: "normal",
};

afterEach(() => {
  cm.clearTextCache();
});

describe("prepareText", () => {
  test("returns prepared text with font fields copied from options", () => {
    const p = cm.prepareText("hello", {
      fontSize: 14,
      fontFamily: "Georgia",
      fontStyle: "italic",
      fontVariant: "normal",
      fontWeight: "600",
    });
    expect(p.fontSize).toBe(14);
    expect(p.fontFamily).toBe("Georgia");
    expect(p.fontStyle).toBe("italic");
    expect(p.fontVariant).toBe("normal");
    expect(p.fontWeight).toBe("600");
  });

  test("uses default font options (Inter 16px, normal)", () => {
    const p = cm.prepareText("hi");
    expect(p.fontSize).toBe(16);
    expect(p.fontFamily).toBe("Inter");
    expect(p.fontStyle).toBe("normal");
    expect(p.fontVariant).toBe("normal");
    expect(p.fontWeight).toBe("normal");
  });
});

describe("prepareMemo cache (_prepareMemo)", () => {
  test("same text and font options return the same prepared object", () => {
    const a = _prepareMemo("cache-key", defaultLayoutFont);
    const b = _prepareMemo("cache-key", defaultLayoutFont);
    expect(a).toBe(b);
  });

  test("clearTextCache invalidates the memo (next call is a new object)", () => {
    const a = _prepareMemo("cache-key", defaultLayoutFont);
    cm.clearTextCache();
    const b = _prepareMemo("cache-key", defaultLayoutFont);
    expect(b).not.toBe(a);
  });
});

describe("clearTextCache", () => {
  test("standalone prepareText is not memoized (always new references)", () => {
    const a = cm.prepareText("x");
    const b = cm.prepareText("x");
    expect(a).not.toBe(b);
  });

  test("is safe to call multiple times", () => {
    expect(() => {
      cm.clearTextCache();
      cm.clearTextCache();
    }).not.toThrow();
  });
});

describe("layoutTextInPath", () => {
  test("returns an object with texts, lines, font fields, and path", () => {
    const path = cm.pathCircle(200, 200, 90);
    const result = cm.layoutTextInPath({
      text: "hello world ".repeat(40),
      path,
      fontSize: 16,
      fontFamily: "Inter",
    });

    expect(result).toMatchObject({
      texts: expect.any(Array),
      lines: expect.any(Array),
      fontSize: 16,
      fontFamily: "Inter",
      fontStyle: "normal",
      fontVariant: "normal",
      fontWeight: "normal",
      path,
    });
  });

  test("hachure lines are segments [ [x1,y1], [x2,y2] ]", () => {
    const result = cm.layoutTextInPath({
      text: "a ".repeat(200),
      path: cm.pathCircle(200, 200, 100),
    });

    expect(result.lines.length).toBeGreaterThan(0);
    for (const seg of result.lines) {
      expect(seg).toHaveLength(2);
      expect(seg[0]).toEqual([expect.any(Number), expect.any(Number)]);
      expect(seg[1]).toEqual([expect.any(Number), expect.any(Number)]);
    }
  });

  test("text items combine Pretext layout lines with x, y, angle, lineHeight", () => {
    const result = cm.layoutTextInPath({
      text: "hello world ".repeat(40),
      path: cm.pathCircle(200, 200, 90),
    });

    expect(result.texts.length).toBeGreaterThan(0);
    for (const item of result.texts) {
      expect(item).toMatchObject({
        text: expect.any(String),
        width: expect.any(Number),
        start: {
          segmentIndex: expect.any(Number),
          graphemeIndex: expect.any(Number),
        },
        end: {
          segmentIndex: expect.any(Number),
          graphemeIndex: expect.any(Number),
        },
        x: expect.any(Number),
        y: expect.any(Number),
        angle: expect.any(Number),
        lineHeight: expect.any(Number),
      });
    }
  });
});

describe("layoutTextOnPath", () => {
  const circle = cm.pathCircle(200, 200, 100);

  test("returns one item per grapheme, each with a position, an angle and a distance", () => {
    const result = cm.layoutTextOnPath({text: "abc", path: circle, fontSize: 16, repeat: false});

    expect(result.texts.length).toBeGreaterThan(0);
    for (const item of result.texts) {
      expect([...item.text]).toHaveLength(1);
      expect(item).toMatchObject({
        x: expect.any(Number),
        y: expect.any(Number),
        angle: expect.any(Number),
        width: expect.any(Number),
        distance: expect.any(Number),
      });
    }
  });

  test("reports the path length, close to the true circumference", () => {
    const {length} = cm.layoutTextOnPath({text: "a", path: circle});
    expect(length).toBeGreaterThan(2 * Math.PI * 100 - 2);
    expect(length).toBeLessThan(2 * Math.PI * 100 + 2);
  });

  test("angles turn around a circle but hold steady along a straight path", () => {
    const round = cm.layoutTextOnPath({text: "abcdefgh ".repeat(4), path: circle, fontSize: 16});
    const spread = Math.max(...round.texts.map((d) => d.angle)) - Math.min(...round.texts.map((d) => d.angle));
    expect(spread).toBeGreaterThan(180);

    const straight = cm.layoutTextOnPath({text: "abcdef", path: "M 0 100 L 400 100", fontSize: 16, repeat: false});
    for (const item of straight.texts) expect(item.angle).toBeCloseTo(0, 6);
  });

  test("glyphs follow the path in order, left to right along a straight path", () => {
    const {texts} = cm.layoutTextOnPath({text: "abcdef", path: "M 0 100 L 400 100", fontSize: 16, repeat: false});
    expect(texts.map((d) => d.text).join("")).toBe("abcdef");
    for (let i = 1; i < texts.length; i++) expect(texts[i].x).toBeGreaterThan(texts[i - 1].x);
  });

  test("startOffset shifts the first glyph, and a fraction means a share of the length", () => {
    const base = cm.layoutTextOnPath({text: "abc", path: circle, fontSize: 16, repeat: false});
    const moved = cm.layoutTextOnPath({text: "abc", path: circle, fontSize: 16, repeat: false, startOffset: 50});
    expect(moved.texts[0].distance - base.texts[0].distance).toBeCloseTo(50, 6);

    const half = cm.layoutTextOnPath({text: "abc", path: circle, fontSize: 16, repeat: false, startOffset: 0.5});
    expect(half.texts[0].distance).toBeCloseTo(half.length / 2 + half.texts[0].width / 2, 6);
  });

  test("repeat fills the path; without it the text is placed once", () => {
    const once = cm.layoutTextOnPath({text: "abc", path: circle, fontSize: 16, repeat: false});
    const looped = cm.layoutTextOnPath({text: "abc", path: circle, fontSize: 16, repeat: true});
    expect(once.texts).toHaveLength(3);
    expect(looped.texts.length).toBeGreaterThan(once.texts.length);
  });

  test("reverse walks the other way, so the glyphs run backwards in space", () => {
    const forward = cm.layoutTextOnPath({text: "abcdef", path: "M 0 100 L 400 100", fontSize: 16, repeat: false});
    const backward = cm.layoutTextOnPath({
      text: "abcdef",
      path: "M 0 100 L 400 100",
      fontSize: 16,
      repeat: false,
      reverse: true,
    });
    expect(backward.texts[0].x).toBeGreaterThan(forward.texts[0].x);
    for (let i = 1; i < backward.texts.length; i++) expect(backward.texts[i].x).toBeLessThan(backward.texts[i - 1].x);
  });

  test("side offsets the glyphs off the path, in opposite directions", () => {
    const options = {text: "abcdef", path: "M 0 100 L 400 100", fontSize: 20, repeat: false};
    const centre = cm.layoutTextOnPath(options);
    const outside = cm.layoutTextOnPath({...options, side: "outside"});
    const inside = cm.layoutTextOnPath({...options, side: "inside"});

    expect(Math.abs(outside.texts[0].y - centre.texts[0].y)).toBeCloseTo(10, 6);
    expect(outside.texts[0].y - centre.texts[0].y).toBeCloseTo(centre.texts[0].y - inside.texts[0].y, 6);
  });

  test("text that covers no ground stops instead of repeating forever", () => {
    // A repeating walk over text that advances nothing would never reach the end of the path.
    // In a browser that happens with zero-width characters; the mock here measures every code
    // point at 8px, so the same condition is reached by cancelling the advance with spacing.
    const cancelled = cm.layoutTextOnPath({text: "abc", path: circle, fontSize: 16, repeat: true, spacing: -8});
    expect(cancelled.texts.length).toBeLessThan(10);

    const backwards = cm.layoutTextOnPath({text: "abc", path: circle, fontSize: 16, repeat: true, spacing: -1000});
    expect(backwards.texts.length).toBeLessThan(10);
  });

  test("outside really is outside a closed ring, whichever way it is walked", () => {
    const radius = (item) => Math.hypot(item.x - 200, item.y - 200);
    const mean = (items) => items.reduce((sum, item) => sum + radius(item), 0) / items.length;

    for (const reverse of [false, true]) {
      const options = {text: "abcdefgh ", path: circle, fontSize: 20, reverse};
      expect(mean(cm.layoutTextOnPath({...options, side: "outside"}).texts)).toBeGreaterThan(100);
      expect(mean(cm.layoutTextOnPath({...options, side: "inside"}).texts)).toBeLessThan(100);
    }
  });

  test("an open path is accepted, which layoutTextInPath cannot express", () => {
    const {texts, length} = cm.layoutTextOnPath({
      text: "wave",
      path: "M 10 80 Q 95 10 180 80",
      fontSize: 16,
      repeat: false,
    });
    expect(length).toBeGreaterThan(170);
    expect(texts.map((d) => d.text).join("")).toBe("wave");
  });
});

describe("inset", () => {
  const path = cm.pathCircle(150, 150, 120);

  function edgesOf(d) {
    const edges = [];
    for (const points of pointsOnPath(d)) {
      for (let i = 1; i < points.length; i++) edges.push([points[i - 1], points[i]]);
    }
    return edges;
  }

  function distanceToBoundary([x, y], edges) {
    return Math.min(
      ...edges.map(([p, q]) => {
        const dx = q[0] - p[0];
        const dy = q[1] - p[1];
        const lengthSquared = dx * dx + dy * dy;
        const t = lengthSquared ? Math.max(0, Math.min(1, ((x - p[0]) * dx + (y - p[1]) * dy) / lengthSquared)) : 0;
        return Math.hypot(x - (p[0] + t * dx), y - (p[1] + t * dy));
      }),
    );
  }

  test("holds the fill the given distance away from the edge, where inset 0 does not", () => {
    const edges = edgesOf(path);
    const nearest = (inset) => {
      const {lines} = cm.layoutTextInPath({text: "hello world ".repeat(20), path, fontSize: 12, inset});
      return Math.min(...lines.flat().map((point) => distanceToBoundary(point, edges)));
    };

    // Without it the hachure lines run right up to the boundary.
    expect(nearest(0)).toBeLessThan(1);
    expect(nearest(30)).toBeGreaterThanOrEqual(30 - 1e-6);
  });

  test("defaults to off, leaving the fill untouched", () => {
    const options = {text: "hello world ".repeat(20), path, fontSize: 12};
    expect(cm.layoutTextInPath(options).lines).toStrictEqual(cm.layoutTextInPath({...options, inset: 0}).lines);
  });
});
