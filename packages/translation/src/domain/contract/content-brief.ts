import type { Option } from "@lambe/kernel/option";
import type { LanguageCode } from "../language/value-objects/language-code.vo";

export interface PageBrief {
  kind: "page";
  host: string;
  url: string;
  title: string;
  description: string;
  headings: string[];
  sourceLanguage: Option<LanguageCode>;
}

export interface VideoBrief {
  kind: "captions";
  host: string;
  url: string;
  title: string;
  channel: string;
  description: string;
}

export interface KnownLine {
  source: string;
  translation: string;
}

export interface CaptionBrief {
  kind: "captions";
  videoId: string;
  host: string;
  generated: boolean;
  topics: string[];
  preceding: string[];
  known: KnownLine[];
}

export type ContentBrief = PageBrief | CaptionBrief;
