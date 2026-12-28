# Developing Lambë

Commands, layout and builds. [CONTRIBUTING.md](../CONTRIBUTING.md) has the setup and the rules of a pull request.

## Commands

| Command | What it does |
| --- | --- |
| `pnpm verify` | Biome, type check, tests, knip, jscpd, dependency-cruiser |
| `pnpm test` | Bun tests in every workspace |
| `pnpm fix` | Biome with fixes |
| `pnpm bench` | Builds, then measures 6 local pages, served at the address of their site, in a throwaway headless Brave or Chromium against a fake Ollama (the real model is not measured; `--ollama http://localhost:11434` targets it). `mainTextMs` is the last main text on screen; `mainRequests`, `sideRequests` and `menuRequests` split the requests of the first screen. `--first-screen` does not scroll, `--extension <dir>` measures another build, `--saved <file.json>` measures a page of yours (`name`, `url`, `mainText` selector, `html`). Offline, not in CI |
| `pnpm quality:report` | Translates fixed segments with a real model (`--set en-fr`, 72 short ones, by default; `glossary-en-fr`, 18 with a glossary; `context-en-fr`, 24 ambiguous ones with what surrounds them; `tagged-en-fr` and `held-out-en-fr`, long ones full of links; do not read the held out one or its reports, only its figures; `--model`, `--base-url`, an address ending in `/v1` is read as OpenAI compatible, key in `LAMBE_API_KEY`), and writes a side by side report in `tools/reports/.output/quality/`; `--compare a.json b.json` compares 2 reports. Not in CI |
| `pnpm captions:report` | Measures the saved caption tracks: cut sentences, reading speed, lines. `--model <name>` also translates them with a real model on Ollama. Not in CI |
| `pnpm zip` | Store zip in `apps/extension/.output/*-chrome-store.zip`, built with `LAMBE_STORE=1` (no `key`) |
| `pnpm --filter @lambe/extension build` | Production build in `apps/extension/.output/chrome-mv3` |
| `pnpm --filter @lambe/extension dev` | WXT dev mode |
| `pnpm --filter @lambe/extension fixtures` | Serves the fixtures, the proof pages and the bench pages on `http://localhost:4173` |
| `bun apps/extension/scripts/render-icons.ts` | Renders `assets/lambe-icon.svg` and the extension icons from `apps/extension/src/presentation/shell/brand/palette.css` and the glyph, with Brave headless |
| `bun apps/extension/scripts/render-promo.ts` | Renders the 440x280 store promo tile with Brave headless (`BRAVE_PATH` to use another Chromium) |

## Layout

```text
apps/extension/         the WXT extension: background worker, page and YouTube scripts,
                        options page (React), locales (en, fr), proof pages
  src/composition/      builds the use cases and plugs the adapters, one file per script,
                        its parts in page/ and worker/
  src/application/      actions that join several modules, by domain
  src/presentation/     what is drawn, one folder per feature; shell/ is what they share
  src/infrastructure/   messages, logs and browser APIs that belong to no module
modules/                one folder per domain (pages, captions, selection, batches, providers,
                        settings, access), each with domain, application and infrastructure
packages/translation/   the language, text and request contracts the modules share, fixtures
packages/kernel/        Result, Option and value objects, shared by the other packages
tools/reports/          the quality and caption reports, run by hand against a real model
tooling/                Biome plugins and the CI scripts (tooling/ci/)
docs/                   guides, privacy policy, store listing, roadmap
```

A module never imports another module nor the extension, the shell never imports a feature, and page scripts never load React: `pnpm verify` checks these boundaries with dependency-cruiser. Provider requests leave from the background worker or the settings page, never from a content script.

## Fixtures and proof pages

The saved pages and caption tracks used by the tests, with their sources and licences, are described in [`packages/translation/fixtures/README.md`](../packages/translation/fixtures/README.md). `apps/extension/proof` holds `proof.html` (a fixture in 390, 768 and 1440 px frames, for comparing layouts only: the extension runs in the top frame, so to see a translation open `/github-fork-a-repo.html` directly at each width) and `strict-csp.html`, served with a strict `Content-Security-Policy`.

## Adding a site rule

The main text of a page is found from its tags and roles, or else from where most of its text is (`packages/translation/src/infrastructure/dom/page-text/general-roles.ts`). A site that needs better gets an entry in `site-text-rules.ts`, in the same folder:

- `hosts` (`*.` in front for the subdomains), `path` or `marker`, a selector that recognises the software behind the site, say where the rule applies.
- `first` is the main text, `last` waits with the menus, `never` stays in the original. The closest match around a text wins, so a comment inside a diff is still read. Anything the rule does not name comes after `first`.
- Prefer roles, `data-testid`, `itemprop` and lasting class names to generated ones. When `first` finds nothing, the page is read as if it had no `first`.

Add a reduced page to `packages/translation/fixtures/sites`, with made up text and a `data-expect` attribute (`first`, `side`, `last` or `never`) on each part, and list it in `site-text-rules.test.ts`: the test fails on every text that lands elsewhere.

## Languages

The interface follows the browser language, English or French (`apps/extension/locales`). Missing French strings fall back to English, and a test fails when the two catalogs drift.

## Extension id

The manifest carries a fixed public `key` (in `apps/extension/wxt.config.ts`), so the unpacked id is the same on every machine: `dccgcoohbalgmgkflpndagoallbcgnch`. To derive it from a build:

```sh
jq -r .key apps/extension/.output/chrome-mv3/manifest.json | base64 -d | sha256sum | head -c32 | tr 0-9a-f a-p
```

The private key is never committed. The store build has no `key`: the Chrome Web Store assigns its own id.

## Releases and the store

- Releases: [maintenance/releases.md](maintenance/releases.md). Nobody sets a version or a tag by hand.
- Chrome Web Store: the [listing](store/listing.en.md) (a test checks its short description and permissions) and [publishing](store/publishing.md).
