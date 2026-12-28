import { describe, expect, test } from "bun:test";
import type { Measures } from "./measures";
import {
  changedSegments,
  comparisonRows,
  type QualityReport,
  type ReportedSegment,
  reportMarkdown,
  summaryRows,
} from "./report";

const none = { total: 0, missed: [] };

const segment = (
  id: string,
  final: string | null,
  measures: Partial<Measures> = {},
): ReportedSegment => ({
  id,
  source: `Source <g1>${id}</g1> | A`,
  first: final,
  final,
  failure: final === null ? "PLACEHOLDER_LOST" : null,
  measures: {
    requests: 1,
    fallback: final === null,
    tagsAtFirst: none,
    tagsAtEnd: none,
    terms: none,
    numbers: none,
    negations: none,
    leftInSource: false,
    gluedWords: [],
    ...measures,
  },
});

const report = (segments: ReportedSegment[], fields: Partial<QualityReport> = {}) => ({
  createdAt: "2026-12-22T10:00:00.000Z",
  provider: "ollama",
  model: "translategemma:12b",
  promptVersion: "5",
  setId: "abc",
  durationMs: 12_340,
  requests: 4,
  tokens: { prompt: 100, output: 50 },
  segments,
  ...fields,
});

const before = report([
  segment("a", "un", { terms: { total: 2, missed: ["fork"] } }),
  segment("b", null, { terms: { total: 1, missed: ["merge"] } }),
]);

const after = report(
  [segment("a", "un", { terms: { total: 2, missed: [] } }), segment("b", "deux")],
  { durationMs: 10_000, tokens: null },
);

const measured = (name: string) => ({
  summary: summaryRows(before).find(({ measure }) => measure === name)?.result,
  change: comparisonRows(before, after).find(({ measure }) => measure === name)?.change,
});

describe("quality report", () => {
  test("sums_up_a_run_and_its_change", () => {
    expect(measured("failed segments")).toEqual({ summary: "1/2", change: "-1" });
    expect(measured("terms respected")).toEqual({ summary: "1/3", change: "+1" });
    expect(measured("seconds")).toEqual({ summary: "12.3", change: "-2.3" });
    expect(measured("prompt tokens")).toEqual({ summary: "100", change: "unknown" });
  });

  test("lists_only_the_translations_that_changed", () => {
    expect(changedSegments(before, after)).toMatchObject([
      { id: "b", before: "", after: "deux", "defects before": "failed: PLACEHOLDER_LOST" },
    ]);
  });

  test("shows_tags_and_pipes_as_text_in_markdown", () => {
    const markdown = reportMarkdown(before);

    expect(markdown).toContain("| a | Source &lt;g1>a&lt;/g1> \\| A | un | term: fork | same |");
  });
});
