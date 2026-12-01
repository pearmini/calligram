import {clearCache} from "@chenglou/pretext";
import {clearPrepareMemo} from "./prepareMemo.js";
import {clearLinesMemo} from "./linesMemo.js";

export function clearTextCache() {
  clearPrepareMemo();
  clearLinesMemo();
  clearCache();
}
