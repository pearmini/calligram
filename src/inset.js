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

// Enough to make the grid worthwhile on any real shape, few enough to always be cheap.
const MAX_CELLS = 1 << 16;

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

function buildEdgeGrid(edges, inset) {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const [p, q] of edges) {
    if (p[0] < minX) minX = p[0];
    if (q[0] < minX) minX = q[0];
    if (p[1] < minY) minY = p[1];
    if (q[1] < minY) minY = q[1];
    if (p[0] > maxX) maxX = p[0];
    if (q[0] > maxX) maxX = q[0];
    if (p[1] > maxY) maxY = p[1];
    if (q[1] > maxY) maxY = q[1];
  }
  minX -= inset;
  minY -= inset;
  maxX += inset;
  maxY += inset;

  // Cell size follows the inset, but never so fine that the grid itself becomes the cost: a
  // 10⁹-unit shape at inset 0.5 would otherwise want 10¹⁸ cells. Capping the count keeps the
  // grid proportional to the shape, and a coarser grid only means a few more edges to test.
  const span = Math.sqrt(((maxX - minX) * (maxY - minY)) / MAX_CELLS);
  const cellSize = Math.max(inset * 4, span, Number.MIN_VALUE);
  const cols = Math.ceil((maxX - minX) / cellSize) + 1;
  const rows = Math.ceil((maxY - minY) / cellSize) + 1;
  // Keyed by cell, so only occupied ones are stored.
  const cells = new Map();

  for (let i = 0; i < edges.length; i++) {
    const [p, q] = edges[i];
    const c0 = Math.floor((Math.min(p[0], q[0]) - inset - minX) / cellSize);
    const r0 = Math.floor((Math.min(p[1], q[1]) - inset - minY) / cellSize);
    const c1 = Math.floor((Math.max(p[0], q[0]) + inset - minX) / cellSize);
    const r1 = Math.floor((Math.max(p[1], q[1]) + inset - minY) / cellSize);
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        const key = r * cols + c;
        const bucket = cells.get(key);
        if (bucket) bucket.push(i);
        else cells.set(key, [i]);
      }
    }
  }

  return {cells, minX, minY, cellSize, cols, rows};
}

function queryEdgeGrid({cells, minX, minY, cellSize, cols, rows}, x0, y0, x1, y1) {
  const c0 = Math.max(0, Math.floor((x0 - minX) / cellSize));
  const r0 = Math.max(0, Math.floor((y0 - minY) / cellSize));
  const c1 = Math.min(cols - 1, Math.floor((x1 - minX) / cellSize));
  const r1 = Math.min(rows - 1, Math.floor((y1 - minY) / cellSize));
  const seen = new Set();
  const result = [];
  for (let r = r0; r <= r1; r++) {
    for (let c = c0; c <= c1; c++) {
      const cell = cells.get(r * cols + c);
      if (!cell) continue;
      for (let j = 0; j < cell.length; j++) {
        const idx = cell[j];
        if (!seen.has(idx)) {
          seen.add(idx);
          result.push(idx);
        }
      }
    }
  }
  return result;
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

  // An edge with a NaN or Infinity coordinate cannot be measured against, so it is dropped
  // rather than left to poison the comparisons: the fill is simply not constrained by it.
  // Uniform for both, and it means the bounds below are always finite.
  const edges = [];
  for (const points of polylines) {
    for (let i = 1; i < points.length; i++) {
      const [p, q] = [points[i - 1], points[i]];
      if (Number.isFinite(p[0]) && Number.isFinite(p[1]) && Number.isFinite(q[0]) && Number.isFinite(q[1])) {
        edges.push([p, q]);
      }
    }
  }
  if (!edges.length) return lines;

  const grid = buildEdgeGrid(edges, inset);

  const out = [];
  for (const [a, b] of lines) {
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (length < EPSILON) continue;
    const direction = [(b[0] - a[0]) / length, (b[1] - a[1]) / length];

    const nearby = queryEdgeGrid(
      grid,
      Math.min(a[0], b[0]),
      Math.min(a[1], b[1]),
      Math.max(a[0], b[0]),
      Math.max(a[1], b[1]),
    );
    const blocked = [];
    for (let i = 0; i < nearby.length; i++) {
      const [p, q] = edges[nearby[i]];
      const span = edgeSpan(a, direction, p, q, inset);
      if (span) blocked.push(span);
    }
    for (const [start, end] of remaining(blocked, length)) {
      out.push([
        [a[0] + direction[0] * start, a[1] + direction[1] * start],
        [a[0] + direction[0] * end, a[1] + direction[1] * end],
      ]);
    }
  }
  return out;
}
