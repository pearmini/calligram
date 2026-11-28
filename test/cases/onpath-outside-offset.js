import * as cm from "../../src/index.js";
import {renderPretext} from "../helpers.js";

export function onpathOutsideOffset() {
  const path = cm.pathRect(80, 80, 240, 180);
  const layout = cm.layoutTextOnPath({
    text: "outside · ",
    fontSize: 14,
    fontFamily: "Inter",
    path,
    side: "outside",
    startOffset: 20,
  });
  return renderPretext({...layout, lines: []});
}
