/**
 * Shrinks the fill region away from the edge of a shape.
 *
 * Rather than offset the outline — which needs a polygon clipper this package does not carry —
 * each hachure segment is trimmed wherever it comes within `inset` of the boundary. The points
 * within `inset` of one edge form a stadium: a rectangle capped by two half-discs. A stadium is
 * convex, so a straight line crosses it over exactly one interval, which makes each edge cheap
 * to subtract and keeps the result exact for concave shapes and holes alike.
 */

const EPSILON = 1e-9;

/** Where the line `from + s · direction` crosses the disc, as an [enter, exit] span of s. */
function discSpan(from, direction, centre, radius) {
  const fx = from[0] - centre[0];
  const fy = from[1] - centre[1];
  const b = fx * direction[0] + fy * direction[1];
  const c = fx * fx + fy * fy - radius * radius;
  const discriminant = b * b - c;
  if (discriminant <= 0) return null;
  const root = Math.sqrt(discriminant);
  return [-b - root, -b + root];
}

/** Where the line stays within `radius` of the infinite line through the edge, and beside it. */
function slabSpan(from, direction, p, q, radius) {
  const ex = q[0] - p[0];
  const ey = q[1] - p[1];
  const edgeLength = Math.hypot(ex, ey);
  if (edgeLength < EPSILON) return null;
  const ux = ex / edgeLength;
  const uy = ey / edgeLength;

  const fx = from[0] - p[0];
  const fy = from[1] - p[1];

  // Perpendicular offset must stay within ±radius.
  const n0 = fx * -uy + fy * ux;
  const nd = direction[0] * -uy + direction[1] * ux;
  const across = linearSpan(n0, nd, -radius, radius);
  if (!across) return null;

  // Projection along the edge must stay between its endpoints.
  const t0 = fx * ux + fy * uy;
  const td = direction[0] * ux + direction[1] * uy;
  const along = linearSpan(t0, td, 0, edgeLength);
  if (!along) return null;

  const lo = Math.max(across[0], along[0]);
  const hi = Math.min(across[1], along[1]);
  return lo < hi ? [lo, hi] : null;
}

/** The span of s where `value0 + s · slope` stays inside [min, max]. */
function linearSpan(value0, slope, min, max) {
  if (Math.abs(slope) < EPSILON) return value0 >= min && value0 <= max ? [-Infinity, Infinity] : null;
  const a = (min - value0) / slope;
  const b = (max - value0) / slope;
  return slope > 0 ? [a, b] : [b, a];
}

/** The single span of a line that lies within `inset` of one boundary edge. */
function edgeSpan(from, direction, p, q, inset) {
  const spans = [
    discSpan(from, direction, p, inset),
    discSpan(from, direction, q, inset),
    slabSpan(from, direction, p, q, inset),
  ].filter(Boolean);
  if (!spans.length) return null;
  // The stadium is convex, so the pieces touch and the outer bounds are the whole crossing.
  return [Math.min(...spans.map((s) => s[0])), Math.max(...spans.map((s) => s[1]))];
}

/** Subtracts a set of spans from [0, length], returning what survives. */
function remaining(spans, length) {
  const sorted = spans.filter(Boolean).sort((a, b) => a[0] - b[0]);
  const out = [];
  let cursor = 0;
  for (const [start, end] of sorted) {
    if (end <= cursor) continue;
    if (start > cursor) out.push([cursor, Math.min(start, length)]);
    cursor = Math.max(cursor, end);
    if (cursor >= length) break;
  }
  if (cursor < length) out.push([cursor, length]);
  return out.filter(([a, b]) => b - a > EPSILON);
}

/**
 * Trims hachure segments so none comes within `inset` of the boundary.
 *
 * @param {Array} lines hachure segments, as [[x1, y1], [x2, y2]]
 * @param {Array} polylines the flattened path, one point array per subpath
 * @param {number} inset distance to keep clear, in px
 */
export function insetLines(lines, polylines, inset) {
  if (!(inset > 0)) return lines;

  const edges = [];
  for (const points of polylines) {
    for (let i = 1; i < points.length; i++) edges.push([points[i - 1], points[i]]);
  }
  if (!edges.length) return lines;

  const out = [];
  for (const [a, b] of lines) {
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (length < EPSILON) continue;
    const direction = [(b[0] - a[0]) / length, (b[1] - a[1]) / length];

    const blocked = edges.map(([p, q]) => edgeSpan(a, direction, p, q, inset));
    for (const [start, end] of remaining(blocked, length)) {
      out.push([
        [a[0] + direction[0] * start, a[1] + direction[1] * start],
        [a[0] + direction[0] * end, a[1] + direction[1] * end],
      ]);
    }
  }
  return out;
}
