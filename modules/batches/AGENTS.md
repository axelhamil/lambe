# Batches

## Cache

- The key holds source text, languages, host (plus video id for captions), provider, model, prompt version, shortening and glossary terms. Surroundings and page context are left out on purpose.
- Change page prompt wording: bump `PROMPT_VERSION`. Captions: `CAPTION_PROMPT_VERSION`.
- Custom guidelines reach page prompts only, so only page keys hash them.

## One at a time

Model batches, retries and repairs never run in `Promise.all`: reading order and the cut streak (one per built worker, shared by its concurrent calls) depend on it.
