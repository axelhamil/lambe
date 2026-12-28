import type { CaptionBrief } from "@lambe/translation/domain/contract/content-brief";
import type { LanguageCode } from "@lambe/translation/domain/language/value-objects/language-code.vo";
import { languageLabel } from "./prompt-adapter";

const SPEECH_RECOGNITION_RULE =
  "The captions come from speech recognition: punctuation and capitals may be missing and some words may be misheard. Translate the most likely meaning.";

const KNOWN_LINES_RULE =
  "Lines already translated, for context only. Keep the same words for the same names and terms:";

function knownLines({ known }: CaptionBrief): string[] {
  if (known.length === 0) return [];

  const pairs = known.map(({ source, translation }) => `${source} => ${translation}`);

  return [[KNOWN_LINES_RULE, ...pairs].join("\n")];
}

export function captionContextLines(brief: CaptionBrief, target: LanguageCode): string[] {
  return [
    brief.topics.length === 0 ? "" : `Subjects of the video: ${brief.topics.join(", ")}.`,
    `Each line is one sentence of the video's spoken captions, in playback order. Translate every line on its own line as natural spoken ${languageLabel(target).name}, short enough to read as a subtitle. Do not merge, split or reorder lines.`,
    brief.generated ? SPEECH_RECOGNITION_RULE : "",
    brief.preceding.length === 0
      ? ""
      : `Previous lines, for context only, do not translate them: ${brief.preceding.join(" / ")}`,
    ...knownLines(brief),
  ].filter((line) => line !== "");
}
