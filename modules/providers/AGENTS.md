# Providers

- A model the user loaded outside Lambë is never touched: `isOurs` compares its context size and its expiry with our lease before any change.
- `LeaseReview` waits between its steps, and a tab can open or a request start meanwhile: ask `stillWanted` again after each wait.
- The worker can stop at any time, so leases live in session storage. Go through `LeaseWork.enqueue`, which restores them first and runs one step at a time.
