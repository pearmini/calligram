import {pointsOnPath} from "points-on-path";
import {hachureLines} from "hachure-fill";
import {insetLines} from "./inset.js";
import {useMemo} from "./memo.js";

/** Memoized lines computation (pointsOnPath + hachureLines + insetLines). */
export const [linesMemo, clearLinesMemo] = useMemo((path, lineHeight, angle, inset) => {
  const points = pointsOnPath(path);
  return insetLines(hachureLines(points, lineHeight, angle), points, inset);
});
