# AGENTS.md

Lambë translates web pages and YouTube captions in place, with a model the user chooses (Ollama by default). [CONTRIBUTING.md](CONTRIBUTING.md) has setup, rules and pull requests; [docs/architecture.md](docs/architecture.md) has the words, the layers and the path of a click; [docs/development.md](docs/development.md) has the commands.

## Contracts

- [docs/maintenance/features.md](docs/maintenance/features.md) lists what Lambë does with the test that proves each line. A line may change its proof, never lose it. Renaming or moving a proof test updates it in the same commit; nothing checks this.
- The extension and the store dashboard link to `docs/privacy-policy.md` and `docs/local-ai(.fr).md` on `main`: do not move or rename them.
- Never set a version or a tag, never edit `CHANGELOG.md`.

## Checks

- `pnpm verify` does not build. Also run `pnpm --filter @lambe/extension build`, then `check:manifest` with the same filter: CI runs both.
- Run `bun test` from inside a workspace: the DOM and Chrome preloads come from its `bunfig.toml`.
- Several checks are scoped by path and pass silently on a new or moved source root: dependency-cruiser regexes, Biome plugin `includes` and `globals` overrides, knip and jscpd roots. Update them with the move.
- `exports` in each `package.json` is explicit. knip treats each entry as used, so a line nobody imports goes unnoticed: remove it by hand.
- Never open `packages/translation/fixtures/quality/held-out-en-fr.json` or its reports while changing the engine; only its figures count.

## Words that mislead

- "draft" is either the word by word preview of a passage, or the too long caption line sent back to be shortened.
- A "sound" caption piece is a non speech cue such as `[Music]`; it is never sent to the model.
