# Captions

## In the page's own world

`timedtext-hook.ts` runs inside YouTube: it never builds code from strings, swallows its own errors and returns what the page's `fetch` or XHR would have. Captions are read from the player's own requests, never fetched by us.

## Order that looks accidental

- The settled sentences of an open track are the same `Map` as the memory of that track (`TranslatedTracks`). Copying it forgets the track.
- On a reply: settle, resume the shortener, then drop previews. Dropping first flashes the original.
