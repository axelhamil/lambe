import type { ContentScriptContext } from "wxt/utils/content-script-context";
import { createShadowRootUi } from "wxt/utils/content-script-ui/shadow-root";
import dotCss from "../../presentation/pages/dot/dot.css?raw";
import {
  mountPageControl,
  type PageControl,
  type PageControlDeps,
} from "../../presentation/pages/dot/page-control";
import { mountPassageMarks } from "../../presentation/pages/passage/passage-marks";
import passageMarksCss from "../../presentation/pages/passage/passage-marks.css?raw";
import dotFaceCss from "../../presentation/shell/brand/dot-face.css?raw";
import paletteCss from "../../presentation/shell/brand/palette.css?raw";
import type { PageParts } from "../adapters/shown-page";

interface MountedControl {
  control: PageControl;
  unsubscribe(): void;
}

export async function buildPageControl(
  ctx: ContentScriptContext,
  { page, surface }: PageParts,
  deps: PageControlDeps,
  asked: () => boolean,
): Promise<PageControl> {
  const ui = await createShadowRootUi<MountedControl>(ctx, {
    name: "lambe-dot",
    css: [paletteCss, dotFaceCss, dotCss, passageMarksCss].join("\n"),
    mode: "open",
    position: "inline",
    anchor: () => document.documentElement,
    onMount: (_container, shadow) => {
      const control = mountPageControl(shadow, deps);
      const marks = mountPassageMarks(shadow, {
        boxOf: (id) => surface.boxOf(id),
        groundAt: deps.groundAt,
      });
      const stops = [
        page.status.subscribe((state) => control.render(state, asked())),
        page.status.followPassages((waiting) => marks.show(waiting)),
        marks.destroy,
      ];

      control.render(page.status.state(), asked());

      return { control, unsubscribe: () => stops.forEach((stop) => void stop()) };
    },
    onRemove: (mounted) => {
      mounted?.unsubscribe();
      mounted?.control.destroy();
    },
  });

  ui.mount();

  if (ui.mounted === undefined) throw new Error("The page control did not mount.");

  return ui.mounted.control;
}
