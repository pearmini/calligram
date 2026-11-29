import * as cm from "../../src/index.js";
import {renderPretext} from "../helpers.js";

export function onpathCircle() {
  const path = cm.pathCircle(200, 200, 150);
  const layout = cm.layoutTextOnPath({
    text: "AGI 春天到了 · ",
    fontSize: 16,
    fontFamily: "Inter",
    path,
    reverse: true,
  });
  return renderPretext({...layout, lines: []});
}
