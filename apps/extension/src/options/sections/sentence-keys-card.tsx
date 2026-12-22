import { t } from "../../i18n/t";
import { SENTENCE_KEYS } from "../../youtube/sentence-keys";
import { Card, CardContent } from "../components/ui/card";
import { Field, FieldDescription, FieldTitle } from "../components/ui/field";
import { Kbd } from "../components/ui/kbd";

export function SentenceKeysCard() {
  return (
    <Card>
      <CardContent>
        <Field>
          <FieldTitle>{t("options.youtube.sentenceTitle")}</FieldTitle>
          <div className="flex flex-wrap gap-x-gutter gap-y-inline">
            {SENTENCE_KEYS.map(({ key, label }) => (
              <span key={key} className="flex items-center gap-inline">
                <Kbd>{key}</Kbd>
                {t(label)}
              </span>
            ))}
          </div>
          <FieldDescription>{t("options.youtube.sentenceHint")}</FieldDescription>
        </Field>
      </CardContent>
    </Card>
  );
}
