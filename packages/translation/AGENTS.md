# Translation engine

## What the user must never see broken

- Showing the original restores the DOM exactly, with no request. Protected nodes stay byte identical.
- Page translation never reads what was typed in a field nor what a form sends.
- YouTube main world code never builds code from strings, swallows its own errors and returns what the page's `fetch` or XHR would have. Captions are read from the player's own requests, never fetched by us.

## Cache

- The key holds source text, languages, host (plus video id for captions), provider, model, prompt version, shortening and glossary terms. Surroundings and page context are left out on purpose.
- Change page prompt wording: bump `PROMPT_VERSION`. Captions: `CAPTION_PROMPT_VERSION`.
- Custom guidelines reach page prompts only, so only page keys hash them.

## Ordering that looks accidental

- The request pump releases in-flight keys before it requeues: the sessions refuse to enqueue a key still in flight, so the other order loses passages.
- It yields one microtask before the first request, so enqueues of the same tick share it. Claiming the lead must happen synchronously while the batch is taken.
- Page language detections start at once but batches leave in arrival order.
- A page block is marked settled before its translation is written: a failed write forgets the block and must be able to reopen it.
- A caption session's settled map is the same object as the memory of its track. Copying it forgets the track.
- On a caption reply: settle, resume the shortener, then drop previews. Dropping first flashes the original.
- Model batches, retries and repairs run one at a time, never `Promise.all`: reading order and the cut streak (one per built worker, shared by its concurrent calls) depend on it.

## Pitfalls

- `exports` in `package.json` is explicit. knip treats each entry as used, so a line nobody imports goes unnoticed: remove it by hand.
- Never open `fixtures/quality/held-out-en-fr.json` or its reports while changing the engine; only its figures count.
