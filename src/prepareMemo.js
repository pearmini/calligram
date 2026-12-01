import {pointsOnPath} from "points-on-path";
import {hachureLines} from "hachure-fill";
import {prepareText} from "./prepareText.js";
import {insetLines} from "./inset.js";

export function useMemo(fn) {
  const cache = new Map();
  const memoized = (...args) => {
    const key = JSON.stringify(args);
    if (cache.has(key)) return cache.get(key);
    const value = fn(...args);
    cache.set(key, value);
    return value;
  };
  const clear = () => cache.clear();
  return [memoized, clear];
}

/** Memoized `prepare` for `layoutTextInPath`. */
export const [prepareMemo, clearPrepareMemo] = useMemo((text, opts) => prepareText(text, opts));

/** Memoized lines computation (pointsOnPath + hachureLines + insetLines). */
export const [linesMemo, clearLinesMemo] = useMemo((path, lineHeight, angle, inset) => {
  const roundedLH = Math.round(lineHeight);
  const points = pointsOnPath(path);
  return insetLines(hachureLines(points, roundedLH, angle), points, inset);
});
