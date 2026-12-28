import { z } from "zod/mini";
import { type Check, type Measures, measuresSchema, sentMarkupOf } from "./measures";

const count = z.number().check(z.int(), z.nonnegative());

const figuresSchema = z.object({
  durationMs: count,
  requests: count,
  tokens: z.nullable(z.object({ prompt: count, output: count })),
});

export type RunFigures = z.infer<typeof figuresSchema>;

const reportedSegmentSchema = z.object({
  id: z.string(),
  source: z.string(),
  first: z.nullable(z.string()),
  final: z.nullable(z.string()),
  failure: z.nullable(z.string()),
  measures: measuresSchema,
});

export type ReportedSegment = z.infer<typeof reportedSegmentSchema>;

export const qualityReportSchema = z.extend(figuresSchema, {
  createdAt: z.iso.datetime(),
  provider: z.string(),
  model: z.string(),
  promptVersion: z.string(),
  setId: z.string(),
  segments: z.array(reportedSegmentSchema),
});

export type QualityReport = z.infer<typeof qualityReportSchema>;

interface Metric {
  name: string;
  value: number | null;
  total?: number;
}

type CheckName = {
  [Name in keyof Measures]: Measures[Name] extends Check ? Name : never;
}[keyof Measures];

function sumOf(values: number[]): number {
  return values.reduce((sum, value) => sum + value, 0);
}

function missedOf(name: string, check: CheckName, segments: ReportedSegment[]): Metric {
  const checks = segments.map(({ measures }) => measures[check]);

  return {
    name,
    value: sumOf(checks.map(({ missed }) => missed.length)),
    total: sumOf(checks.map(({ total }) => total)),
  };
}

function keptOf(name: string, check: CheckName, segments: ReportedSegment[]): Metric {
  const { value, total = 0 } = missedOf(name, check, segments);

  return { name, value: total - (value ?? 0), total };
}

function countOf(
  name: string,
  segments: ReportedSegment[],
  matches: (segment: ReportedSegment) => boolean,
): Metric {
  return { name, value: segments.filter(matches).length, total: segments.length };
}

export function metricsOf({ segments, durationMs, requests, tokens }: QualityReport): Metric[] {
  return [
    countOf("failed segments", segments, ({ failure }) => failure !== null),
    countOf(
      "failed tagged segments",
      segments.filter(({ measures }) => measures.tagsAtFirst.total > 0),
      ({ measures }) => measures.fallback,
    ),
    countOf("asked more than once", segments, ({ measures }) => measures.requests > 1),
    missedOf("tags lost, first reply", "tagsAtFirst", segments),
    missedOf("tags lost, at the end", "tagsAtEnd", segments),
    keptOf("terms respected", "terms", segments),
    keptOf("numbers kept", "numbers", segments),
    keptOf("negations kept", "negations", segments),
    countOf("left in English", segments, ({ measures }) => measures.leftInSource),
    countOf("with glued words", segments, ({ measures }) => measures.gluedWords.length > 0),
    { name: "seconds", value: Math.round(durationMs / 100) / 10 },
    { name: "requests", value: requests },
    { name: "prompt tokens", value: tokens?.prompt ?? null },
    { name: "output tokens", value: tokens?.output ?? null },
  ];
}

function shownMetric({ value, total }: Metric): string {
  if (value === null) return "unknown";

  return total === undefined ? `${value}` : `${value}/${total}`;
}

function shownChange(before: number | null, after: number | null): string {
  if (before === null || after === null) return "unknown";

  const change = Math.round((after - before) * 10) / 10;

  return change > 0 ? `+${change}` : `${change}`;
}

type Row = Record<string, string>;

export function summaryRows(report: QualityReport): Row[] {
  return metricsOf(report).map((metric) => ({ measure: metric.name, result: shownMetric(metric) }));
}

export function comparisonRows(before: QualityReport, after: QualityReport): Row[] {
  const latest = new Map(metricsOf(after).map((metric) => [metric.name, metric]));

  return metricsOf(before).flatMap((metric) => {
    const next = latest.get(metric.name);

    if (next === undefined) return [];

    return [
      {
        measure: metric.name,
        before: shownMetric(metric),
        after: shownMetric(next),
        change: shownChange(metric.value, next.value),
      },
    ];
  });
}

export function defectsOf({ failure, measures }: ReportedSegment): string[] {
  if (failure !== null) return [`failed: ${failure}`];

  const missed: [string, Check][] = [
    ["tag lost", measures.tagsAtEnd],
    ["term", measures.terms],
    ["number", measures.numbers],
    ["lost", measures.negations],
  ];
  const defects = missed.flatMap(([label, check]) =>
    check.missed.map((name) => `${label}: ${name}`),
  );

  const glued = measures.gluedWords.map((word) => `glued: ${word}`);

  return [...defects, ...glued, ...(measures.leftInSource ? ["left in English"] : [])];
}

function escaped(cell: string): string {
  return cell
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll("|", "\\|")
    .replace(/\s*\n\s*/g, " ");
}

function markdownTable(rows: Row[]): string {
  const [first] = rows;

  if (first === undefined) return "None.";

  const headers = Object.keys(first);
  const lines = rows.map((row) => headers.map((header) => escaped(row[header] ?? "")));

  return [headers, headers.map(() => "---"), ...lines]
    .map((cells) => `| ${cells.join(" | ")} |`)
    .join("\n");
}

export function titleOf({ model, provider, promptVersion, createdAt }: QualityReport): string {
  return `${model} (${provider}), prompt ${promptVersion}, ${createdAt}`;
}

function shownFirst({ first, final }: ReportedSegment): string {
  if (first === null) return "none";

  const isSame = first === final || (final !== null && first === sentMarkupOf(final));

  return isSame ? "same" : first;
}

export function reportMarkdown(report: QualityReport): string {
  const segments = report.segments.map((segment) => ({
    id: segment.id,
    source: segment.source,
    translation: segment.final ?? "",
    defects: defectsOf(segment).join(", "),
    "first reply": shownFirst(segment),
  }));

  return [
    `# Quality of ${titleOf(report)}`,
    `Set ${report.setId}. A failed segment counts as missing all its tags, terms, numbers and negations.`,
    markdownTable(summaryRows(report)),
    "## Side by side",
    markdownTable(segments),
    "",
  ].join("\n\n");
}

export function changedSegments(before: QualityReport, after: QualityReport): Row[] {
  const latest = new Map(after.segments.map((segment) => [segment.id, segment]));

  return before.segments.flatMap((segment) => {
    const next = latest.get(segment.id);

    if (next === undefined || next.final === segment.final) return [];

    return [
      {
        id: segment.id,
        source: segment.source,
        before: segment.final ?? "",
        after: next.final ?? "",
        "defects before": defectsOf(segment).join(", "),
        "defects after": defectsOf(next).join(", "),
      },
    ];
  });
}

export function comparisonMarkdown(before: QualityReport, after: QualityReport): string {
  return [
    "# Quality, before and after",
    `Before: ${titleOf(before)}\n\nAfter: ${titleOf(after)}`,
    markdownTable(comparisonRows(before, after)),
    "## Translations that changed",
    markdownTable(changedSegments(before, after)),
    "",
  ].join("\n\n");
}
