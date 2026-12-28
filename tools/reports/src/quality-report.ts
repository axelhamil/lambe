import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { modelProfileOf } from "@lambe/batches/domain/prompt/model-profile";
import { PROMPT_VERSION } from "@lambe/batches/domain/prompt/prompt-version";
import { sha256Hasher } from "@lambe/batches/infrastructure/hashing/sha256-hasher";
import { Option } from "@lambe/kernel/option";
import { ConnectionCheck } from "@lambe/providers/application/services/connection-check";
import { OllamaProvider } from "@lambe/providers/infrastructure/ollama/ollama-provider";
import { OpenAiCompatibleProvider } from "@lambe/providers/infrastructure/openai-compatible/openai-compatible-provider";
import type { ModelCatalog } from "@lambe/translation/application/ports/model-catalog";
import type { TranslationProvider } from "@lambe/translation/application/ports/translation-provider";
import { runQualitySet } from "./quality/quality-run";
import { qualitySetSchema } from "./quality/quality-set";
import {
  comparisonMarkdown,
  comparisonRows,
  type QualityReport,
  qualityReportSchema,
  reportMarkdown,
  summaryRows,
  titleOf,
} from "./quality/report";

const TIMEOUT_MS = 120_000;

const SET_ID_LENGTH = 12;

const setFileOf = (name: string): URL =>
  new URL(`../../../packages/translation/fixtures/quality/${name}.json`, import.meta.url);

const DEFAULT_OUT = fileURLToPath(new URL("../.output/quality", import.meta.url));

const { values: options, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    model: { type: "string", default: "translategemma:12b" },
    "base-url": { type: "string", default: "http://localhost:11434" },
    out: { type: "string", default: DEFAULT_OUT },
    set: { type: "string", default: "en-fr" },
    compare: { type: "boolean", default: false },
  },
});

function providerOf(model: string, baseUrl: string): TranslationProvider & ModelCatalog {
  const config = { baseUrl, model, fetch, timeoutMs: TIMEOUT_MS };

  if (!/\/v1\/*$/.test(baseUrl)) return new OllamaProvider({ ...config, origin: "this script" });

  return new OpenAiCompatibleProvider({
    ...config,
    apiKey: Option.fromNullable(process.env.LAMBE_API_KEY),
    now: Date.now,
  });
}

async function assertReady(provider: TranslationProvider & ModelCatalog): Promise<void> {
  const { model } = provider;
  const checked = await new ConnectionCheck({ connect: () => provider }).check({
    kind: provider.id === "ollama" ? "ollama" : "openai-compatible",
    baseUrl: options["base-url"],
    model,
    apiKey: "",
  });

  if (checked.isFailure) throw new Error(checked.getError().message);

  if (!checked.getValue().modelInstalled) throw new Error(`Model ${model} is not installed.`);

  const warmUp = await provider.chat([{ role: "user", content: "Hello" }], {
    contextTokens: modelProfileOf(model).contextTokens,
    maxOutputTokens: 8,
  });

  if (warmUp.isFailure) throw new Error(warmUp.getError().message);
}

async function measuredReport(): Promise<QualityReport> {
  const provider = providerOf(options.model, options["base-url"]);
  const file = await readFile(setFileOf(options.set), "utf8");
  const set = qualitySetSchema.parse(JSON.parse(file));

  await assertReady(provider);

  const run = await runQualitySet(set, {
    provider,
    profile: modelProfileOf(provider.model),
    now: () => performance.now(),
  });

  if (run.isFailure) throw new Error(run.getError().message);

  const setHash = await sha256Hasher.sha256Hex(file);

  return {
    createdAt: new Date().toISOString(),
    provider: provider.id,
    model: provider.model,
    promptVersion: PROMPT_VERSION,
    setId: setHash.slice(0, SET_ID_LENGTH),
    ...run.getValue(),
  };
}

async function saved(name: string, content: string): Promise<void> {
  const path = join(options.out, name);

  await mkdir(options.out, { recursive: true });
  await writeFile(path, content);
  console.log(path);
}

async function measure(): Promise<void> {
  const report = await measuredReport();
  const name = `${options.set}-${report.model}-${report.createdAt}`.replace(/[^\w.-]+/g, "-");

  console.log(titleOf(report));
  console.table(summaryRows(report));
  await saved(`${name}.json`, `${JSON.stringify(report, null, 2)}\n`);
  await saved(`${name}.md`, reportMarkdown(report));
}

async function loadReport(path: string): Promise<QualityReport> {
  return qualityReportSchema.parse(JSON.parse(await readFile(path, "utf8")));
}

async function compare(): Promise<void> {
  const [first, second] = positionals;

  if (first === undefined || second === undefined || positionals.length > 2)
    throw new Error("Pass 2 JSON reports: --compare before.json after.json");

  const before = await loadReport(first);
  const after = await loadReport(second);

  if (before.setId !== after.setId)
    throw new Error("These reports come from 2 different versions of the set.");

  console.log(`Before: ${titleOf(before)}\nAfter: ${titleOf(after)}`);
  console.table(comparisonRows(before, after));
  await saved("comparison.md", comparisonMarkdown(before, after));
}

try {
  await (options.compare ? compare() : measure());
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
