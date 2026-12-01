import {prepareText} from "./prepareText.js";
import {useMemo} from "./memo.js";

/** Memoized `prepare` for the layout functions. */
export const [prepareMemo, clearPrepareMemo] = useMemo((text, opts) => prepareText(text, opts));
