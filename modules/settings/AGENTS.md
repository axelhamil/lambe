# Settings

- Stored settings must keep loading. A new field needs a schema default (or a version bump and a migration), else every saved setting is rejected as invalid and replaced by the defaults on screen.
- Settings from a newer version, or unreadable ones, are only overwritten by the user's explicit reset: `update` refuses to write over them, `save` does not.
- The write lock (Web Locks) is per origin: a write from a page would not queue behind the others, and 2 tabs would lose a change.
- `SettingsInUse` records `SettingsChangedEvent` last, so what follows it sees every other change applied. The first load records no `TranslationRecipeChangedEvent`: nothing is translated yet.
