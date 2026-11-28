import {pointsOnPath} from "points-on-path";
import {prepareMemo} from "./prepareMemo.js";

const RAD_TO_DEG = 180 / Math.PI;

let graphemeSegmenter = null;

/** The same segmenter Pretext uses internally, so our splits match its measured widths. */
function graphemesOf(string) {
  graphemeSegmenter ??= new Intl.Segmenter(undefined, {granularity: "grapheme"});
  return [...graphemeSegmenter.segment(string)].map((d) => d.segment);
}

/**
 * Walks a prepared value and yields one {text, width} per grapheme.
 *
 * Pretext exposes no per-character API, but a prepared value carries enough to reconstruct one:
 * `breakableWidths[i]` holds the grapheme widths of word-like runs, and every other segment is
 * a single grapheme whose width is `widths[i]`.
 *
 * A multi-character segment that is not word-like — a run like `...` or `???`, which Pretext
 * keeps whole — has no per-grapheme widths. Splitting it and sharing the measured width evenly
 * keeps the advance exact and lets the marks follow the curve; left whole, the run would rotate
 * as one rigid block.
 */
function graphemesWithWidths(prepared) {
  const out = [];
  const {segments, widths, breakableWidths} = prepared;
  for (let i = 0; i < segments.length; i++) {
    const segment = segments[i];
    const perGrapheme = breakableWidths?.[i];
    if (perGrapheme) {
      const parts = graphemesOf(segment);
      // Trust the widths array only when it lines up with our own segmentation.
      if (parts.length === perGrapheme.length) {
        for (let j = 0; j < parts.length; j++) out.push({text: parts[j], width: perGrapheme[j]});
        continue;
      }
    }
    const parts = graphemesOf(segment);
    if (parts.length > 1) {
      const share = widths[i] / parts.length;
      for (const part of parts) out.push({text: part, width: share});
      continue;
    }
    out.push({text: segment, width: widths[i]});
  }
  return out;
}

/**
 * Resolves the font, preferring an explicit option, then the font a supplied `prepared` was
 * measured at. Falling back to the defaults when `prepared` says otherwise would offset and
 * report a size the glyph widths were never measured with.
 */
function resolveFont(options, prepared) {
  return {
    fontSize: options.fontSize ?? prepared?.fontSize ?? 16,
    fontFamily: options.fontFamily ?? prepared?.fontFamily ?? "Inter",
    fontStyle: options.fontStyle ?? prepared?.fontStyle ?? "normal",
    fontVariant: options.fontVariant ?? prepared?.fontVariant ?? "normal",
    fontWeight: options.fontWeight ?? prepared?.fontWeight ?? "normal",
  };
}

/**
 * Where to begin along one subpath.
 *
 * A number is a distance in px and a `"50%"` string is a share of *this* subpath, which is what
 * the docs promise and what makes a compound path behave: a share of the combined length would
 * push past the end of the shorter rings and leave them empty. A closed ring wraps, so a
 * negative offset turns the start backwards rather than placing glyphs off the path; an open
 * path has nowhere to wrap to, so it clamps.
 */
function resolveStartOffset(startOffset, measured) {
  const percent = typeof startOffset === "string" && startOffset.trim().endsWith("%");
  const distance = percent ? (parseFloat(startOffset) / 100) * measured.length : Number(startOffset) || 0;
  if (!measured.closed) return Math.max(0, distance);
  const wrapped = distance % measured.length;
  return wrapped < 0 ? wrapped + measured.length : wrapped;
}

/** Cumulative lengths along a polyline, so a distance can be turned into a point and a tangent. */
function measurePolyline(points) {
  const lengths = [0];
  for (let i = 1; i < points.length; i++) {
    const [x1, y1] = points[i - 1];
    const [x2, y2] = points[i];
    lengths.push(lengths[i - 1] + Math.hypot(x2 - x1, y2 - y1));
  }
  return {points, lengths, length: lengths[lengths.length - 1], closed: isClosed(points)};
}

/** The point at distance `d` along a measured polyline, with the angle of the segment it lands on. */
function pointAt(measured, d) {
  const {points, lengths} = measured;
  let lo = 0;
  let hi = lengths.length - 1;
  while (lo < hi - 1) {
    const mid = (lo + hi) >> 1;
    if (lengths[mid] <= d) lo = mid;
    else hi = mid;
  }
  const span = lengths[hi] - lengths[lo];
  const t = span ? (d - lengths[lo]) / span : 0;
  const [x1, y1] = points[lo];
  const [x2, y2] = points[hi];
  return {x: x1 + (x2 - x1) * t, y: y1 + (y2 - y1) * t, angle: Math.atan2(y2 - y1, x2 - x1)};
}

/** Positive when the ring winds clockwise in SVG's y-down space, which is where its inside is. */
function signedArea(points) {
  let sum = 0;
  for (let i = 1; i < points.length; i++) {
    const [x1, y1] = points[i - 1];
    const [x2, y2] = points[i];
    sum += x1 * y2 - x2 * y1;
  }
  return sum / 2;
}

/**
 * Whether to walk this subpath backwards.
 *
 * Text follows the direction the path was drawn in, so a path authored right-to-left comes out
 * mirrored. Reversing the walk fixes the whole run; rotating each glyph on its own does not —
 * that leaves every letter upright but the word still spelled backwards.
 *
 * "auto" only helps an open path, where there is a net direction to read. A closed ring has no
 * natural start, so it is left alone and `reverse: true` is there to turn it the other way.
 */
function shouldReverse(points, reverse) {
  if (reverse !== "auto") return reverse === true;
  if (isClosed(points)) return false;
  return points[points.length - 1][0] < points[0][0];
}

function isClosed(points) {
  const [x1, y1] = points[0];
  const [x2, y2] = points[points.length - 1];
  return Math.hypot(x2 - x1, y2 - y1) < 1e-9;
}

export function layoutTextOnPath({
  text,
  fontSize,
  fontFamily,
  fontStyle,
  fontVariant,
  fontWeight,
  path,
  prepared,
  startOffset = 0,
  repeat = true,
  side = "center",
  reverse = "auto",
  spacing = 0,
}) {
  const font = resolveFont({fontSize, fontFamily, fontStyle, fontVariant, fontWeight}, prepared);
  prepared ??= prepareMemo(text, font);
  const subpaths = pointsOnPath(path)
    .filter((points) => points.length > 1)
    .map((points) => (shouldReverse(points, reverse) ? [...points].reverse() : points))
    .map(measurePolyline)
    .filter((measured) => measured.length > 0);

  const length = subpaths.reduce((sum, measured) => sum + measured.length, 0);
  const glyphs = graphemesWithWidths(prepared);
  const texts = [];

  if (!length || !glyphs.length) return {texts, length, ...font, path};

  const offset = parseFloat(font.fontSize) / 2;

  for (const [subpath, measured] of subpaths.entries()) {
    // Resolved per subpath: every ring of a compound path starts at its own offset.
    const start = resolveStartOffset(startOffset, measured);
    // Which way is out depends on the winding. An open path has no inside, so "outside" is
    // the right of travel in y-down coordinates: travelling east, it sits to the south.
    const outward = isClosed(measured.points) && signedArea(measured.points) > 0 ? -1 : 1;

    let d = start;
    let i = 0;
    // Where the current pass over the text began. Text made only of zero-width characters, or
    // cancelled out by a negative `spacing`, covers no ground, and repeating it would never end.
    let passStart = d;
    while (d < measured.length) {
      if (i >= glyphs.length) {
        if (!repeat || d <= passStart) break;
        passStart = d;
        i = 0;
      }
      const glyph = glyphs[i++];
      const advance = glyph.width + spacing;
      if (glyph.text.trim() === "") {
        d += advance;
        continue;
      }
      if (d + glyph.width > measured.length) break;

      const at = pointAt(measured, d + glyph.width / 2);
      const angle = at.angle * RAD_TO_DEG;
      const away = side === "outside" ? outward : side === "inside" ? -outward : 0;
      const normal = at.angle + Math.PI / 2;
      texts.push({
        text: glyph.text,
        width: glyph.width,
        subpath,
        distance: d + glyph.width / 2,
        x: at.x + away * offset * Math.cos(normal),
        y: at.y + away * offset * Math.sin(normal),
        angle,
      });
      d += advance;
    }
  }

  return {texts, length, ...font, path};
}
