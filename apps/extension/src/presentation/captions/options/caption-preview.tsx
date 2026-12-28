import type { CaptionStyle } from "@lambe/settings/domain/captions/caption-style";
import { t } from "../../shell/i18n/t";
import overlayCss from "../overlay/caption-overlay.css?raw";

export interface CaptionPreviewProps {
  style: CaptionStyle;
}

function drawPlayer(host: HTMLElement | null): void {
  if (host === null || host.shadowRoot !== null) return;

  const css = document.createElement("style");
  const captions = document.createElement("div");
  const line = document.createElement("div");

  css.textContent = overlayCss;
  captions.className = "captions";
  line.className = "line";
  line.textContent = t("options.youtube.previewLine");
  captions.append(line);
  host.attachShadow({ mode: "open" }).append(css, captions);
}

export function CaptionPreview({ style: { size, background } }: CaptionPreviewProps) {
  return (
    <figure
      role="img"
      aria-label={t("options.youtube.previewLabel")}
      className="relative h-44 overflow-hidden rounded-md bg-linear-to-b from-neutral-900 to-neutral-400 scheme-dark"
    >
      <div
        ref={drawPlayer}
        data-size={size}
        data-background={background}
        data-controls="hidden"
        className="[--lambe-caption-largest:max(24px,4cqw)] [--lambe-caption-normal:max(15px,2.4cqw)] [--lambe-caption-x:0.5] [--lambe-caption-y:0.86]"
      />
    </figure>
  );
}
