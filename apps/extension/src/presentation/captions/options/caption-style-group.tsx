import {
  CAPTION_BACKGROUNDS,
  CAPTION_SIZES,
  type CaptionStyle,
} from "@lambe/settings/domain/captions/caption-style";
import { SettingsGroup } from "../../shell/form/settings-group";
import { StepSelect } from "../../shell/form/step-select";
import {
  CAPTION_BACKGROUND_LABEL,
  CAPTION_SIZE_LABEL,
} from "../../shell/i18n/caption-style-labels";
import { t } from "../../shell/i18n/t";
import { useOptions } from "../../shell/options-page/options-context";
import { useSavedChange } from "../../shell/options-page/saved-toast";
import { CaptionPreview } from "./caption-preview";

export function CaptionStyleGroup() {
  const { loaded } = useOptions();
  const save = useSavedChange();
  const { captionStyle } = loaded.settings;

  const change = (style: Partial<Pick<CaptionStyle, "size" | "background">>): void =>
    save({ kind: "caption-style", style }, t("options.youtube.styleSaved"));

  return (
    <SettingsGroup title={t("options.youtube.styleTitle")} hint={t("options.youtube.styleHint")}>
      <CaptionPreview style={captionStyle} />
      <StepSelect
        id="caption-size"
        label={t("youtube.size.label")}
        hint={t("options.youtube.sizeHint")}
        value={captionStyle.size}
        steps={CAPTION_SIZES}
        stepLabel={CAPTION_SIZE_LABEL}
        onChange={(size) => change({ size })}
      />
      <StepSelect
        id="caption-background"
        label={t("youtube.background.label")}
        hint={t("options.youtube.backgroundHint")}
        value={captionStyle.background}
        steps={CAPTION_BACKGROUNDS}
        stepLabel={CAPTION_BACKGROUND_LABEL}
        onChange={(background) => change({ background })}
      />
    </SettingsGroup>
  );
}
