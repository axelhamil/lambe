import type { LanguageCode } from "@lambe/translation/domain/language/value-objects/language-code.vo";
import type { CaptionLine } from "../playback/caption-timeline";
import type { VideoId } from "../sentence/value-objects/video-id.vo";

export type CaptionFileFormat = "srt" | "vtt";

export interface CaptionFile {
  name: string;
  content: string;
}

export interface CaptionFileSource {
  format: CaptionFileFormat;
  lines: CaptionLine[];
  title: string;
  videoId: VideoId;
  language: LanguageCode;
}

interface Cue {
  startMs: number;
  endMs: number;
  text: string;
}

const TITLE_BYTES = 180;

const UNSAFE_IN_NAMES = /[<>:"/\\|?*\p{Cc}\u200e\u200f\u202a-\u202e\u2066-\u2069]+/gu;

const EDGE_DOTS = /^[.\s]+|[.\s]+$/g;

const SRT_MARKUP = /<(?=[a-z/])|\{(?=\\)/gi;

const WORD_JOINER = "\u2060";

const VTT_ENTITIES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;" };

function clock(ms: number, decimal: string): string {
  const whole = Math.max(0, Math.round(ms));
  const pad = (value: number, size = 2): string => `${Math.floor(value)}`.padStart(size, "0");
  const time = [whole / 3_600_000, (whole / 60_000) % 60, (whole / 1000) % 60];

  return `${time.map((part) => pad(part)).join(":")}${decimal}${pad(whole % 1000, 3)}`;
}

function withoutBlankLines(text: string): string {
  return text
    .split(/\r\n|\r|\n/)
    .map((row) => row.trim())
    .filter((row) => row !== "")
    .join("\n");
}

function cuesOf(lines: CaptionLine[]): Cue[] {
  return lines
    .map(({ startMs, endMs, text }) => ({ startMs, endMs, text: withoutBlankLines(text) }))
    .filter(({ startMs, endMs, text }) => text !== "" && Math.round(endMs) > Math.round(startMs))
    .sort((one, other) => one.startMs - other.startMs);
}

function srtOf(cues: Cue[]): string {
  return cues
    .map(({ startMs, endMs, text }, index) => {
      const words = text.replace(SRT_MARKUP, (mark) => `${mark}${WORD_JOINER}`);

      return `${index + 1}\n${clock(startMs, ",")} --> ${clock(endMs, ",")}\n${words}\n`;
    })
    .join("\n");
}

function vttOf(cues: Cue[]): string {
  const blocks = cues.map(({ startMs, endMs, text }) => {
    const words = text.replace(/[&<>]/g, (mark) => VTT_ENTITIES[mark] ?? mark);

    return `${clock(startMs, ".")} --> ${clock(endMs, ".")}\n${words}\n`;
  });

  return ["WEBVTT\n", ...blocks].join("\n");
}

function shortened(title: string): string {
  const encoder = new TextEncoder();
  let bytes = 0;
  let kept = "";

  for (const character of title) {
    bytes += encoder.encode(character).length;

    if (bytes > TITLE_BYTES) break;

    kept += character;
  }

  return kept;
}

function nameOf({ title, videoId, language, format }: CaptionFileSource): string {
  const safe = title
    .normalize("NFC")
    .replace(UNSAFE_IN_NAMES, " ")
    .replace(/\s+/g, " ")
    .replace(EDGE_DOTS, "");
  const name = [shortened(safe).trim(), `[${videoId.value}]`].filter(Boolean).join(" ");

  return `${name}.${language.value}.${format}`;
}

export function captionFile(source: CaptionFileSource): CaptionFile {
  const cues = cuesOf(source.lines);

  return { name: nameOf(source), content: source.format === "srt" ? srtOf(cues) : vttOf(cues) };
}
