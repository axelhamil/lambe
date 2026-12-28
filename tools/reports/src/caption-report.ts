import { readFile } from "node:fs/promises";
import { parseArgs } from "node:util";
import { TranslateBatchUseCase } from "@lambe/batches/application/use-cases/translate-batch.use-case";
import { CutStreak } from "@lambe/batches/domain/attempt/cut-streak";
import { DEFAULT_GUIDELINES } from "@lambe/batches/domain/prompt/guidelines";
import { modelProfileOf } from "@lambe/batches/domain/prompt/model-profile";
import { sha256Hasher } from "@lambe/batches/infrastructure/hashing/sha256-hasher";
import { toBatchRequestDto } from "@lambe/batches/infrastructure/messaging/translate-batch.contract";
import { InMemoryCaptionSurface } from "@lambe/captions/application/testing/in-memory-caption-surface";
import { createCaptions } from "@lambe/captions/captions.module";
import { spreadOriginal, textOfLines } from "@lambe/captions/domain/layout/caption-layout";
import type { CaptionLine } from "@lambe/captions/domain/playback/caption-timeline";
import type { CaptionTrack } from "@lambe/captions/domain/sentence/caption-track";
import { segmentSentences } from "@lambe/captions/domain/sentence/segmentation";
import { parseTimedtext } from "@lambe/captions/infrastructure/youtube/timedtext/json3-track";
import { EventBus } from "@lambe/kernel/event-bus";
import { Option } from "@lambe/kernel/option";
import { ConnectionCheck } from "@lambe/providers/application/services/connection-check";
import { AdaptiveConcurrencyProvider } from "@lambe/providers/infrastructure/adaptive/adaptive-concurrency-provider";
import { OllamaProvider } from "@lambe/providers/infrastructure/ollama/ollama-provider";
import type { VideoBrief } from "@lambe/translation/domain/contract/content-brief";
import { MODEL_KEEP_ALIVE_MS } from "@lambe/translation/domain/contract/model-keep-alive";
import { LanguageCode } from "@lambe/translation/domain/language/value-objects/language-code.vo";
import { type CaptionQuality, measureCaptions } from "./captions/caption-quality";

const OLLAMA_URL = "http://localhost:11434";

const TIMEOUT_MS = 120_000;

const MAX_CONCURRENCY = 4;

const SENTENCES_PER_REQUEST = 6;

const SEGMENTS_PER_BATCH = 8;

const AHEAD_MS = 60_000;

interface TrackSource {
  name: string;
  query: Record<string, string>;
  about: VideoAbout;
  terms?: Record<string, RegExp[]>;
}

type VideoAbout = Pick<VideoBrief, "title" | "channel" | "description">;

const SCHOOLS: VideoAbout = {
  title: "Do schools kill creativity? | Sir Ken Robinson | TED",
  channel: "TED",
  description:
    "Sir Ken Robinson makes an entertaining and profoundly moving case for creating an education system that nurtures (rather than undermines) creativity.",
};

const TRACKS: TrackSource[] = [
  { name: "manual-en", query: { v: "iG9CE55wbtY", lang: "en" }, about: SCHOOLS },
  {
    name: "asr-punctuated-en",
    query: { v: "handWritten", lang: "en", kind: "asr" },
    about: {
      title: "Sharpen an old kitchen knife",
      channel: "The Quiet Workshop",
      description: "A wet stone, a towel and ten quiet minutes.",
    },
  },
  { name: "asr-en", query: { v: "iG9CE55wbtY", lang: "en", kind: "asr" }, about: SCHOOLS },
  {
    name: "asr-fr",
    query: { v: "8g5Aif1khO8", lang: "fr", kind: "asr" },
    about: {
      title: "CONFÉRENCE : C'est quoi un DevOps ?",
      channel: "Florian Dambrine",
      description: "",
    },
  },
  {
    name: "terms-en",
    query: { v: "termsByHand", lang: "en" },
    about: {
      title: "Rebuilding the canal lock at Tern Bridge",
      channel: "Slow Water",
      description:
        "Iris Calder and her team bring a canal lock back to life: a new gate from Marlow Basin, new paddles and a safer bank.",
    },
    terms: {
      "Iris Calder": [/Iris Calder/],
      "Tern Bridge": [/Tern Bridge/, /pont de Tern/i, /Pont Tern/i],
      "Marlow Basin": [/Marlow Basin/, /bassin de Marlow/i],
      lock: [/écluse/i, /serrure/i, /verrou/i, /cadenas/i],
      gate: [/portail/i, /porte/i, /écluse/i, /vanne/i, /barrière/i, /grille/i],
      bank: [/berge/i, /rive/i, /banque/i, /talus/i, /quai/i, /bord/i, /remblai/i],
      paddle: [/pagaie/i, /vantelle/i, /vanne/i, /pale/i, /palette/i, /aube/i, /rame/i, /volet/i],
    },
  },
];

interface NamedTrack {
  name: string;
  track: CaptionTrack;
  about: VideoAbout;
  terms: Record<string, RegExp[]>;
}

interface TermRow {
  term: string;
  uses: number;
  "most used": number;
  translations: string;
}

interface Translation {
  lines: CaptionLine[];
  firstLineMs: number;
}

async function loadTrack({ name, query, about, terms = {} }: TrackSource): Promise<NamedTrack> {
  const url = new URL(
    `../../../packages/translation/fixtures/youtube/${name}.json3.json`,
    import.meta.url,
  );
  const params = new URLSearchParams({ ...query, fmt: "json3" });
  const track = parseTimedtext({
    url: `/api/timedtext?${params.toString()}`,
    body: await readFile(url, "utf8"),
  });

  return { name, track: track.getValue(), about, terms };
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
  const check = new ConnectionCheck({ connect: () => providerOf(model) });
  const report = await check.check({ kind: "ollama", baseUrl: OLLAMA_URL, model, apiKey: "" });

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

async function translate(model: string, { track, about }: NamedTrack): Promise<Translation> {
  const provider = new AdaptiveConcurrencyProvider(providerOf(model), {
    maxConcurrency: MAX_CONCURRENCY,
    forgetAfterIdleMs: MODEL_KEEP_ALIVE_MS,
    now: Date.now,
    onStats: () => undefined,
  });
  const profile = modelProfileOf(model);
  const translateBatch = new TranslateBatchUseCase({
    provider,
    cache: { getMany: async () => new Map(), setMany: async () => undefined },
    hasher: sha256Hasher,
    prompt: profile.prompt,
    cuts: new CutStreak(),
    contextTokens: profile.contextTokens,
    maxSegmentsPerBatch: SEGMENTS_PER_BATCH,
    guidelines: DEFAULT_GUIDELINES,
    glossary: [],
  });
  const surface = new InMemoryCaptionSurface(Option.some(track.videoId), Option.some(0), {
    kind: "captions",
    host: "www.youtube.com",
    url: `https://www.youtube.com/watch?v=${track.videoId.value}`,
    ...about,
  });
  let lines: CaptionLine[] = [];
  let firstLineAt: number | undefined;
  const captions = createCaptions({
    events: new EventBus(),
    surface,
    videos: { current: () => Option.none() },
    warmUp: () => undefined,
    display: {
      update: (updated) => {
        lines = updated;

        if (updated.some((line) => line.translated)) firstLineAt ??= performance.now();
      },
      clear: () => undefined,
    },
    translator: {
      translate: (request, options) => translateBatch.execute(toBatchRequestDto(request), options),
    },
    capacity: provider,
    target: targetFor(track.language),
    maxConcurrency: MAX_CONCURRENCY,
    sentencesPerRequest: SENTENCES_PER_REQUEST,
    aheadMs: AHEAD_MS,
  });

  captions.watchPlayer();
  captions.toggleCaptions.execute();

  const startedAt = performance.now();

  for (const listener of surface.listeners) listener.onTrack(track);

  await captions.view.whenIdle();

  const state = captions.view.state();

  if (state.kind === "error") throw new Error(state.error.message);

  if (firstLineAt === undefined) throw new Error(`Model ${model} translated no line.`);

  return { lines, firstLineMs: firstLineAt - startedAt };
}

function translationsWith(term: string, lines: CaptionLine[]): string[] {
  return [...Map.groupBy(lines, ({ original }) => original)]
    .filter(([original]) => new RegExp(`\\b${term}\\b`, "i").test(original))
    .map(([, shown]) => textOfLines(shown));
}

function steadinessOf(term: string, variants: RegExp[], lines: CaptionLine[]): TermRow {
  const used = translationsWith(term, lines).map(
    (text) => variants.flatMap((variant) => variant.exec(text)?.[0].toLowerCase() ?? [])[0] ?? "?",
  );
  const counts = [...Map.groupBy(used, (variant) => variant)]
    .map(([variant, uses]) => ({ variant, count: uses.length }))
    .toSorted((first, second) => second.count - first.count);

  return {
    term,
    uses: used.length,
    "most used": counts[0]?.count ?? 0,
    translations: counts.map(({ variant, count }) => `${variant} ${count}`).join(", "),
  };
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
  const terms: TermRow[] = [];

  for (const named of tracks) {
    const { lines, firstLineMs } = await translate(model, named);

    rows.push({
      ...rowOf(named, lines),
      "first line": `${Math.round(firstLineMs)} ms`,
      "left in source": lines.filter((line) => !line.translated).length - soundCount(named.track),
    });
    terms.push(
      ...Object.entries(named.terms).map(([term, variants]) => steadinessOf(term, variants, lines)),
    );
  }

  console.log(`\nTranslated by ${model}, model already loaded`);
  console.table(rows);
  console.log("\nOne translation per name or term, terms-en");
  console.table(terms);
}

const { values } = parseArgs({ options: { model: { type: "string" } } });
const tracks = await Promise.all(TRACKS.map(loadTrack));

console.log("Source text, as the extension shows it before the translation");
console.table(tracks.map((named) => rowOf(named, originalLines(named))));

if (values.model === undefined)
  console.log("Translation not measured. Pass --model <ollama model> to measure it.");
else await reportModel(values.model, tracks);
