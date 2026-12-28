# Extension

## Actions

- A message, a shortcut, a click or a React component calls one use case. It lives in the module that owns it, or in `src/application/<domain>` when it joins several modules.
- A change of settings reaches a page or a player as facts (`modules/settings`, `settings-in-use`): one handler in `event-handlers/` per reaction, never a comparison of settings in the app.
- State that lasts (`PageVisit`, `ModeChoice`, `WorkerHost`) sits in `sessions/`; a use case holds none and never calls another one of the app.
- A panel adds its props to `PanelProps` next to its view, and its component to `composition/panels/create-panel-kit.tsx`.
- `presentation/shell/form` and `options-page` serve the options page only. A new folder with Tailwind classes needs its `@source` in `options.css` or `panels.css`: without it the styles vanish silently.

## Manifest and weight

- `content_scripts` stays empty (every script is registered at runtime, from the settings and the granted origins) and the 3 permission lists are exact: `check:manifest` fails otherwise.
- Page and YouTube scripts load on every page: their weight is a budget. React lives only in the panels bundle, injected on demand, and in the options page. Never import a `.tsx` value from a page or YouTube script; add a new folder of `src/composition` to the `page-scripts-without-react` rule, which skips it silently otherwise.
- Register worker listeners before any `await` in `startBackground`: Chrome drops the event that woke the worker otherwise.
- `zod/mini` only: full `zod` adds about 60 kB to every page script.
- Panels live in a shadow root, and their CSS `rem` is rewritten to px: the root font size of the page must not resize Lambë.

## Trust

- Requests to the model leave from the background worker or the options page, never from a content script.
- The worker refuses to translate before consent.
- An API key is stored apart from the settings and sent only to the origin it was saved for. Any new provider call gets the key through `keyFor`.
- A content script never writes settings itself: it asks the worker (why: `modules/settings/AGENTS.md`).

## UI

- Every visible string is in both `en.yml` and `fr.yml`; a test rejects catalog drift and dashes used as punctuation.
