# Docs

Every page of `docs/`, linked from here.

Lambë is a free, open source Chrome extension that translates web pages and YouTube captions in place, with the model you choose: Ollama on your computer by default, or any OpenAI-compatible server.

New here? Read [the README](../README.md) first ([en français](../README.fr.md)), then the [local AI guide](local-ai.md) to get a model running. Come back to the other pages when you want one thing.

## Guides

- [Run a local AI for Lambë](local-ai.md) ([Faire tourner une IA locale pour Lambë](local-ai.fr.md)): the hardware, Ollama, the model and the setup, for a newcomer, no coding needed.
- [Using Lambë](usage.md) ([Utiliser Lambë](usage.fr.md)): every gesture, key and setting, the providers, the memory of the model and the permissions.

## Reference

- [Privacy policy](privacy-policy.md), in English and French: every piece of data the extension handles, where it goes and how to delete it.
- [Verification](verification.md): what each shipped plan was measured to do in a real browser, with the numbers.

## Chrome Web Store

- [Listing (English)](store/listing.en.md) and [fiche (français)](store/listing.fr.md): the text, single purpose, permission justifications and data disclosures pasted in the developer dashboard.
- [Publishing](store/publishing.md) ([Publier](store/publishing.fr.md)): the one time store setup, the secrets, retrying a publish, and the store id for Ollama.
- `store/assets/`: the promo tile and the 1280x800 screenshots, also shown in the README and the usage guide.

## Development and maintenance

- [Development](development.md): commands, layout, fixtures, extension id and store build.
- [Releases](maintenance/releases.md): branches, the release flow from `develop` to the Chrome Web Store, what each commit releases, the workflows and the repository settings.
- [Features and their proof](maintenance/features.md): everything Lambë does, the test that covers each line, and the size of the code to compare with.

## Design and plans

- [Design spec](superpowers/specs/2026-10-18-lambe-design.md): what Lambë is meant to be, section by section.
- [Roadmap, version 2](superpowers/plans/2026-12-22-roadmap-v2.md): the next tickets, their order and what depends on what.
- [State of the art](research/2026-12-22-state-of-the-art.md): the other extensions, local translation speed, and the audit of the engine.
- [First roadmap](superpowers/plans/2026-10-18-roadmap.md): the plans in the order they ship, and their status.
- Plans: [1, page translation](superpowers/plans/2026-10-18-plan-1-page-translation.md), [2, settings and store](superpowers/plans/2026-10-23-plan-2-settings-and-store.md), [3, YouTube captions](superpowers/plans/2026-10-23-plan-3-youtube-captions.md).
- [Side control mockup](mockups/side-control.html): the candidates that led to the dot, open it in a browser.
- [Bubble mockup](mockups/bubble-lambe.fragment.html): the plan 1 bubble, since replaced by the dot.
