import {pointsOnPath} from "points-on-path";
import {hachureLines} from "hachure-fill";
import {insetLines} from "./inset.js";

/**
 * Remembers only the most recent call.
 *
 * A growing cache would suit a fixed set of shapes, but a path is often rebuilt every frame —
 * the yin-yang demo does — and each new string would be kept forever. One slot gives the same
 * win where it is wanted, re-rendering the same shape, and costs nothing when the shape moves.
 */
function useLastMemo(fn) {
  let key;
  let value;
  const memoized = (...args) => {
    const next = JSON.stringify(args);
    if (next !== key) {
      key = next;
      value = fn(...args);
    }
    return value;
  };
  const clear = () => {
    key = undefined;
    value = undefined;
  };
  return [memoized, clear];
}

/** Memoized lines computation (pointsOnPath + hachureLines + insetLines). */
export const [linesMemo, clearLinesMemo] = useLastMemo((path, lineHeight, angle, inset) => {
  const points = pointsOnPath(path);
  return insetLines(hachureLines(points, lineHeight, angle), points, inset);
});
