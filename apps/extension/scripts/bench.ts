import { mkdir } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { parseArgs } from "node:util";
import { EXCLUDED_SELECTOR } from "@lambe/translation/infrastructure/dom/protected-nodes";
import { z } from "zod";
import { TOGGLE_MESSAGE } from "../src/messaging/toggle.contract";
import { PAGE_SCRIPT } from "../src/permissions";
import { defaultSettings, type Settings } from "../src/settings/settings";
import { SETTINGS_KEY } from "../src/settings/settings-store";
import { type Browser, launchBrowser, until } from "./bench/browser";
import { type ModelBackend, ModelRecorder, modelApi } from "./bench/model-server";
import { installProbe } from "./bench/page-probe";
import { findFixture } from "./serve-fixtures";

const PAGES = [
  { name: "docs", path: "github-fork-a-repo.html", stylesheet: "docs-layout.css" },
  { name: "wikipedia", path: "wikipedia.html" },
  { name: "github", path: "repo-blob-readme.html" },
  { name: "mdn", path: "mdn.html" },
  { name: "panel", path: "panel.html" },
];

type BenchPage = (typeof PAGES)[number];

const EXTENSION = resolve(import.meta.dir, "../.output/chrome-mv3");

const QUIET_MS = 1000;

const PAGE_TIMEOUT_MS = 180_000;

const reportSchema = z.object({
  firstBlockAt: z.number().nullable(),
  screenDoneAt: z.number().nullable(),
  screenBlocks: z.number(),
  screenLeft: z.number(),
  blocks: z.number(),
  left: z.number(),
  leftSamples: z.array(z.string()),
});

const aheadSchema = z.object({ aheadBlocks: z.number(), aheadLeft: z.number() });

const { values: options } = parseArgs({
  options: {
    ollama: { type: "string" },
    model: { type: "string", default: "translategemma:12b" },
    latency: { type: "string", default: "200" },
    tps: { type: "string", default: "80" },
    slots: { type: "string", default: "1" },
    "fail-at": { type: "string" },
    page: { type: "string", multiple: true },
    out: { type: "string", default: resolve(import.meta.dir, "../.output/bench.json") },
  },
});

const positive = z.coerce.number().int().positive();

const backend: ModelBackend = options.ollama
  ? { kind: "ollama", url: options.ollama.replace(/\/+$/, "") }
  : {
      kind: "fake",
      latencyMs: positive.parse(options.latency),
      tokensPerSecond: positive.parse(options.tps),
      slots: positive.parse(options.slots),
    };

const failAt = options["fail-at"] === undefined ? undefined : positive.parse(options["fail-at"]);

const answerModel = modelApi(backend, options.model);

async function servedPage(pathname: string): Promise<Response> {
  const found = await findFixture(pathname);

  if (!found) return new Response("Not found", { status: 404 });

  const stylesheet = PAGES.find(({ path }) => `/${path}` === pathname)?.stylesheet;

  if (!stylesheet) return found;

  const html = await found.text();

  return new Response(
    html.replace("</head>", `<link rel="stylesheet" href="${stylesheet}"></head>`),
    {
      headers: { "Content-Type": "text/html; charset=utf-8" },
    },
  );
}

function settingsFor(origin: string): Settings {
  const defaults = defaultSettings("en");

  return {
    ...defaults,
    consentAt: Date.now(),
    target: "fr",
    provider: { ...defaults.provider, baseUrl: origin, model: options.model },
  };
}

async function openExtension(browser: Browser, origin: string): Promise<string> {
  const worker = await browser.attach(
    ({ type, url }) => type === "service_worker" && url.startsWith("chrome-extension://"),
    "the extension worker (does this browser still accept --load-extension?)",
  );

  await browser.closeTarget(({ url }) => url.endsWith("/options.html"), "the welcome tab");
  await until(
    async () =>
      (await browser.cdp.evaluate(worker, "typeof chrome.storage?.local")) === "object" ||
      undefined,
    10_000,
    "the extension storage",
  );
  await browser.cdp.evaluate(
    worker,
    `chrome.storage.local.set(${JSON.stringify({ [SETTINGS_KEY]: settingsFor(origin) })})`,
  );

  return worker;
}

function clickExpression(url: string): string {
  return `(async () => {
    const [tab] = await chrome.tabs.query({ url: ${JSON.stringify(url)} });
    const clickedAt = Date.now();
    await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: [${JSON.stringify(PAGE_SCRIPT)}] });
    await chrome.tabs.sendMessage(tab.id, ${JSON.stringify(TOGGLE_MESSAGE)});
    return clickedAt;
  })()`;
}

async function measure(page: BenchPage) {
  const recorder = new ModelRecorder(failAt);
  const server = Bun.serve({
    hostname: "127.0.0.1",
    port: 0,
    idleTimeout: 0,
    async fetch(request) {
      return (
        (await answerModel(request, recorder)) ?? (await servedPage(new URL(request.url).pathname))
      );
    },
  });
  const browser = await launchBrowser(EXTENSION);

  try {
    const origin = server.url.origin;
    const url = `${origin}/${page.path}`;
    const worker = await openExtension(browser, origin);
    const tab = await browser.openTab();
    const { cdp } = browser;

    await cdp.send("Page.enable", {}, tab);

    const loaded = cdp.once("Page.loadEventFired", tab);

    await cdp.send("Page.navigate", { url }, tab);
    await loaded;
    await cdp.send("Page.bringToFront", {}, tab);
    await cdp.evaluate(tab, `(${installProbe})(${JSON.stringify(EXCLUDED_SELECTOR)})`);

    const idle = (since: number): Promise<true> =>
      until(
        async () => {
          const changedAt = z
            .number()
            .parse(await cdp.evaluate(tab, "window.lambeBench.lastChangeAt()"));
          const settled = Date.now() - Math.max(changedAt, since) >= QUIET_MS;

          return (settled && recorder.quietFor(QUIET_MS)) || undefined;
        },
        PAGE_TIMEOUT_MS,
        `${page.name} to settle`,
      );

    const clickedAt = z.number().parse(await cdp.evaluate(worker, clickExpression(url)));

    await idle(Date.now());

    const firstScreen = recorder.totals();
    const ahead = aheadSchema.parse(await cdp.evaluate(tab, "window.lambeBench.ahead()"));
    const steps = z.number().parse(await cdp.evaluate(tab, "window.lambeBench.scrollSteps()"));

    for (let step = 0; step < steps; step += 1) {
      await cdp.evaluate(tab, `window.lambeBench.scrollTo(${step})`);
      await idle(Date.now());
    }

    const report = reportSchema.parse(await cdp.evaluate(tab, "window.lambeBench.report()"));
    const totals = recorder.totals();
    const sinceClick = (at: number | null) => (at === null ? null : at - clickedAt);

    return {
      page: page.name,
      firstBlockMs: sinceClick(report.firstBlockAt),
      fullScreenMs: sinceClick(report.screenDoneAt),
      screenRequests: firstScreen.requests,
      requests: totals.requests,
      segments: totals.segments,
      shortSegments: totals.short,
      shortShare: totals.segments === 0 ? 0 : Math.round((100 * totals.short) / totals.segments),
      screenBlocks: report.screenBlocks,
      screenLeft: report.screenLeft,
      ...ahead,
      blocks: report.blocks,
      left: report.left,
      leftSamples: report.leftSamples,
    };
  } finally {
    await browser.close();
    await server.stop(true);
  }
}

const selected = PAGES.filter(({ name }) => options.page?.includes(name) ?? true);

const results = [];

for (const page of selected) results.push(await measure(page));

const model =
  backend.kind === "fake"
    ? `fake model, ${backend.latencyMs} ms latency, ${backend.tokensPerSecond} tokens/s, ${backend.slots} slots (the real model is not measured)`
    : `${options.model} on ${backend.url}`;

await mkdir(dirname(options.out), { recursive: true });
await Bun.write(options.out, `${JSON.stringify({ model, results }, null, 2)}\n`);

process.stdout.write(`\n${model}\n`);
console.table(
  results.map(({ leftSamples, shortSegments, ...row }) => ({ ...row })),
  [
    "page",
    "firstBlockMs",
    "fullScreenMs",
    "screenRequests",
    "requests",
    "segments",
    "shortShare",
    "screenLeft",
    "aheadBlocks",
    "aheadLeft",
    "left",
    "blocks",
  ],
);
process.stdout.write(`Full report in ${options.out}\n`);
