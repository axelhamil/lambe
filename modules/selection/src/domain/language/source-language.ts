import type { Option } from "@lambe/kernel/option";
import type { LanguageCode } from "@lambe/translation/domain/language/value-objects/language-code.vo";

export function sourceLanguageAmong(
  own: Option<LanguageCode>,
  page: Option<LanguageCode>,
): Option<LanguageCode> {
  const alike = own.flatMap((code) =>
    page.filter((declared) => declared.sharesPrimarySubtagWith(code)),
  );

  return own.isNone() || alike.isSome() ? page : own;
}
