import { LanguageCode } from "../language/value-objects/language-code.vo";

export const language = (code: string): LanguageCode => LanguageCode.create(code).getValue();
