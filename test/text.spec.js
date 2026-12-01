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

  test("startOffset is a distance in px, or a percentage string", () => {
    const base = cm.layoutTextOnPath({text: "abc", path: circle, fontSize: 16, repeat: false});
    const moved = cm.layoutTextOnPath({text: "abc", path: circle, fontSize: 16, repeat: false, startOffset: 50});
    expect(moved.texts[0].distance - base.texts[0].distance).toBeCloseTo(50, 6);

    const half = cm.layoutTextOnPath({text: "abc", path: circle, fontSize: 16, repeat: false, startOffset: "50%"});
    expect(half.texts[0].distance).toBeCloseTo(half.length / 2 + half.texts[0].width / 2, 6);

    // Numbers near 1 used to be read as fractions, which silently emptied the result.
    for (const startOffset of [0.999, 1]) {
      expect(
        cm.layoutTextOnPath({text: "abc", path: circle, fontSize: 16, repeat: false, startOffset}).texts,
      ).toHaveLength(3);
    }
  });

  test("a negative offset wraps a closed ring and clamps an open path", () => {
    const wrapped = cm.layoutTextOnPath({text: "abc", path: circle, fontSize: 16, repeat: false, startOffset: "-25%"});
    expect(wrapped.texts[0].distance).toBeGreaterThan(wrapped.length * 0.7);

    // An open path has nowhere to wrap to, so glyphs must not fly off the start of it.
    const line = {text: "abc", path: "M 0 0 L 400 0", fontSize: 16, repeat: false};
    const clamped = cm.layoutTextOnPath({...line, startOffset: "-50%"});
    for (const item of clamped.texts) expect(item.x).toBeGreaterThanOrEqual(0);
  });

  test("every subpath of a compound path is laid out, each from its own offset", () => {
    const rings = cm.pathCircle(200, 200, 100) + " " + cm.pathCircle(200, 200, 40);
    const {texts} = cm.layoutTextOnPath({text: "abcdef", path: rings, fontSize: 16, startOffset: "50%"});

    // A share of the combined length would overshoot the small ring and leave it empty.
    const subpaths = new Set(texts.map((d) => d.subpath));
    expect(subpaths).toEqual(new Set([0, 1]));

    // Two separate circles, same trap.
    const apart = cm.pathCircle(100, 100, 80) + " " + cm.pathCircle(300, 100, 80);
    expect(
      cm.layoutTextOnPath({text: "abc", path: apart, fontSize: 16, startOffset: "50%"}).texts.length,
    ).toBeGreaterThan(0);
  });

  test("a run of punctuation bends instead of rotating as one block", () => {
    const {texts} = cm.layoutTextOnPath({text: "...", path: circle, fontSize: 16, repeat: false});

    // Pretext keeps "..." as one non-word-like segment with no per-grapheme widths.
    expect(texts).toHaveLength(3);
    expect(new Set(texts.map((d) => d.angle)).size).toBe(3);
    // Sharing the measured width keeps the advance exactly as Pretext measured it.
    expect(texts.reduce((sum, d) => sum + d.width, 0)).toBeCloseTo(24, 6);
  });

  test("a supplied prepared value sets the font, rather than the defaults", () => {
    const prepared = cm.prepareText("abc", {fontSize: 40, fontFamily: "Inter"});
    const layout = cm.layoutTextOnPath({
      text: "abc",
      path: "M 0 100 L 400 100",
      prepared,
      repeat: false,
      side: "outside",
    });

    // Reporting 16 here would also mean offsetting by 8px and drawing at the wrong size.
    expect(layout.fontSize).toBe(40);
    expect(layout.texts[0].y - 100).toBeCloseTo(20, 6);
  });

  test("outside is the right of travel on an open path, as documented", () => {
    const east = cm.layoutTextOnPath({text: "ab", path: "M 0 100 L 400 100", fontSize: 20, side: "outside"});
    expect(east.texts[0].y).toBeCloseTo(110, 6);

    const south = cm.layoutTextOnPath({text: "ab", path: "M 100 0 L 100 400", fontSize: 20, side: "outside"});
    expect(south.texts[0].x).toBeCloseTo(90, 6);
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

describe("the fill geometry cache", () => {
  const a = cm.pathCircle(150, 150, 120);
  const b = cm.pathRect(20, 20, 300, 200);
  const options = {text: "hello world ".repeat(10), fontSize: 12, inset: 6};

  test("re-rendering the same shape gives the same lines, in a fresh array", () => {
    const first = cm.layoutTextInPath({...options, path: a});
    const second = cm.layoutTextInPath({...options, path: a});
    expect(second.lines).toStrictEqual(first.lines);
    expect(second.lines).not.toBe(first.lines);
  });

  test("a caller mutating lines cannot corrupt the next layout", () => {
    const first = cm.layoutTextInPath({...options, path: a});
    const count = first.lines.length;
    first.lines.push([
      [0, 0],
      [1, 1],
    ]);
    first.lines[0][0][0] = 9999;

    expect(cm.layoutTextInPath({...options, path: a}).lines).toHaveLength(count);
    expect(cm.layoutTextInPath({...options, path: a}).lines[0][0][0]).not.toBe(9999);
  });

  test("a line height that rounds the same way is one entry", () => {
    const first = cm.layoutTextInPath({...options, path: a, lineHeight: 30.1});
    const second = cm.layoutTextInPath({...options, path: a, lineHeight: 30.4});
    expect(second.lines).toStrictEqual(first.lines);
  });

  test("alternating shapes stay correct, so one slot never returns the other's lines", () => {
    // The yin-yang demo rebuilds its path every frame; a cache must not go stale under that.
    cm.clearTextCache();
    const expected = cm.layoutTextInPath({...options, path: a}).lines;

    cm.layoutTextInPath({...options, path: b});
    const again = cm.layoutTextInPath({...options, path: a}).lines;

    expect(again).toStrictEqual(expected);
  });

  test("clearTextCache drops it", () => {
    const first = cm.layoutTextInPath({...options, path: a});
    cm.clearTextCache();
    const second = cm.layoutTextInPath({...options, path: a});
    expect(second.lines).toStrictEqual(first.lines);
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

  test("a prepared value also sets the font for the fill, and its line height", () => {
    const prepared = cm.prepareText("hello world ".repeat(10), {fontSize: 40, fontFamily: "Inter"});
    const layout = cm.layoutTextInPath({text: "hello world ".repeat(10), path, prepared});

    // 16px rows under 40px text would overlap; the rows must follow the measured size.
    expect(layout.fontSize).toBe(40);
    expect(layout.texts[0].lineHeight).toBeCloseTo(60, 6);
  });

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
