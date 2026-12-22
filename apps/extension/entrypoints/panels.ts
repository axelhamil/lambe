import { defineUnlistedScript } from "wxt/utils/define-unlisted-script";
import { createPanelKit } from "../src/panels/create-panel-kit";
import { addGeist } from "../src/panels/geist";
import panelsCss from "../src/panels/panels.css?inline";
import { shadowCss } from "../src/panels/shadow-css";

export default defineUnlistedScript(() => {
  if (globalThis.lambePanels !== undefined) return;

  addGeist(document.fonts);
  globalThis.lambePanels = createPanelKit(shadowCss(panelsCss));
});
