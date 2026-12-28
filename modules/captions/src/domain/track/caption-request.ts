import { Option } from "@lambe/kernel/option";
import type { BatchRequest } from "@lambe/translation/domain/contract/batch-request";
import type { CaptionBrief, VideoBrief } from "@lambe/translation/domain/contract/content-brief";
import type { SegmentRequest } from "@lambe/translation/domain/contract/segment";
import { toMarkup } from "@lambe/translation/domain/text/markup";
import { knownLinesFor, topicsOf } from "../export/video-terms";
import { type CaptionSentence, segmentIdOf } from "../sentence/caption-sentence";
import type { TranslatedTrack } from "./translated-track";

type CaptionRequest = BatchRequest & { brief: CaptionBrief };

const PRECEDING_SENTENCES = 2;

function segmentOf(sentence: CaptionSentence): SegmentRequest {
  return {
    id: segmentIdOf(sentence),
    markup: toMarkup([{ kind: "text", text: sentence.text }]),
  };
}

function precedingTexts({ sentences }: TranslatedTrack, asked: CaptionSentence[]): string[] {
  const first = asked[0]?.index ?? 0;

  return sentences
    .slice(Math.max(0, first - PRECEDING_SENTENCES), first)
    .map((sentence) => sentence.text);
}

export function captionRequest(
  track: TranslatedTrack,
  video: VideoBrief,
  sentences: CaptionSentence[],
  segments: SegmentRequest[],
): CaptionRequest {
  const { source, target, spoken } = track;

  return {
    segments,
    source: Option.some(source.language),
    target,
    brief: {
      kind: "captions",
      videoId: source.videoId.value,
      host: video.host,
      generated: source.generated,
      topics: topicsOf(video, spoken),
      preceding: precedingTexts(track, sentences),
      known: [],
    },
    cachePolicy: "use",
  };
}

export function firstCaptionRequest(
  track: TranslatedTrack,
  video: VideoBrief,
  sentences: CaptionSentence[],
): BatchRequest {
  const request = captionRequest(track, video, sentences, sentences.map(segmentOf));
  const known = knownLinesFor({
    asked: sentences.map(({ text }) => text),
    topics: request.brief.topics,
    known: track.knownLinesBeside(sentences),
  });

  return { ...request, brief: { ...request.brief, known } };
}
