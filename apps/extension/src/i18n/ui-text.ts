import { type RenderableError, renderError } from "./render-error";
import { type MessageKey, t } from "./t";

export interface UiText {
  translate(key: MessageKey, ...substitutions: string[]): string;
  renderError(error: RenderableError): string;
}

export const catalogUiText: UiText = {
  translate: (key, ...substitutions) => t(key, ...substitutions),
  renderError: (error) => renderError(error),
};
