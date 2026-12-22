import { readFile } from "node:fs/promises";
import { parseArgs } from "node:util";
import { Option } from "@lambe/kernel/option";
import { BatchTranslationService } from "../src/application/batch-translation.service";
import { CaptionTranslationService } from "../src/application/caption-translation.service";
import { MODEL_KEEP_ALIVE_MS } from "../src/application/ports/model-memory";
import { ProviderCheckService } from "../src/application/provider-check.service";
import { InMemoryCaptionSurface } from "../src/application/testing/in-memory-caption-surface";
import { spreadOriginal } from "../src/domain/caption/caption-layout";
import { type CaptionQuality, measureCaptions } from "../src/domain/caption/caption-quality";
import type { CaptionLine } from "../src/domain/caption/caption-timeline";
import type { CaptionTrack } from "../src/domain/caption/caption-track";
import { segmentSentences } from "../src/domain/caption/segmentation";
import { LanguageCode } from "../src/domain/language/value-objects/language-code.vo";
import { DEFAULT_GUIDELINES } from "../src/domain/prompt/guidelines";
import { modelProfileOf } from "../src/domain/prompt/model-profile";
import { sha256Hasher } from "../src/infrastructure/hashing/sha256-hasher";
import { AdaptiveConcurrencyProvider } from "../src/infrastructure/providers/adaptive-concurrency-provider";
import { OllamaProvider } from "../src/infrastructure/providers/ollama-provider";
import { parseTimedtext } from "../src/infrastructure/youtube/json3-track";

const OLLAMA_URL = "http://localhost:11434";

const TIMEOUT_MS = 120_000;

const MAX_CONCURRENCY = 4;

const SENTENCES_PER_REQUEST = 6;

const SEGMENTS_PER_BATCH = 8;

const AHEAD_MS = 60_000;

const TRACKS: { name: string; query: Record<string, string> }[] = [
  { name: "manual-en", query: { v: "iG9CE55wbtY", lang: "en" } },
  { name: "asr-punctuated-en", query: { v: "handWritten", lang: "en", kind: "asr" } },
  { name: "asr-en", query: { v: "iG9CE55wbtY", lang: "en", kind: "asr" } },
  { name: "asr-fr", query: { v: "8g5Aif1khO8", lang: "fr", kind: "asr" } },
];

interface NamedTrack {
  name: string;
  track: CaptionTrack;
}

interface Translation {
  lines: CaptionLine[];
  firstLineMs: number;
}

async function loadTrack({ name, query }: (typeof TRACKS)[number]): Promise<NamedTrack> {
  const url = new URL(`../fixtures/youtube/${name}.json3.json`, import.meta.url);
  const params = new URLSearchParams({ ...query, fmt: "json3" });
  const track = parseTimedtext({
    url: `/api/timedtext?${params.toString()}`,
    body: await readFile(url, "utf8"),
  });

  return { name, track: track.getValue() };
}

function percent(part: number, total: number): string {
  return `${Math.round((part * 100) / total)} %`;
}

function cutsOf({ sentences }: CaptionQuality): string {
  return sentences.map(({ cut, total }) => `${cut}/${total}`).unwrapOr("n/a");
}

function rowOf({ name, track }: NamedTrack, lines: CaptionLine[]): Record<string, string | number> {
  const quality = measureCaptions(lines);
  const { captions, readingSpeed, lines: shown, durations, shortGaps, overlaps } = quality;

  return {
    track: name,
    captions,
    "translated in pieces": cutsOf(measureCaptions(segmentSentences(track))),
    "cut sentences": cutsOf(quality),
    "median cps": readingSpeed.median.toFixed(1),
    "over 17 cps": percent(readingSpeed.aboveLimit, captions),
    lines: shown.total,
    "max lines": shown.max,
    "over 2 lines": shown.overTwoLines,
    "lines over 42 char": shown.tooWide,
    "under 5/6 s": durations.tooShort,
    "over 7 s": durations.tooLong,
    "gaps under 0.5 s": shortGaps,
    "at the same time": overlaps,
  };
}

function providerOf(model: string): OllamaProvider {
  return new OllamaProvider({
    baseUrl: OLLAMA_URL,
    model,
    fetch,
    timeoutMs: TIMEOUT_MS,
    origin: "this script",
  });
}

async function unavailability(model: string): Promise<Option<string>> {
  const check = new ProviderCheckService({ catalog: providerOf(model) });
  const report = await check.check(model);

  if (report.isFailure) return Option.some(report.getError().message);

  if (report.getValue().modelInstalled) return Option.none();

  return Option.some(`Model ${model} is not installed. Run "ollama pull ${model}".`);
}

function originalLines({ track }: NamedTrack): CaptionLine[] {
  return segmentSentences(track).flatMap((sentence) => spreadOriginal(sentence, track.language));
}

function targetFor(source: LanguageCode): LanguageCode {
  const french = source.primarySubtag() === "fr";

  return LanguageCode.create(french ? "en" : "fr").getValue();
}

async function translate(model: string, track: CaptionTrack): Promise<Translation> {
  const provider = new AdaptiveConcurrencyProvider(providerOf(model), {
    maxConcurrency: MAX_CONCURRENCY,
    forgetAfterIdleMs: MODEL_KEEP_ALIVE_MS,
    now: Date.now,
    onStats: () => undefined,
  });
  const profile = modelProfileOf(model);
  const translator = new BatchTranslationService({
    provider,
    cache: { getMany: async () => new Map(), setMany: async () => undefined },
    hasher: sha256Hasher,
    prompt: profile.prompt,
    contextTokens: profile.contextTokens,
    maxSegmentsPerBatch: SEGMENTS_PER_BATCH,
    guidelines: DEFAULT_GUIDELINES,
  });
  const surface = new InMemoryCaptionSurface(Option.some(track.videoId), Option.some(0), {
    kind: "captions",
    host: "www.youtube.com",
    url: `https://www.youtube.com/watch?v=${track.videoId.value}`,
    title: "",
    channel: "",
    description: "",
  });
  let lines: CaptionLine[] = [];
  let firstLineAt: number | undefined;
  const captions = new CaptionTranslationService({
    surface,
    display: {
      update: (updated) => {
        lines = updated;

        if (updated.some((line) => line.translated)) firstLineAt ??= performance.now();
      },
      clear: () => undefined,
    },
    translator,
    capacity: provider,
    target: targetFor(track.language),
    maxConcurrency: MAX_CONCURRENCY,
    sentencesPerRequest: SENTENCES_PER_REQUEST,
    aheadMs: AHEAD_MS,
  });

  captions.attach();
  await captions.toggle();

  const startedAt = performance.now();

  for (const listener of surface.listeners) listener.onTrack(track);

  await captions.whenIdle();

  const state = captions.state();

  if (state.kind === "error") throw new Error(state.error.message);

  if (firstLineAt === undefined) throw new Error(`Model ${model} translated no line.`);

  return { lines, firstLineMs: firstLineAt - startedAt };
}

function soundCount(track: CaptionTrack): number {
  return segmentSentences(track)
    .filter((sentence) => sentence.sound)
    .flatMap((sentence) => spreadOriginal(sentence, track.language)).length;
}

async function reportModel(model: string, tracks: NamedTrack[]): Promise<void> {
  const unavailable = await unavailability(model);

  if (unavailable.isSome()) {
    console.error(`Translation not measured. ${unavailable.unwrap()}`);
    process.exitCode = 1;

    return;
  }

  const warmUp = await providerOf(model).chat([{ role: "user", content: "Hello" }], {
    contextTokens: modelProfileOf(model).contextTokens,
    maxOutputTokens: 8,
  });

  if (warmUp.isFailure) throw new Error(warmUp.getError().message);

  const rows = [];

  for (const named of tracks) {
    const { lines, firstLineMs } = await translate(model, named.track);

    rows.push({
      ...rowOf(named, lines),
      "first line": `${Math.round(firstLineMs)} ms`,
      "left in source": lines.filter((line) => !line.translated).length - soundCount(named.track),
    });
  }

  console.log(`\nTranslated by ${model}, model already loaded`);
  console.table(rows);
}

const { values } = parseArgs({ options: { model: { type: "string" } } });
const tracks = await Promise.all(TRACKS.map(loadTrack));

console.log("Source text, as the extension shows it before the translation");
console.table(tracks.map((named) => rowOf(named, originalLines(named))));

if (values.model === undefined)
  console.log("Translation not measured. Pass --model <ollama model> to measure it.");
else await reportModel(values.model, tracks);
