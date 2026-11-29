import * as cm from "../../src/index.js";
import {renderPretext} from "../helpers.js";

// The combined case: the inset is what keeps the two bodies of text apart.
export function onpathFilledAndOutlined() {
  const path = cm.pathCircle(200, 200, 150);
  const edge = cm.layoutTextOnPath({text: "EDGE · ", fontSize: 18, fontFamily: "Inter", path, reverse: true});
  const body = cm.layoutTextInPath({
    text: "AGI 春天到了 ",
    fontSize: 12,
    fontFamily: "Inter",
    path,
    inset: (12 + 18) / 2,
  });
  return renderPretext({...body, texts: [...body.texts, ...edge.texts]});
}
