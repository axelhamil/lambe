# Pages

## Never broken

- Showing the original restores the DOM exactly, with no request. Protected nodes stay byte identical.
- Page translation never reads what was typed in a field nor what a form sends.

## Order that looks accidental

- Language detections start at once, but batches leave in arrival order (`LanguageTriage`).
- A block is marked settled before its translation is written: a failed write forgets the block and must be able to reopen it.
- `surface.show` runs before the page changes state: painting can run other use cases, which would publish the new state too early.
