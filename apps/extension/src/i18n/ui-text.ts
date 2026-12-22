import { type RenderableError, renderError } from "./render-error";
import { type MessageKey, t } from "./t";

export interface UiText {
  translate(key: MessageKey, ...substitutions: string[]): string;
  renderError(error: RenderableError): string;
  number(value: number): string;
}

export const catalogUiText: UiText = {
  translate: (key, ...substitutions) => t(key, ...substitutions),
  renderError: (error) => renderError(error),
  number: (value) => new Intl.NumberFormat(chrome.i18n.getUILanguage()).format(value),
};
