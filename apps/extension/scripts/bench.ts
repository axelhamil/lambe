import { mkdir, rm } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { parseArgs } from "node:util";
import { PAGE_SCRIPT } from "@lambe/access/domain/extension-scripts";
import { EXCLUDED_SELECTOR } from "@lambe/pages/infrastructure/dom/tree/protected-nodes";
import { defaultSettings, type Settings } from "@lambe/settings/domain/settings";
import { SETTINGS_KEY } from "@lambe/settings/infrastructure/chrome/settings-store";
import { z } from "zod/mini";
import type { TabMessage } from "../src/infrastructure/messaging/tab-messages";
import { type Browser, launchBrowser, until } from "./bench/browser";
import { type ModelBackend, ModelRecorder, modelApi, requestLevels } from "./bench/model-server";
import { installProbe } from "./bench/page-probe";
import { answerInPlaceOf, extensionAllowedOn } from "./bench/site-address";
import { findFixture } from "./serve-fixtures";

interface BenchPage {
  name: string;
  url: string;
  mainText: string;
  path?: string;
  stylesheet?: string;
  html?: string;
}

const PAGES: BenchPage[] = [
  {
    name: "docs",
    url: "https://docs.github.com/en/get-started/quickstart/fork-a-repo",
    path: "github-fork-a-repo.html",
    stylesheet: "docs-layout.css",
    mainText: "main h1, [data-testid=lead] *, #article-contents *",
  },
  {
    name: "wikipedia",
    url: "https://en.wikipedia.org/wiki/Elmford",
    path: "wikipedia.html",
    mainText: ".content *:not(.infobox, .infobox *)",
  },
  {
    name: "github",
    url: "https://github.com/acme/widget/blob/main/README.md",
    path: "repo-blob-readme.html",
    mainText: ".markdown-body *",
  },
  {
    name: "github-repo",
    url: "https://github.com/acme/widget",
    path: "sites/github-repo.html",
    mainText: ".markdown-body *, h2 + p",
  },
  {
    name: "mdn",
    url: "https://developer.mozilla.org/en-US/docs/Web/API/Board",
    path: "mdn.html",
    mainText: "article *",
  },
  {
    name: "panel",
    url: "https://chat.example/thread",
    path: "panel.html",
    mainText: "article *:not(.meta, .meta *)",
  },
];

const MENUS =
  "nav, aside, button, [role=banner], [role=navigation], [role=contentinfo], body > header, body > footer";

const savedPageSchema = z.object({
  name: z.string(),
  url: z.url(),
  mainText: z.string(),
  html: z.string(),
});

const QUIET_MS = 1000;

const PAGE_TIMEOUT_MS = 180_000;

const reportSchema = z.object({
  firstWordsAt: z.nullable(z.number()),
  meanWordsAt: z.nullable(z.number()),
  longestTaskMs: z.number(),
  layoutShift: z.number(),
  heightFlips: z.number(),
  firstBlockAt: z.nullable(z.number()),
  screenDoneAt: z.nullable(z.number()),
  mainDoneAt: z.nullable(z.number()),
  mainBlocks: z.number(),
  mainLeft: z.number(),
  screenBlocks: z.number(),
  screenLeft: z.number(),
  blocks: z.number(),
  left: z.number(),
  leftSamples: z.array(z.string()),
});

const textsSchema = z.object({ main: z.array(z.string()), menus: z.array(z.string()) });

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
    saved: { type: "string", multiple: true },
    "first-screen": { type: "boolean", default: false },
    extension: { type: "string", default: resolve(import.meta.dir, "../.output/chrome-mv3") },
    out: { type: "string", default: resolve(import.meta.dir, "../.output/bench.json") },
  },
});

const positive = z.coerce.number().check(z.int(), z.positive());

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

async function servedPage(page: BenchPage, url: string): Promise<Response> {
  if (url === page.url && page.html)
    return new Response(page.html, { headers: { "Content-Type": "text/html; charset=utf-8" } });

  const { stylesheet } = page;
  const file = url === page.url ? page.path : new URL(url).pathname.split("/").at(-1);
  const found = file ? await findFixture(`/${file}`) : undefined;

  if (!found) return new Response("Not found", { status: 404 });

  if (!stylesheet || url !== page.url) return found;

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
    await chrome.tabs.sendMessage(tab.id, ${JSON.stringify({ type: "lambe/toggle" } satisfies TabMessage)});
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
      return (await answerModel(request, recorder)) ?? new Response("Not found", { status: 404 });
    },
  });
  const extension = await extensionAllowedOn(options.extension, [page.url]);
  const browser = await launchBrowser(extension);

  try {
    const origin = server.url.origin;
    const { url } = page;
    const worker = await openExtension(browser, origin);
    const tab = await browser.openTab();
    const { cdp } = browser;

    await cdp.send("Page.enable", {}, tab);
    await answerInPlaceOf(url, { cdp, tab }, (asked) => servedPage(page, asked));

    const loaded = cdp.once("Page.loadEventFired", tab);

    await cdp.send("Page.navigate", { url }, tab);
    await loaded;
    await cdp.send("Page.bringToFront", {}, tab);
    await cdp.evaluate(
      tab,
      `(${installProbe})(${[EXCLUDED_SELECTOR, page.mainText, MENUS].map((part) => JSON.stringify(part)).join(", ")})`,
    );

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

    const texts = textsSchema.parse(await cdp.evaluate(tab, "window.lambeBench.texts()"));
    const clickedAt = z.number().parse(await cdp.evaluate(worker, clickExpression(url)));

    await idle(Date.now());

    const firstScreen = recorder.totals();
    const levels = requestLevels(recorder.sent(), texts);
    const ahead = aheadSchema.parse(await cdp.evaluate(tab, "window.lambeBench.ahead()"));
    const steps = options["first-screen"]
      ? 0
      : z.number().parse(await cdp.evaluate(tab, "window.lambeBench.scrollSteps()"));

    for (let step = 0; step < steps; step += 1) {
      await cdp.evaluate(tab, `window.lambeBench.scrollTo(${step})`);
      await idle(Date.now());
    }

    const report = reportSchema.parse(await cdp.evaluate(tab, "window.lambeBench.report()"));
    const totals = recorder.totals();
    const sinceClick = (at: number | null) => (at === null ? null : at - clickedAt);

    return {
      page: page.name,
      firstWordsMs: sinceClick(report.firstWordsAt),
      meanWordsMs: sinceClick(report.meanWordsAt),
      firstBlockMs: sinceClick(report.firstBlockAt),
      mainTextMs: sinceClick(report.mainDoneAt),
      fullScreenMs: sinceClick(report.screenDoneAt),
      longestTaskMs: report.longestTaskMs,
      layoutShift: report.layoutShift,
      heightFlips: report.heightFlips,
      screenRequests: firstScreen.requests,
      mainRequests: levels.main,
      sideRequests: levels.side,
      menuRequests: levels.menu,
      mainBlocks: report.mainBlocks,
      mainLeft: report.mainLeft,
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
    await rm(extension, { recursive: true, force: true });
  }
}

const savedPages = await Promise.all(
  (options.saved ?? []).map(async (file) => savedPageSchema.parse(await Bun.file(file).json())),
);

const selected = [
  ...PAGES.filter(({ name }) => options.page?.includes(name) ?? savedPages.length === 0),
  ...savedPages,
];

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
    "firstWordsMs",
    "meanWordsMs",
    "firstBlockMs",
    "mainTextMs",
    "fullScreenMs",
    "longestTaskMs",
    "layoutShift",
    "heightFlips",
    "screenRequests",
    "mainRequests",
    "sideRequests",
    "menuRequests",
    "mainLeft",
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
