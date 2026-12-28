import { chromeHostAccess } from "@lambe/access/infrastructure/chrome/chrome-host-access";
import { useMemo } from "react";
import { t } from "../../i18n/t";
import { Button } from "../../ui/components/button";
import { Kbd } from "../../ui/components/kbd";
import { SENTENCE_KEYS } from "../../youtube/sentence-keys";
import { SettingRow } from "../setting-row";
import { SettingsGroup } from "../settings-group";
import { SwitchField } from "../switch-field";
import { useGrantedOrigins } from "../use-granted-origins";
import { useSettings } from "../use-settings";
import { AlwaysStartField, StartChannelsGroup } from "./caption-start-groups";
import { CaptionStyleGroup } from "./caption-style-group";
import { ChangeNotice, PermissionMissing, useChangeFeedback } from "./permission-feedback";
import { lacksEmbeds, youtubeModel, youtubeState } from "./youtube-model";

function SentenceKeysGroup() {
  return (
    <SettingsGroup title={t("options.youtube.keysTitle")}>
      <SettingRow
        label={t("options.youtube.sentenceTitle")}
        hint={t("options.youtube.sentenceHint")}
      >
        <ul className="flex flex-wrap gap-x-4 gap-y-2">
          {SENTENCE_KEYS.map(({ key, label }) => (
            <li key={key} className="flex items-center gap-2">
              <Kbd>{key}</Kbd>
              {t(label)}
            </li>
          ))}
        </ul>
      </SettingRow>
    </SettingsGroup>
  );
}

export function YoutubeSection() {
  const { loaded, update } = useSettings();
  const granted = useGrantedOrigins();
  const { notice, follow } = useChangeFeedback();
  const model = useMemo(() => youtubeModel({ access: chromeHostAccess, update }), [update]);
  const state = youtubeState(loaded.settings, granted.unwrapOr([]));
  const missing = granted.isSome() && state.permissionMissing;

  const embedsClosed = granted.isSome() && lacksEmbeds(loaded.settings, granted.unwrap());

  return (
    <>
      <ChangeNotice notice={notice} />
      <SettingsGroup title={t("options.youtube.captionsTitle")}>
        <SwitchField
          id="youtube-captions"
          label={t("options.youtube.enableLabel")}
          description={t("options.youtube.enableHint")}
          checked={state.on}
          onCheckedChange={(on) =>
            follow(model.setEnabled(on), t(on ? "options.youtube.on" : "options.youtube.off"))
          }
        >
          {missing && <PermissionMissing onRegrant={() => follow(model.setEnabled(true))} />}
        </SwitchField>
        {embedsClosed && (
          <SettingRow
            label={t("options.youtube.embedsTitle")}
            hint={t("options.youtube.embedsHint")}
          >
            <Button
              size="sm"
              variant="outline"
              onClick={() => follow(model.allowEmbeds(), t("options.youtube.embedsAllowed"))}
            >
              {t("options.youtube.embedsAllow")}
            </Button>
          </SettingRow>
        )}
        {state.on && <AlwaysStartField />}
      </SettingsGroup>
      {state.on && (
        <>
          <CaptionStyleGroup />
          <SentenceKeysGroup />
          <StartChannelsGroup />
        </>
      )}
    </>
  );
}
