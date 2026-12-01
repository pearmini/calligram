import {clearCache} from "@chenglou/pretext";
import {clearPrepareMemo, clearLinesMemo} from "./prepareMemo.js";

export function clearTextCache() {
  clearPrepareMemo();
  clearLinesMemo();
  clearCache();
}
