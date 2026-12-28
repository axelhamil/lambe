import type { Option } from "@lambe/kernel/option";
import type { LanguageCode } from "../language/value-objects/language-code.vo";
import type { CachePolicy } from "./cache-policy";
import type { ContentBrief } from "./content-brief";
import type { SegmentRequest } from "./segment";
import type { Surroundings } from "./surroundings";

export interface BatchRequest {
  segments: SegmentRequest[];
  source: Option<LanguageCode>;
  target: LanguageCode;
  brief: ContentBrief;
  cachePolicy: CachePolicy;
  surroundings?: Surroundings | undefined;
}
