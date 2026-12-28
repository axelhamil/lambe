import { defineUnlistedScript } from "wxt/utils/define-unlisted-script";
import { createPanelKit } from "../src/composition/panels/create-panel-kit";
import panelsCss from "../src/composition/panels/panels.css?inline";
import { addGeist } from "../src/presentation/shell/panels/geist";
import { shadowCss } from "../src/presentation/shell/panels/shadow-css";

export default defineUnlistedScript(() => {
  if (globalThis.lambePanels !== undefined) return;

  addGeist(document.fonts);
  globalThis.lambePanels = createPanelKit(shadowCss(panelsCss));
});
