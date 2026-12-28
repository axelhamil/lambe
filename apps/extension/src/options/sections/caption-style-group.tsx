import {
  CAPTION_BACKGROUNDS,
  CAPTION_SIZES,
  captionStyleSchema,
} from "@lambe/settings/domain/captions/caption-style";
import { z } from "zod/mini";
import { CAPTION_BACKGROUND_LABEL, CAPTION_SIZE_LABEL } from "../../i18n/caption-style-labels";
import { t } from "../../i18n/t";
import { useSavedChange } from "../saved-toast";
import { SettingsGroup } from "../settings-group";
import { StepSelect } from "../step-select";
import { useSettings } from "../use-settings";
import { CaptionPreview } from "./caption-preview";

export function CaptionStyleGroup() {
  const { loaded } = useSettings();
  const save = useSavedChange();
  const { captionStyle } = loaded.settings;

  const change = (next: Record<string, string>): void =>
    save(
      (current) => ({
        ...current,
        captionStyle: z
          .catch(captionStyleSchema, current.captionStyle)
          .parse({ ...current.captionStyle, ...next }),
      }),
      t("options.youtube.styleSaved"),
    );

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
        onChange={(value) => change({ size: value })}
      />
      <StepSelect
        id="caption-background"
        label={t("youtube.background.label")}
        hint={t("options.youtube.backgroundHint")}
        value={captionStyle.background}
        steps={CAPTION_BACKGROUNDS}
        stepLabel={CAPTION_BACKGROUND_LABEL}
        onChange={(value) => change({ background: value })}
      />
    </SettingsGroup>
  );
}
