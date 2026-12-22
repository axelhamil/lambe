import { Option } from "@lambe/kernel/option";
import { Result } from "@lambe/kernel/result";
import {
  decodeBatch,
  decodeStreamedBatch,
  encodeBatch,
  lineBeingWritten,
  type Shortening,
  type WrittenLine,
} from "../domain/batch/batch-format";
import {
  estimateTokens,
  largestOutputTokens,
  maxInputTokens,
  maxOutputTokens,
  planBatches,
} from "../domain/batch/budget";
import { draftText } from "../domain/batch/draft-text";
import { isOverlong } from "../domain/batch/overlong";
import { splitNodes } from "../domain/batch/split";
import type { InlineNode } from "../domain/block/inline-node";
import { cacheKey } from "../domain/cache/cache-key";
import type { CachePolicy } from "../domain/cache/cache-policy";
import {
  entriesIn,
  type GlossaryEntry,
  glossaryFor,
  glossaryIdOf,
} from "../domain/glossary/glossary";
import type { LanguageCode } from "../domain/language/value-objects/language-code.vo";
import { withoutAddedStop } from "../domain/markup/added-stop";
import { type EdgeShell, peelEdges, rewrapEdges } from "../domain/markup/edge-shell";
import { withoutEmptyGroups } from "../domain/markup/empty-groups";
import {
  type MarkupErrorCode,
  parseMarkup,
  parseTolerant,
  toMarkup,
} from "../domain/markup/markup";
import { keepNoBreakEdges } from "../domain/markup/no-break-edges";
import { isWhole, type Reading, readAnswer, unreadAnswer } from "../domain/markup/sentence-reading";
import { inventsTags, withKnownTags, withoutStrayMarks } from "../domain/markup/stray-marks";
import { missingGroups } from "../domain/markup/structure-check";
import { hasSurroundings, type Surroundings } from "../domain/page/surroundings";
import { guidelinesIdOf } from "../domain/prompt/guidelines";
import {
  type BatchForm,
  type ContentBrief,
  type PromptAdapter,
  shorteningTokens,
} from "../domain/prompt/prompt-adapter";
import { promptVersionOf } from "../domain/prompt/prompt-version";
import { type ProviderError, requestCancelled } from "../domain/provider/provider-error";
import { CutStreak } from "./cut-streak";
import type { Hasher } from "./ports/hasher";
import type { TranslationCache } from "./ports/translation-cache";
import type { ChatReply, TranslationProvider } from "./ports/translation-provider";
import { type Question, type Repair, repairSentences } from "./sentence-repair";

export interface SegmentRequest {
  id: string;
  markup: string;
  shortening?: Shortening;
}

export interface BatchRequest {
  segments: SegmentRequest[];
  source: Option<LanguageCode>;
  target: LanguageCode;
  brief: ContentBrief;
  cachePolicy: CachePolicy;
  surroundings?: Surroundings | undefined;
}

export type SegmentFailureCode = MarkupErrorCode | "SEGMENT_TOO_LONG" | "RESPONSE_MISSING_SEGMENT";

export type SegmentOutcome =
  | { id: string; status: "translated"; markup: string; fromCache: boolean; lostGroups?: number }
  | { id: string; status: "failed"; code: SegmentFailureCode };

export type SegmentDraft =
  { id: string; status: "written"; markup: string } | { id: string; status: "withdrawn" };

export interface BatchTranslateOptions {
  onOutcome?: (outcome: SegmentOutcome) => void;
  onDraft?: (draft: SegmentDraft) => void;
  signal?: AbortSignal;
}

export interface BatchTranslationDeps {
  provider: TranslationProvider;
  cache: TranslationCache;
  hasher: Hasher;
  prompt: PromptAdapter;
  contextTokens: number;
  maxSegmentsPerBatch: number;
  guidelines: string;
  glossary: GlossaryEntry[];
}

interface SegmentGroup {
  key: string;
  markup: string;
  shortening: Shortening | undefined;
  ids: string[];
}

interface Piece {
  group: SegmentGroup;
  nodes: InlineNode[];
  markup: string;
  separator: string;
  shortening: Shortening | undefined;
}

type PieceResult = Result<string, SegmentFailureCode>;

type PieceResults = Map<Piece, PieceResult>;

type PieceReading = Result<Reading, SegmentFailureCode>;

type PieceReadings = Map<Piece, PieceReading>;

interface Answer {
  results: PieceReadings;
  leaked: Piece[];
  isCut: boolean;
}

type GroupResult = Result<{ markup: string; fromCache: boolean }, SegmentFailureCode>;

interface PiecePlan {
  shell: EdgeShell;
  pieces: Piece[];
}

interface RunScope {
  request: BatchRequest;
  run: BatchRun;
  signal: AbortSignal | undefined;
  wantsDrafts: boolean;
  overheadTokens: number;
  glossary: GlossaryEntry[];
}

type AttemptStage = "batch" | "part" | "unit" | "repair";

interface Attempt {
  pieces: Piece[];
  stage: AttemptStage;
  form: BatchForm;
  outputTokens: number;
}

function rewrap(shell: EdgeShell, markup: string): PieceResult {
  if (shell.length === 0) return Result.ok(markup);

  return parseMarkup(markup)
    .map((nodes) => toMarkup(rewrapEdges(shell, nodes)))
    .mapError((error): SegmentFailureCode => error.code);
}

function closeToSource(source: InlineNode[], translated: InlineNode[]): InlineNode[] {
  return keepNoBreakEdges(source, withoutAddedStop(source, translated));
}

function cachedMarkup({ markup: source }: SegmentGroup, cached: string): string {
  return parseMarkup(source)
    .flatMap((nodes) =>
      parseMarkup(cached).map((translated) => toMarkup(closeToSource(nodes, translated))),
    )
    .unwrapOr(cached);
}

function read(piece: Piece, response: string | undefined): PieceReading {
  if (response === undefined) return Result.fail("RESPONSE_MISSING_SEGMENT");

  const written = withoutStrayMarks(piece.nodes, parseTolerant(response));

  return readAnswer(piece.nodes, written).mapError((error): SegmentFailureCode => error.code);
}

function shownResult(reading: PieceReading): PieceResult {
  return reading.map(({ nodes }) => toMarkup(nodes));
}

function earlyResult(piece: Piece, response: string): PieceResult {
  return shownResult(
    read(piece, response).flatMap((reading): PieceReading => {
      const isReadable = reading.flaws === 0 || (isTagged(piece) && isWhole(reading));

      return isReadable ? Result.ok(reading) : Result.fail("PLACEHOLDER_LOST");
    }),
  );
}

function hasLeak({ markup }: Piece, written: string): boolean {
  return isOverlong(markup, written) || inventsTags(markup, written);
}

function answerOf(pieces: Piece[], { text, isCut }: ChatReply): Answer {
  if (isCut && pieces.length === 1) return { results: tooLong(pieces), leaked: pieces, isCut };

  const sources = pieces.map(({ markup }) => markup);
  const decoded = isCut ? decodeStreamedBatch(text, sources) : decodeBatch(text, sources);

  return {
    results: new Map(pieces.map((piece, index) => [piece, read(piece, decoded.get(index + 1))])),
    leaked: pieces.filter((piece, index) => hasLeak(piece, decoded.get(index + 1) ?? "")),
    isCut,
  };
}

const LONG_TEXT = 120;

function longTextOf({ nodes }: Piece): Option<string> {
  const [only] = nodes;

  if (nodes.length !== 1 || only?.kind !== "text") return Option.none();

  return Option.some(only.text).filter((text) => text.length >= LONG_TEXT);
}

function draftOf(piece: Piece, { text, isWhole }: WrittenLine): Option<string> {
  if (isWhole)
    return earlyResult(piece, text).match({
      ok: (markup) => Option.some(markup),
      fail: () => Option.none<string>(),
    });

  const [written, ...others] = parseTolerant(text);

  if (written?.kind !== "text" || others.length > 0 || text.includes("<")) return Option.none();

  return longTextOf(piece)
    .flatMap((source) => draftText(source, written.text))
    .map((draft) => toMarkup([{ kind: "text", text: draft }]));
}

const PLACEHOLDER = /<(?:x\d+\/|g\d+)>/;

const isTagged = ({ markup }: Piece): boolean => PLACEHOLDER.test(markup);

function worthRetrying(piece: Piece, reading: PieceReading): boolean {
  if (reading.isSuccess) return reading.getValue().flaws > 0 && !isTagged(piece);

  const code = reading.getError();

  if (code === "SEGMENT_TOO_LONG") return false;

  return code === "RESPONSE_MISSING_SEGMENT" || !isTagged(piece);
}

function repairOf(piece: Piece, reading: PieceReading): Option<Repair<Piece>> {
  if (!isTagged(piece) || piece.shortening !== undefined) return Option.none();

  return reading.match({
    ok: (answer) =>
      Option.some({ owner: piece, source: piece.nodes, reading: answer }).filter(
        () => answer.flaws > 0,
      ),
    fail: (code) =>
      code === "SEGMENT_TOO_LONG"
        ? Option.none<Repair<Piece>>()
        : Option.some({ owner: piece, source: piece.nodes, reading: unreadAnswer(piece.nodes) }),
  });
}

function cacheScopeOf(brief: ContentBrief): string {
  return brief.kind === "captions" ? `${brief.host}/${brief.videoId}` : brief.host;
}

function identityOf({ markup, shortening }: SegmentRequest): string {
  return JSON.stringify([markup, shortening?.maxLength, shortening?.draft]);
}

function firstStageOf(pieces: Piece[]): AttemptStage {
  return pieces.some(({ shortening }) => shortening !== undefined) ? "unit" : "batch";
}

function halvesOf(pieces: Piece[]): Piece[][] {
  const middle = Math.ceil(pieces.length / 2);

  return [pieces.slice(0, middle), pieces.slice(middle)];
}

function unitsOf(pieces: Piece[]): Piece[][] {
  return pieces.map((piece) => [piece]);
}

function encodedPieces(pieces: Piece[]): string {
  return encodeBatch(pieces.map(({ markup }, index) => ({ n: index + 1, markup })));
}

function usualOutputTokens(pieces: Piece[]): number {
  return maxOutputTokens(estimateTokens(encodedPieces(pieces)));
}

function wasCutAlone({ pieces }: Attempt, { isCut }: Answer): boolean {
  return isCut && pieces.length === 1 && pieces[0]?.shortening === undefined;
}

function mayLeak({ surroundings }: BatchRequest): boolean {
  return hasSurroundings(surroundings);
}

function doubtfulPieces(
  { pieces, stage }: Attempt,
  { results, leaked }: Answer,
  request: BatchRequest,
): Piece[] {
  if (!mayLeak(request)) return [];

  return pieces.filter(
    (piece) => leaked.includes(piece) || (stage === "unit" && results.get(piece)?.isFailure),
  );
}

function withoutPieces(answer: Answer, left: Piece[]): Answer {
  const results = new Map([...answer.results].filter(([piece]) => !left.includes(piece)));

  return { ...answer, results };
}

function withoutSurroundings(scope: RunScope): RunScope {
  return { ...scope, request: { ...scope.request, surroundings: undefined } };
}

function deliversSome({ results }: Answer): boolean {
  return [...results.values()].some((result) => result.isSuccess);
}

function tooLong(pieces: Piece[]): PieceReadings {
  return new Map(pieces.map((piece) => [piece, Result.fail("SEGMENT_TOO_LONG")]));
}

function smallerParts({ pieces, stage }: Attempt, failed: Piece[]): Piece[][] {
  if (stage === "part") return unitsOf(failed);

  return failed.length === pieces.length ? halvesOf(failed) : [failed];
}

function retriesOf(attempt: Attempt, results: PieceReadings, run: BatchRun): Attempt[] {
  const { pieces, stage } = attempt;
  const failed: Piece[] = [];

  for (const [piece, reading] of results) {
    if (stage !== "unit" && worthRetrying(piece, reading)) failed.push(piece);
    else run.read(piece, reading);
  }

  return smallerParts(attempt, failed)
    .filter((part) => part.length > 0)
    .map((part) => ({
      pieces: part,
      stage: part.length === 1 ? "unit" : "part",
      form: pieces.length === 1 ? "bare" : "numbered",
      outputTokens: usualOutputTokens(part),
    }));
}

function questionPiece({ owner, nodes }: Question<Piece>): Piece {
  const markup = toMarkup(withoutEmptyGroups(nodes));

  return { group: owner.group, nodes, markup, separator: "", shortening: undefined };
}

function repairedResult({ nodes }: Reading): PieceResult {
  return nodes.length === 0 ? Result.fail("RESPONSE_MISSING_SEGMENT") : Result.ok(toMarkup(nodes));
}

const EDGE_SPACE_END = /\s$/u;

const EDGE_SPACE_START = /^\s/u;

const UNSPACED_SENTENCE_END = /[。！？]$/u;

const UNSPACED_SCRIPT = /[\u3000-\u9fff\uff00-\uffef]/u;

function separatorBetween(previous: InlineNode[] | undefined, next: InlineNode[]): string {
  if (previous === undefined) return "";

  const last = previous.at(-1);
  const first = next[0];
  const spaceBefore = last?.kind === "text" && EDGE_SPACE_END.test(last.text);
  const spaceAfter = first?.kind === "text" && EDGE_SPACE_START.test(first.text);

  return spaceBefore || spaceAfter ? " " : "";
}

function separatorAfter(previous: Piece | undefined, before: string, after: string): string {
  if (previous === undefined || !UNSPACED_SENTENCE_END.test(previous.markup)) return "";

  const isUnspaced = [before.at(-1), after.at(0)].some((edge) => UNSPACED_SCRIPT.test(edge ?? ""));

  return isUnspaced ? "" : " ";
}

function joinPieces(pieces: Piece[], results: PieceResults): PieceResult {
  let translated = "";

  for (const [index, piece] of pieces.entries()) {
    const result = results.get(piece);

    if (result === undefined) return Result.fail("RESPONSE_MISSING_SEGMENT");

    if (result.isFailure) return Result.fail(result.getError());

    const text = result.getValue().trim();
    const separator = piece.separator || separatorAfter(pieces[index - 1], translated, text);

    translated += separator + text;
  }

  return Result.ok(translated);
}

function lostGroupsOf(source: string, markup: string): number {
  const nodes = (text: string): InlineNode[] => parseMarkup(text).unwrapOr([]);

  return missingGroups(nodes(source), nodes(markup));
}

function translatedOutcome(
  id: string,
  group: SegmentGroup,
  markup: string,
  fromCache: boolean,
): SegmentOutcome {
  const lostGroups = lostGroupsOf(group.markup, markup);
  const outcome: SegmentOutcome = { id, status: "translated", markup, fromCache };

  return lostGroups > 0 ? { ...outcome, lostGroups } : outcome;
}

function outcomeOf(
  id: string,
  group: SegmentGroup | undefined,
  result: GroupResult | undefined,
): SegmentOutcome {
  if (group === undefined || result === undefined)
    return { id, status: "failed", code: "RESPONSE_MISSING_SEGMENT" };

  return result.match<SegmentOutcome>({
    ok: ({ markup, fromCache }) => translatedOutcome(id, group, markup, fromCache),
    fail: (code) => ({ id, status: "failed", code }),
  });
}

class BatchRun {
  private readonly plans = new Map<SegmentGroup, PiecePlan>();
  private readonly pieces: PieceResults = new Map();
  private readonly previews: PieceResults = new Map();
  private readonly previewed = new Map<SegmentGroup, string>();
  private readonly drafts = new Map<SegmentGroup, string>();
  private readonly settled = new Map<SegmentGroup, GroupResult>();
  private readonly writes: Promise<void>[] = [];
  private readonly repairs: Repair<Piece>[] = [];
  private readonly uncached = new Set<SegmentGroup>();

  public constructor(
    private readonly cache: TranslationCache,
    private readonly onOutcome: (outcome: SegmentOutcome) => void,
    private readonly onDraft: (draft: SegmentDraft) => void,
  ) {}

  public plan(group: SegmentGroup, plan: PiecePlan): void {
    this.plans.set(group, plan);
  }

  public leaveUncached(group: SegmentGroup): void {
    this.uncached.add(group);
  }

  public isSettled(group: SegmentGroup): boolean {
    return this.settled.has(group);
  }

  public settle(group: SegmentGroup, result: GroupResult): void {
    if (this.settled.has(group)) return;

    this.settled.set(group, result);

    if (result.isSuccess && !result.getValue().fromCache && !this.uncached.has(group)) {
      this.writes.push(this.cache.setMany(new Map([[group.key, result.getValue().markup]])));
    }

    const previewed = this.previewed.get(group);

    if (previewed !== undefined && result.isSuccess && result.getValue().markup === previewed)
      return;

    for (const id of group.ids) this.onOutcome(outcomeOf(id, group, result));
  }

  public preview(piece: Piece, result: PieceResult): void {
    const { group } = piece;

    if (this.isShown(group)) return;

    this.previews.set(piece, result);

    const joined = this.join(
      group,
      piece,
      (member) => this.pieces.get(member) ?? this.previews.get(member),
    );

    if (joined.isNone() || joined.unwrap().isFailure) return;

    const markup = joined.unwrap().getValue();

    this.previewed.set(group, markup);

    for (const id of group.ids) {
      this.onOutcome(translatedOutcome(id, group, markup, false));
    }
  }

  public draft({ group }: Piece, written: string): void {
    const plan = this.plans.get(group);

    if (this.isShown(group) || plan?.pieces.length !== 1) return;

    const markup = rewrap(plan.shell, written).unwrapOr("");

    if (markup === "" || this.drafts.get(group) === markup) return;

    this.drafts.set(group, markup);

    for (const id of group.ids) this.onDraft({ id, status: "written", markup });
  }

  public withdraw({ group }: Piece): void {
    if (this.isShown(group) || !this.drafts.delete(group)) return;

    for (const id of group.ids) this.onDraft({ id, status: "withdrawn" });
  }

  private isShown(group: SegmentGroup): boolean {
    return this.settled.has(group) || this.previewed.has(group);
  }

  public read(piece: Piece, reading: PieceReading): void {
    const repair = repairOf(piece, reading);

    if (repair.isNone()) {
      this.record(piece, shownResult(reading));

      return;
    }

    this.repairs.push(repair.unwrap());

    if (reading.isSuccess && isWhole(reading.getValue())) this.preview(piece, shownResult(reading));
  }

  public takeRepairs(): Repair<Piece>[] {
    return this.repairs.splice(0).filter(({ owner }) => !this.isSettled(owner.group));
  }

  public record(piece: Piece, result: PieceResult): void {
    const { group } = piece;

    if (this.settled.has(group)) return;

    if (result.isFailure) {
      this.settle(group, Result.fail(result.getError()));

      return;
    }

    this.pieces.set(piece, result);

    const joined = this.join(group, piece, (member) => this.pieces.get(member));

    if (joined.isNone()) return;

    this.settle(
      group,
      joined.unwrap().map((markup) => ({ markup, fromCache: false })),
    );
  }

  private join(
    group: SegmentGroup,
    piece: Piece,
    resultOf: (member: Piece) => PieceResult | undefined,
  ): Option<PieceResult> {
    const { shell, pieces } = this.plans.get(group) ?? { shell: [], pieces: [piece] };
    const results: PieceResults = new Map();

    for (const member of pieces) {
      const result = resultOf(member);

      if (result === undefined || result.isFailure) return Option.none();

      results.set(member, result);
    }

    return Option.some(joinPieces(pieces, results).flatMap((markup) => rewrap(shell, markup)));
  }

  public outcomes(groups: SegmentGroup[], segments: SegmentRequest[]): SegmentOutcome[] {
    const byId = new Map(groups.flatMap((group) => group.ids.map((id) => [id, group])));

    return segments.map((segment) => {
      const group = byId.get(segment.id);

      return outcomeOf(segment.id, group, group && this.settled.get(group));
    });
  }

  public async flushed(): Promise<void> {
    await Promise.all(this.writes);
  }
}

function streamedSegments(
  pieces: Piece[],
  run: BatchRun,
  isGuarded: boolean,
): (delta: string) => void {
  const seen = new Set<number>();
  const sources = pieces.map((piece) => piece.markup);
  let streamed = "";

  return (delta) => {
    streamed += delta;

    if (!delta.includes("]")) return;

    for (const [n, markup] of decodeStreamedBatch(streamed, sources)) {
      const piece = pieces[n - 1];

      if (seen.has(n) || piece === undefined) continue;

      seen.add(n);

      if (isGuarded && hasLeak(piece, markup)) continue;

      const result = earlyResult(piece, markup);

      if (result.isSuccess) run.preview(piece, result);
    }
  };
}

function streamedDrafts(pieces: Piece[], run: BatchRun): (delta: string) => void {
  const sources = pieces.map((piece) => piece.markup);
  let streamed = "";
  let drafted: Piece | undefined;

  return (delta) => {
    streamed += delta;

    const line = lineBeingWritten(streamed, sources);
    const piece = line.flatMap(({ n }) => Option.fromNullable(pieces[n - 1])).toUndefined();

    if (drafted !== undefined && drafted !== piece) run.withdraw(drafted);

    drafted = piece;

    if (piece === undefined) return;

    line.flatMap((written) => draftOf(piece, written)).map((markup) => run.draft(piece, markup));
  };
}

const ignore = (): void => undefined;

export class BatchTranslationService {
  private readonly guidelinesId: Promise<string>;
  private readonly cuts = new CutStreak();

  public constructor(private readonly deps: BatchTranslationDeps) {
    this.guidelinesId = guidelinesIdOf(deps.guidelines, deps.hasher);
  }

  public async translate(
    request: BatchRequest,
    options: BatchTranslateOptions = {},
  ): Promise<Result<SegmentOutcome[], ProviderError>> {
    const glossary = glossaryFor(this.deps.glossary, request.brief.host, request.target);
    const groups = await this.groupsOf(request, glossary);
    const cached = await this.readCache(groups, request.cachePolicy);
    const run = new BatchRun(
      this.deps.cache,
      options.onOutcome ?? ignore,
      options.onDraft ?? ignore,
    );
    const overheadTokens = this.overheadTokens(request, glossary);
    const budget = maxInputTokens(this.deps.contextTokens, overheadTokens);
    const pieceBudget = budget - this.wrapperTokens();
    const pieces: Piece[] = [];

    for (const group of groups) {
      const markup = cached.get(group.key);

      if (markup !== undefined) {
        run.settle(group, Result.ok({ markup: cachedMarkup(group, markup), fromCache: true }));
        continue;
      }

      const plan = this.planPieces(group, pieceBudget);

      if (plan.isFailure) {
        run.settle(group, Result.fail(plan.getError()));
        continue;
      }

      run.plan(group, plan.getValue());
      pieces.push(...plan.getValue().pieces);
    }

    const translated = await this.translatePieces(pieces, budget, {
      request,
      run,
      signal: options.signal,
      wantsDrafts: options.onDraft !== undefined && request.brief.kind === "page",
      overheadTokens,
      glossary,
    });

    await run.flushed();

    if (translated.isFailure) return Result.fail(translated.getError());

    return Result.ok(run.outcomes(groups, request.segments));
  }

  private groupsOf(request: BatchRequest, glossary: GlossaryEntry[]): Promise<SegmentGroup[]> {
    const alike = Map.groupBy(request.segments, identityOf);

    return Promise.all(
      [...alike.values()].flatMap((segments) => {
        const [first] = segments;

        return first === undefined ? [] : [this.groupOf(first, segments, request, glossary)];
      }),
    );
  }

  private async groupOf(
    first: SegmentRequest,
    segments: SegmentRequest[],
    request: BatchRequest,
    glossary: GlossaryEntry[],
  ): Promise<SegmentGroup> {
    return {
      key: await this.keyOf(first, request, glossary),
      markup: first.markup,
      shortening: first.shortening,
      ids: segments.map(({ id }) => id),
    };
  }

  private async keyOf(
    { markup, shortening }: SegmentRequest,
    request: BatchRequest,
    glossary: GlossaryEntry[],
  ): Promise<string> {
    const guidelinesId = await this.guidelinesId;

    return this.deps.hasher.sha256Hex(
      cacheKey({
        sourceMarkup: markup,
        source: request.source,
        target: request.target,
        scope: cacheScopeOf(request.brief),
        providerId: this.deps.provider.id,
        model: this.deps.provider.model,
        promptVersion: promptVersionOf(request.brief, guidelinesId),
        shortening,
        glossaryId: glossaryIdOf(entriesIn(glossary, [markup])),
      }),
    );
  }

  private async readCache(
    groups: SegmentGroup[],
    policy: CachePolicy,
  ): Promise<Map<string, string>> {
    if (policy === "refresh" || groups.length === 0) return new Map();

    return this.deps.cache.getMany(groups.map(({ key }) => key));
  }

  private overheadTokens(request: BatchRequest, glossary: GlossaryEntry[]): number {
    const overhead = this.deps.prompt.overheadTokens({
      source: request.source,
      target: request.target,
      brief: request.brief,
      guidelines: this.deps.guidelines,
      glossary: entriesIn(
        glossary,
        request.segments.map(({ markup }) => markup),
      ),
      surroundings: request.surroundings,
    });

    const drafts = request.segments.reduce(
      (sum, { shortening }) => sum + (shortening ? shorteningTokens(shortening) : 0),
      0,
    );

    return overhead + drafts;
  }

  private wrapperTokens(): number {
    return estimateTokens(encodeBatch([{ n: this.deps.maxSegmentsPerBatch, markup: "" }]));
  }

  private planPieces(group: SegmentGroup, budget: number): Result<PiecePlan, SegmentFailureCode> {
    return parseMarkup(group.markup)
      .mapError((error): SegmentFailureCode => error.code)
      .flatMap((nodes) => {
        const { shell, core } = peelEdges(nodes);

        return splitNodes(core, budget)
          .mapError((error): SegmentFailureCode => error.code)
          .map((parts) => ({
            shell,
            pieces: parts.map((part, index) => ({
              group,
              nodes: part,
              markup: toMarkup(withoutEmptyGroups(part)),
              separator: separatorBetween(parts[index - 1], part),
              shortening: parts.length === 1 ? group.shortening : undefined,
            })),
          }));
      });
  }

  private async translatePieces(
    pieces: Piece[],
    budget: number,
    scope: RunScope,
  ): Promise<Result<void, ProviderError>> {
    for (const members of this.batchesOf(pieces, budget)) {
      const translated = await this.translateTogether(
        {
          pieces: members,
          stage: firstStageOf(members),
          form: "numbered",
          outputTokens: usualOutputTokens(members),
        },
        scope,
      );

      if (translated.isFailure) return translated;
    }

    return this.repairBroken(budget, scope);
  }

  private async repairBroken(
    budget: number,
    scope: RunScope,
  ): Promise<Result<void, ProviderError>> {
    const repaired = await repairSentences(scope.run.takeRepairs(), (questions) =>
      this.askQuestions(questions, budget, scope),
    );

    if (repaired.isFailure) return Result.fail(repaired.getError());

    for (const { owner, reading } of repaired.getValue())
      scope.run.record(owner, repairedResult(reading));

    return Result.ok();
  }

  private async askQuestions(
    questions: Question<Piece>[],
    budget: number,
    scope: RunScope,
  ): Promise<Result<Map<Question<Piece>, InlineNode[]>, ProviderError>> {
    const asked = new Map(questions.map((question) => [questionPiece(question), question]));
    const answers = new Map<Question<Piece>, InlineNode[]>();

    for (const pieces of this.batchesOf([...asked.keys()], budget)) {
      const outputTokens = usualOutputTokens(pieces);
      const answered = await this.ask(
        { pieces, stage: "repair", form: "numbered", outputTokens },
        scope,
      );

      if (answered.isFailure) return Result.fail(answered.getError());

      for (const [piece, reading] of answered.getValue().results) {
        const question = asked.get(piece);

        if (question !== undefined && reading.isSuccess)
          answers.set(question, withKnownTags(question.nodes, reading.getValue().written));
      }
    }

    return Result.ok(answers);
  }

  private batchesOf(pieces: Piece[], budget: number): Piece[][] {
    const numbered = pieces.map(({ markup }, index) => ({ n: index + 1, markup }));

    return planBatches(numbered, budget, this.deps.maxSegmentsPerBatch).map((batch) =>
      batch.flatMap(({ n }) => pieces[n - 1] ?? []),
    );
  }

  private async translateTogether(
    planned: Attempt,
    scope: RunScope,
  ): Promise<Result<void, ProviderError>> {
    const pending = planned.pieces.filter((piece) => !scope.run.isSettled(piece.group));

    if (pending.length === 0) return Result.ok();

    const attempt: Attempt = { ...planned, pieces: pending };
    const answered = await this.ask(attempt, scope);

    if (answered.isFailure) return Result.fail(answered.getError());

    const answer = answered.getValue();
    const doubtful = doubtfulPieces(attempt, answer, scope.request);

    if (doubtful.length > 0) return this.askWithoutSurroundings(attempt, answer, doubtful, scope);

    const longer = this.longerAttempt(attempt, answer, scope);

    if (longer.isSome()) return this.tryLonger(longer.unwrap(), scope);

    if (wasCutAlone(attempt, answer)) this.cuts.cutAlone();

    return this.translateParts(retriesOf(attempt, this.settledResults(answer), scope.run), scope);
  }

  private async askWithoutSurroundings(
    attempt: Attempt,
    answer: Answer,
    doubtful: Piece[],
    scope: RunScope,
  ): Promise<Result<void, ProviderError>> {
    const sound = this.settledResults(withoutPieces(answer, doubtful));
    const others = await this.translateParts(retriesOf(attempt, sound, scope.run), scope);

    if (others.isFailure) return others;

    return this.translateTogether(
      { ...attempt, pieces: doubtful, outputTokens: usualOutputTokens(doubtful) },
      withoutSurroundings(scope),
    );
  }

  private async translateParts(
    parts: Attempt[],
    scope: RunScope,
  ): Promise<Result<void, ProviderError>> {
    for (const part of parts) {
      const retried = await this.translateTogether(part, scope);

      if (retried.isFailure) return retried;
    }

    return Result.ok();
  }

  private longerAttempt(
    attempt: Attempt,
    answer: Answer,
    { overheadTokens }: RunScope,
  ): Option<Attempt> {
    if (!wasCutAlone(attempt, answer) || !this.cuts.allowsLargerTry()) return Option.none();

    const outputTokens = largestOutputTokens(
      this.deps.contextTokens,
      overheadTokens,
      encodedPieces(attempt.pieces),
    );

    if (outputTokens <= attempt.outputTokens) return Option.none();

    return Option.some({ ...attempt, stage: "unit", form: "bare", outputTokens });
  }

  private async tryLonger(attempt: Attempt, scope: RunScope): Promise<Result<void, ProviderError>> {
    const answered = await this.ask(attempt, scope);

    if (answered.isFailure && answered.getError().code !== "PROVIDER_BAD_RESPONSE")
      return Result.fail(answered.getError());

    const answer = answered.unwrapOr({
      results: tooLong(attempt.pieces),
      leaked: [],
      isCut: true,
    });

    if (answer.isCut) this.cuts.cutAlone();

    for (const [piece, reading] of answer.results) scope.run.read(piece, reading);

    return Result.ok();
  }

  private settledResults({ results, isCut }: Answer): PieceReadings {
    if (!isCut || this.cuts.allowsSmallerParts()) return results;

    return tooLong([...results.keys()]);
  }

  private async ask(
    { pieces, stage, form, outputTokens }: Attempt,
    { request, run, signal, wantsDrafts, glossary }: RunScope,
  ): Promise<Result<Answer, ProviderError>> {
    if (signal?.aborted) return Result.fail(requestCancelled());

    const segments = pieces.map(({ markup, shortening }, index) => ({
      n: index + 1,
      markup,
      shortening,
    }));
    const terms = entriesIn(
      glossary,
      pieces.map(({ markup }) => markup),
    );

    for (const { group, markup } of pieces)
      if (entriesIn(glossary, [markup]).some((entry) => !terms.includes(entry)))
        run.leaveUncached(group);

    const messages = this.deps.prompt.build({
      source: request.source,
      target: request.target,
      brief: request.brief,
      segments,
      form,
      guidelines: this.deps.guidelines,
      glossary: terms,
      surroundings: stage === "repair" ? undefined : request.surroundings,
    });
    const isGuarded = mayLeak(request);
    const canDraft = wantsDrafts && stage === "batch" && !isGuarded;
    const showSegments = stage === "repair" ? ignore : streamedSegments(pieces, run, isGuarded);
    const showDrafts = canDraft ? streamedDrafts(pieces, run) : ignore;
    const response = await this.deps.provider.chat(messages, {
      contextTokens: this.deps.contextTokens,
      maxOutputTokens: outputTokens,
      signal,
      onText: (delta) => {
        showSegments(delta);
        showDrafts(delta);
      },
    });

    const answered = response.map((reply) => answerOf(pieces, reply));

    for (const [piece, result] of answered.map(({ results }) => results).unwrapOr(new Map()))
      if (result.isFailure) run.withdraw(piece);

    if (answered.isSuccess && deliversSome(answered.getValue())) this.cuts.delivered();

    return answered;
  }
}
