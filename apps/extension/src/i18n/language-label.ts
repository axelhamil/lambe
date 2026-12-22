import { languageName } from "@lambe/translation/domain/language/language-name";

export function languageLabel(code: string, uiLanguage: string): string {
  const name = languageName(code, [uiLanguage, "en"]);

  return name.charAt(0).toLocaleUpperCase(uiLanguage) + name.slice(1);
}
