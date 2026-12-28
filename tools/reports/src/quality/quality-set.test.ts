import { describe, expect, test } from "bun:test";
import { readFile } from "node:fs/promises";
import { type QualitySegment, qualitySetSchema, segmentsOf } from "./quality-set";

const setWith = (...segments: object[]) => ({
  source: "en",
  target: "fr",
  pages: [{ host: "a.example", title: "A", description: "A", headings: [], segments }],
});

const isValid = (...segments: object[]): boolean =>
  qualitySetSchema.safeParse(setWith(...segments)).success;

const fixedSegments = async (name: string): Promise<QualitySegment[]> => {
  const url = new URL(
    `../../../../packages/translation/fixtures/quality/${name}.json`,
    import.meta.url,
  );

  return segmentsOf(qualitySetSchema.parse(JSON.parse(await readFile(url, "utf8"))));
};

describe("qualitySetSchema", () => {
  test("the_fixed_set_covers_tags_terms_and_traps", async () => {
    const segments = await fixedSegments("en-fr");

    expect(segments.length).toBeWithin(60, 81);
    expect(segments.filter(({ tags }) => tags.length > 0).length).toBeGreaterThanOrEqual(30);
    expect(segments.filter(({ terms }) => terms.length > 0).length).toBeGreaterThanOrEqual(20);
    expect(new Set(segments.flatMap(({ tags }) => tags)).size).toBe(6);
    expect(new Set(segments.flatMap(({ traps }) => traps)).size).toBe(5);
  });

  test("the_held_out_set_shares_no_segment_with_the_work_set", async () => {
    const work = await fixedSegments("tagged-en-fr");
    const heldOut = await fixedSegments("held-out-en-fr");
    const texts = [...work, ...heldOut].map(({ markup }) => markup);

    expect(new Set(texts).size).toBe(texts.length);
  });

  test("refuses_a_segment_that_could_not_be_measured", () => {
    const fork = { term: "fork", accepted: ["fork"] };

    expect(isValid({ id: "a", markup: "A fork", terms: [fork] })).toBe(true);
    expect(isValid({ id: "a", markup: "A branch", terms: [fork] })).toBe(false);
    expect(isValid({ id: "a", markup: "A <g1>fork" })).toBe(false);
    expect(isValid({ id: "a", markup: "A <g1>fork</g1>" })).toBe(false);
    expect(isValid({ id: "a", markup: "A fork", term: [fork] })).toBe(false);
  });

  test("refuses_two_segments_with_the_same_id_or_text", () => {
    expect(isValid({ id: "a", markup: "One" }, { id: "a", markup: "Two" })).toBe(false);
    expect(
      isValid({ id: "a", markup: "One" }, { id: "b", markup: "<g1>One</g1>", tags: ["link"] }),
    ).toBe(false);
  });
});
