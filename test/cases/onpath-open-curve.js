import * as cm from "../../src/index.js";
import {renderPretext} from "../helpers.js";

// An open path encloses nothing, so layoutTextInPath can say nothing about it.
export function onpathOpenCurve() {
  const path = "M 20 300 Q 200 40 380 300";
  const layout = cm.layoutTextOnPath({
    text: "text rides an open curve",
    fontSize: 18,
    fontFamily: "Inter",
    path,
    repeat: false,
  });
  return renderPretext({...layout, lines: [], width: 400, height: 340});
}
