# Shared translation contracts

## Request pump: order that looks accidental

- It releases in-flight keys before it requeues: pages and captions refuse to enqueue a key still in flight, so the other order loses passages.
- It yields one microtask before the first request, so enqueues of the same tick share it. Claiming the lead must happen synchronously, inside `take`.
