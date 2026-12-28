# Architecture of Lambë

Where things live, what may import what, and the path of one click. Commands and builds are in [development.md](development.md); the traps of each part are in the `AGENTS.md` next to it.

## Glossary

| Word | Meaning | Where it lives |
| --- | --- | --- |
| Block, passage | A piece of page text translated as a whole. The UI says passage | `packages/translation/src/domain/text/block.ts` |
| Segment | One text of a request: a block, a caption sentence or a paragraph of a selection | `packages/translation/src/domain/contract/segment.ts` |
| Markup | A segment as the model sees it, its links and bold turned into numbered tags | `packages/translation/src/domain/text/markup.ts` |
| Brief | What the model is told about the page or the video | `packages/translation/src/domain/contract/content-brief.ts` |
| Request pump | Sends requests, several at once, and decides on retries | `packages/translation/src/application/dispatch/request-pump.ts` |
| Surface | The port to the page or the player, read and painted | `page-surface.ts` and `caption-surface.ts`, in the `application/ports` of their module |
| Visit | What the user asked for on this page: language, view, automatic or not | `apps/extension/src/application/pages/sessions/page-visit.ts` |
| Track, sentence | The captions of a video in one language, cut into sentences | `modules/captions/src/domain/sentence` |
| Shortening | Asking again for a caption too long to read in time | `modules/captions/src/domain/shortening` |
| Autostart | The rule that starts captions on their own, and the videos held back from it | `modules/captions/src/domain/playback/autostart.aggregate.ts` |
| Batch, piece | The segments of one call to the model; a long segment is cut into pieces | `modules/batches/src/domain/piece` |
| Repair | A new question for a link or a sentence the model lost | `modules/batches/src/domain/repair` |
| Lease | How long Lambë asked for a model to stay in memory | `modules/providers/src/domain/model-lease` |
| Settings in use | The settings a page or a player follows, and what changed in them | `modules/settings/src/domain/settings-in-use` |
| Worker | The background script, the only one that asks the model for a translation | `apps/extension/src/composition/background.ts` |
| Dot, "bubble" in code | The button on the edge of the page | `apps/extension/src/presentation/pages/dot` |

## Parts

```text
apps/extension/         the WXT extension
  entrypoints/          one file per script, a call to composition
  src/composition/      builds the use cases and plugs the adapters
  src/application/      actions that join several modules, by domain
  src/presentation/     what is drawn, by feature; shell/ is what features share
  src/infrastructure/   messages, logs and browser APIs that belong to no module
modules/                one folder per domain, never importing each other
  pages/                reads, translates and restores a web page
  captions/             YouTube captions: track, timing, transcript, export
  selection/            the selected or typed text
  batches/              turns a request into prompts, reads and repairs the answers, caches
  providers/            Ollama and OpenAI-compatible servers, model memory, connection test
  settings/             settings, API key, what changed
  access/               consent, site permissions, script registration
packages/translation/   what modules share: contracts, text, languages, request pump; test fixtures
packages/kernel/        Result, Option, value object, aggregate, domain event, event bus
tools/reports/          quality and caption reports, run by hand against a real model
tooling/                Biome plugins, CI scripts
```

## Layers and imports

Each module has 3 layers. An aggregate holds a state that must stay consistent, a use case is one action, a file in `sessions/` keeps state between actions.

| Layer | May import |
| --- | --- |
| `domain` | `domain`, the kernel, Zod |
| `application` | `domain`, `application`, the kernel, Zod |
| `infrastructure` | the layers above, and the browser |

- A module imports packages, never another module nor the app. What it needs from elsewhere is a port, which the app plugs.
- A package never imports a module, an app or a tool.
- Everything goes through the `exports` of a `package.json`, never through a path into another package.
- In the app, `application` sees neither the screen nor the browser, `infrastructure` draws nothing, `presentation/shell` knows no feature, and only `composition` puts the parts together.
- Page, YouTube and worker scripts never load React. Calls to the model leave from the worker or the options page, never from a page (no check for this one).

`pnpm check:boundaries` fails on the others; the rules are in `.dependency-cruiser.cjs`.

## Events

An aggregate records what happened, the use case publishes it once the change is done, and an `EventBus` calls the reactions. There is one bus per page and one per player; the worker and the options page have none. It is synchronous: every reaction has run when `publish` returns.

| Event | Who reacts |
| --- | --- |
| **Page** (`modules/pages`) | |
| `PageTranslationStarted`, `PageTranslated`, `PageTranslationFailed`, `OriginalPageShown` | The viewers of the state: the dot redraws, the port to the worker closes on the original |
| `TargetLanguageChanged` | The translation is outdated and asked again |
| `AwaitedPassagesChanged` | The marks beside the passages that wait |
| **Captions** (`modules/captions`) | |
| `CaptionsTurnedOn` | Autostart notes who started, and lets the video start on its own again |
| `CaptionsTurnedOff`, by the user only | Autostart holds this video |
| `CaptionsFailed` | Autostart holds this video |
| `CaptionsTranslated` | Autostart releases this video |
| **Settings** (`modules/settings`) | |
| `TargetLanguageChanged` | The page or the captions change language |
| `PageViewChanged`, `DotPlaceChanged`, `PassageKeyChanged` | The page changes its view, the place of the dot, the key to hold |
| `TranslationRecipeChanged` (model or glossary) | The page is translated again if it is concerned |
| `CaptionStyleChanged` | The captions are restyled |
| `SettingsChanged`, always last | The page redraws the dot, reminds the shortcut and translates on its own if a rule says so; the player follows the start rule |

`TargetLanguageChanged` exists twice: the one of settings says the default changed, the one of pages that this page did. Who listens is written in `page-translation.ts`, `captions.module.ts`, `follow-page-settings.ts` and `follow-caption-settings.ts`. Progress and word by word previews are direct calls, not events: they come too often.

## One click on a page

1. **Presentation.** The dot (`presentation/pages/dot`) calls `TogglePageUseCase`, bound in `composition/page/quick-panel-actions.ts`.
2. **App.** `PageRequests` checks the consent, asks the worker to load the model and calls the module through the `ShownPage` port.
3. **Module.** `TogglePageTranslationUseCase` changes the `PageTranslation` aggregate, publishes its events, then opens the page: `DomPageSurface` reads the blocks and watches them.
4. **Requests.** `BlockRequests` chooses the next blocks, what is on screen first, and its request pump runs the `TranslateBatchUseCase` of `pages` for each batch.
5. **To the worker.** `PortBatchTranslator` sends the batch through a port. `serveTranslations` receives it in the background script, and `AnswerBatchUseCase` asks `WorkerHost` for a worker, refused without consent.
6. **Model.** The `TranslateBatchUseCase` of `batches` reads the cache, writes the prompt, calls the provider, repairs what is lost and saves.
7. **Back.** Each outcome returns through the port as soon as it is ready, and `BatchWriter` paints it through the surface. When nothing is left, `SettlePageTranslationUseCase` completes the aggregate, and `PageTranslated` redraws the dot.

## One click in the YouTube player

1. **Presentation.** The player button calls `TogglePlayerCaptionsUseCase`, then `ToggleCaptionsUseCase` through the `PlayerCaptions` port.
2. **Track.** `TrackAcquisition` makes the player load its captions. `timedtext-hook.ts`, in the page's own world, sees the reply and relays it to the YouTube script with a DOM event.
3. **Module.** `ReceiveCaptionTrackUseCase` keeps the track, and `TrackTranslation` cuts it into sentences and starts a request pump, the sentences near the playhead first.
4. **Worker and model.** The same as steps 5 and 6 of a page.
5. **Back.** `TrackTranslation` settles the sentences, asks for shorter ones where needed, and `CaptionFeed` gives the lines to the overlay (`presentation/captions/overlay`).
