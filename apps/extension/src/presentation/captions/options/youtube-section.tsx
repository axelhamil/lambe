import { lacksEmbeds, youtubeState } from "@lambe/access/domain/access-state";
import {
  ChangeNotice,
  PermissionMissing,
  useChangeFeedback,
} from "../../access/permission-feedback";
import { useGrantedOrigins } from "../../access/use-granted-origins";
import { SettingRow } from "../../shell/form/setting-row";
import { SettingsGroup } from "../../shell/form/settings-group";
import { SwitchField } from "../../shell/form/switch-field";
import { t } from "../../shell/i18n/t";
import { useOptions } from "../../shell/options-page/options-context";
import { Button } from "../../shell/ui/components/button";
import { Kbd } from "../../shell/ui/components/kbd";
import { SENTENCE_KEYS } from "../player/sentence-keys";
import { AlwaysStartField, StartChannelsGroup } from "./caption-start-groups";
import { CaptionStyleGroup } from "./caption-style-group";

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
  const { loaded, actions } = useOptions();
  const granted = useGrantedOrigins();
  const { notice, follow } = useChangeFeedback();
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
            follow(
              actions.switchYoutubeCaptions.execute(on),
              t(on ? "options.youtube.on" : "options.youtube.off"),
            )
          }
        >
          {missing && (
            <PermissionMissing
              onRegrant={() => follow(actions.switchYoutubeCaptions.execute(true))}
            />
          )}
        </SwitchField>
        {embedsClosed && (
          <SettingRow
            label={t("options.youtube.embedsTitle")}
            hint={t("options.youtube.embedsHint")}
          >
            <Button
              size="sm"
              variant="outline"
              onClick={() =>
                follow(actions.allowYoutubeEmbeds.execute(), t("options.youtube.embedsAllowed"))
              }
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
