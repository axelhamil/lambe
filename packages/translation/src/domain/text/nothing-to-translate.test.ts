import { describe, expect, test } from "bun:test";
import { LanguageCode } from "../language/value-objects/language-code.vo";
import { hasNothingToTranslate } from "./nothing-to-translate";

const french = LanguageCode.create("fr").getValue();

const isPlain = (text: string): boolean => hasNothingToTranslate([text], french);

describe("hasNothingToTranslate", () => {
  test.each([
    "README.md",
    ".gitignore",
    "Dockerfile",
    "docs.example.com",
    "src/options/app.tsx",
    "/usr/local/bin",
    "https://example.com/a?b=c",
    "me@example.com",
    "v1.2.3",
    "v5",
    "2.0.0-rc.1",
    "^18.2.0",
    "react@18.2.0",
    "@some_one",
    "(@alice, @bob)",
    "@scope/widget",
    "u/someone",
    "b5ab025",
    "6f1c2f0e-9b0a-4c1e-8a4e-2f0d6b7c8d9e",
    "OLLAMA_NUM_PARALLEL",
    "useEffect",
    "useEffect()",
    "--no-verify",
    "191k",
    "1.2M",
    "3.2 KB",
    "120 ms",
    "16px",
    "3d",
    "Dec 22",
    "22 Dec 2026",
    "Dec 22, 2026",
    "README.md · 3.2 KB · v1.2.3",
    "12 / 40",
  ])("leaves_alone: %s", (text) => {
    expect(isPlain(text)).toBe(true);
  });

  test.each([
    "Go",
    "Issues",
    "May",
    "March 2026",
    "License",
    "Overview",
    "A",
    "Fix README.md",
    "by @alice",
    "Version 1.2",
    "3 days ago",
    "3 d",
    "5 in",
    "3B",
    "Q3 2026",
    "STEP-1",
    "1.5-hour",
    "24-hour",
    "$9 /month",
    "and/or",
    "Yes/No",
    "red/green/blue",
    "well-known",
    "read-only",
    "SignIn",
    "eBook",
    "file(s)",
    "#climate",
    "effaced",
    "Added 3.2 KB",
    "Read the docs.Then start",
    "是",
    "Привет",
  ])("sends_when_in_doubt: %s", (text) => {
    expect(isPlain(text)).toBe(false);
  });

  test("a_word_glued_to_its_counter_by_the_page_is_still_sent", () => {
    expect(hasNothingToTranslate(["Issues", "12"], french)).toBe(false);
    expect(hasNothingToTranslate(["Go", "1.2"], french)).toBe(false);
    expect(hasNothingToTranslate(["191", "k"], french)).toBe(true);
  });

  test("a_word_of_the_target_language_is_left_alone_only_for_that_target", () => {
    const german = LanguageCode.create("de").getValue();
    const canadian = LanguageCode.create("fr-CA").getValue();

    expect(isPlain("Répondre")).toBe(true);
    expect(isPlain("Commentaires (12)")).toBe(true);
    expect(isPlain("S’abonner")).toBe(true);
    expect(hasNothingToTranslate(["Répondre"], canadian)).toBe(true);
    expect(hasNothingToTranslate(["Répondre"], german)).toBe(false);
    expect(isPlain("Reply")).toBe(false);
    expect(isPlain("Répondre to all")).toBe(false);
  });
});
