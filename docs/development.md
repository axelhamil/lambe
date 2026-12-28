# Developing Lambë

Commands, layout and builds. [CONTRIBUTING.md](../CONTRIBUTING.md) has the setup and the rules of a pull request; the [design spec](superpowers/specs/2026-10-18-lambe-design.md) says why the pieces are cut this way.

You need Node 24.22.1 or newer (`.nvmrc`), pnpm 12 (`packageManager`) and Bun 1.4.4 for tests and scripts (`.bun-version`, also read by CI).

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
| `pnpm --filter @lambe/extension fixtures` | Serves the fixtures and the proof pages on `http://localhost:4173` |
| `bun apps/extension/scripts/render-icons.ts` | Renders `assets/lambe-icon.svg` and the extension icons from `apps/extension/src/brand/palette.css` and the glyph, with Brave headless |
| `bun apps/extension/scripts/render-promo.ts` | Renders the 440x280 store promo tile with Brave headless (`BRAVE_PATH` to use another Chromium) |

## Layout

```text
apps/extension/         the WXT extension: background worker, page and YouTube scripts,
                        options page (React), dot, locales (en, fr), proof pages
packages/translation/   the framework free engine: segmentation, prompts, batching, queue,
                        cache policy, providers, DOM and YouTube adapters, fixtures
packages/kernel/        Result, Option and value objects, shared by the other packages
tools/reports/          the quality and caption reports, run by hand against a real model
tooling/                Biome plugins and the CI scripts (tooling/ci/)
docs/                   guides, privacy policy, store listing, design and plans
```

The engine knows nothing of Chrome or React: `packages/translation` never imports the extension, and `pnpm verify` checks these boundaries with dependency-cruiser. Provider requests leave from the background worker or the settings page, never from a content script.

## Fixtures and proof pages

`packages/translation/fixtures` holds saved pages for the DOM tests and the browser proof. `github-fork-a-repo.html` is GitHub Docs content under CC BY 4.0; its source and the changes made are listed in `packages/translation/fixtures/README.md`. `apps/extension/proof` holds `proof.html` (the fixture in 390, 768 and 1440 px frames, for comparing layouts only: the extension runs in the top frame, so to see a translation open `/github-fork-a-repo.html` directly at each width) and `strict-csp.html`, served with a strict `Content-Security-Policy`. What each plan was measured to do in a real browser is in [verification.md](verification.md).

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

## Chrome Web Store

- Listing text, single purpose, permission justifications and data disclosures: [`listing.en.md`](store/listing.en.md) and [`listing.fr.md`](store/listing.fr.md). A test checks that the short descriptions fit 132 characters and that every manifest permission is justified, no more.
- Promo tile and screenshots: `docs/store/assets/`. The [listing](store/listing.en.md#assets) says what each one shows and how it was made.
- Privacy policy: [`privacy-policy.md`](privacy-policy.md). The listing and the settings link to it on GitHub.
- Store build: `pnpm zip`, then `LAMBE_STORE=1 pnpm --filter @lambe/extension check:manifest` to check it has no `key`, no static content script and exactly the narrow permissions.
- Automatic publishing and its one time setup: [`publishing.md`](store/publishing.md).

## Releases

Versions come from Conventional Commits through [release-please](https://github.com/googleapis/release-please). Work lands on `develop`; release-please keeps a release PR against it, and merging that PR tags the release, moves `main` to it, and attaches the zip to install to the GitHub Release. The Chrome Web Store step is skipped until its secrets exist. Lambë stays in `0.x`, and nobody sets a version or a tag by hand. The whole flow and the repository settings are in [maintenance/releases.md](maintenance/releases.md).
