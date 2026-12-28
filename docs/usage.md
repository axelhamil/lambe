# Using Lambë

[Français](usage.fr.md)

Every gesture, key and setting, and what happens behind them. To install Lambë, start with the [README](../README.md#install); for a first local model, read the [local AI guide](local-ai.md).

## YouTube captions

YouTube is on by default: Chrome asks for access to sites, `https://www.youtube.com/*` and `https://www.youtube-nocookie.com/*` included, when you agree on the welcome screen, or later from the YouTube setting. On a watch page, Lambë then adds a button to the player controls, left of the subtitles button. Click it to show the captions translated into the target language, in an overlay styled like YouTube's own captions; the native captions are hidden and turned on if they were off. Click again for the native captions as you found them, from memory and with no request; once more and the translation is back, also with no request. Turning the subtitles off in the player turns Lambë off too. Lambë reads the track the player itself loads and asks the model only a few sentences ahead of the playhead, so seeking and in app navigation work without a reload. A track already in the target language is shown as is, with no request.

Shorts and the YouTube players embedded in other sites work the same way, with the button at the top right of the player. The player needs to start once before the button shows. On Shorts, the next one follows on its own, and nothing of the previous one stays. A site may embed its videos from `www.youtube-nocookie.com`: if you turned YouTube on before Lambë asked for that address, the YouTube settings offer to **Allow** it, and everything else keeps working without it.

Live videos are not translated: the button says so and asks the model nothing. Once the live has ended and its captions are published, it works like any other video.

While a line waits for its translation, the original line shows in its place. When something stops the translation, a message at the top of the player says what to do, with a button to try again or open the settings.

Right click the button, or use the arrow beside it, to set the text size and the background of the captions. The choice shows at once, is remembered and applies to every open tab.

The same panel can start the translated captions on their own, off by default: **Always**, or only for **This channel**. They start once the video plays and any ad is over, and only when its original captions are in another language than yours. Turn them off on a video and they stay off for that video; the next one follows your choice. The YouTube settings list the channels, where you can remove them.

Drag the captions anywhere in the player: the place is remembered as a share of the player, so it holds in the default view, theater mode and fullscreen, and they still move out of the way of the controls. Double click them to put them back. The same panel moves them with the arrow keys and has a **Reset** button once they have moved.

While the translated captions are on, three keys move by whole sentence, on a watch page or in fullscreen: `P` for the previous one, `R` to replay the last one spoken, `N` for the next. The video keeps playing, or stays paused. YouTube's own `Shift+P` and `Shift+N` still change the video.

The same panel opens the **Transcript** of the video: every sentence with its minute, beside the video, inside the player in theater mode and fullscreen, or below it in a narrow window. Shorts and small embedded players have no room for it, so the panel leaves it out there; an embedded player offers it from 1000 pixels wide and in fullscreen. The spoken sentence is lit and followed; scroll to read elsewhere and the list stays put until you press **Back to the current sentence**. Click a sentence to go to it. The search ignores accents and case. From the search field, `↓` enters the list, the arrows, `Page Up`, `Page Down`, `Home` and `End` move in it, `Enter` goes to the sentence and `Esc` closes.

Sentences not translated yet show in their own language, dimmed, with a dotted line. Opening the transcript asks the model nothing more: **Translate the whole video** does, with its progress and a way to stop that keeps what is done. The sentences near the playhead always go first.

**SRT** and **VTT**, at the foot of the transcript, download the translated captions as a file that VLC opens, with the times and line breaks seen on screen. The file is named after the video. If sentences are still in their original language, Lambë says how many and offers to translate them first; once they are done, press the button again.

## Pages

- Toolbar icon or `Alt+L`: translate the current page, then switch between the translation and the original.
- Click the dot: translate the visible part of the page, then what you scroll to. Text that the page changes later is translated again once it has settled; text that never stops changing, such as a clock, stays in the original.
- Click again: back to the original, from memory, no request. Once more: translated again, no request.
- Double click: translate again, bypassing the cache and overwriting it.
- One paragraph alone: choose a key in **Shortcut** (`Ctrl`, `Shift` or `Alt`; off by default), point at a paragraph and hold the key for half a second. Hold it again to get the original back, or, on a translated page, to see one original. A short press, a shortcut that uses the key and typing do nothing. It works where the dot shows, and in a tab where you have already used Lambë.

Each passage shows as soon as the model has finished its line, without waiting for the others. A long paragraph with no link or formatting fills in while the model writes it: the translation replaces the original from the start, word by word. If the request stops half way, the original comes back. With reduced motion set in your system, and in the parts of a page that a screen reader announces on its own, passages only show whole.

The title of the tab, the hints inside empty fields and the labels of old style form buttons (`<input>`) are translated too, after the text of the page, and come back exactly with the original. What you type is never read for this, nor changed; only [the shortcut](#what-you-type) does that. Code is left as it is, but the comments of a highlighted code block are translated. A button whose label the form sends to the site stays in the original, so the site receives what it expects. On GitHub, the tab title and the search fields stay in the original, like the rest of its navigation. When the site changes its title or a hint, its new text wins and is translated in turn; if it keeps writing its own text back, Lambë leaves it alone.

### The bilingual view

<img src="store/assets/screenshot-2-1280x800.png" alt="A French article in the bilingual view: each title and paragraph stands, dimmed, above its English translation" width="100%">

Off by default. Choose **Bilingual** in the [panel of the dot](#the-panel-of-the-dot), or turn it on in the **Translation** settings: the original then stands above its translation, slightly dimmed, for each paragraph, title, list item and quote of the main text. Links work in both. Menus, buttons, labels, table cells and narrow columns show the translation alone, so the layout holds.

The choice is kept for every page. The dot, the toolbar icon and `Alt+L` then switch between this view and the original, which comes back exactly. Going from one view to another asks the model nothing. YouTube does not offer it, neither for its pages nor for its captions.

Large images, videos and embedded content are not repeated in the copy of the original, and a button inside a paragraph is only text there.

### The glossary

<img src="store/assets/screenshot-5-1280x800.png" alt="The Translation settings: the bilingual view turned on, and a glossary of 4 terms, 3 for one site and 1 kept as is on every site" width="100%">

Empty by default. In the **Translation** settings, add a term and the translation you want, or leave it empty to keep the term as it is. A translation holds for the target language you have when you add it, shown in the list, so a term can have one per language; a term kept as it is holds for all of them. It applies to every site, or to one site and its subdomains; a term set for one site wins over the same term for every site. To change a translation, add the term again.

Lambë finds a term whatever its capitals, in the singular or in a plural in "s", and sends the model only the terms that the text to translate holds. When you change the glossary, a page already translated updates: only the passages that hold the term are asked again, the rest comes from the cache. YouTube captions follow it too, but for a video already open, reload the page. The model applies it, so it can still miss a term now and then.

### A selection

Select words, a sentence or several paragraphs, then right click and choose **Translate the selection with Lambë**, or press `Alt+Shift+L`. A small card opens beside the text with the translation and a button to copy it. In a text field that can be edited, **Replace** writes the translation over the selection, and `Ctrl+Z` undoes it. `Esc` or a click elsewhere closes the card. No button ever pops up on its own when you select text, and password and payment fields are never read.

### What you type

With the cursor in a text field and nothing selected, `Alt+Shift+L` translates the whole field and puts the translation in place of your text. `Ctrl+Z` brings your text back. A small card shows that it is working; `Esc` cancels. Nothing you type is read or sent before you press the shortcut.

- **Language**: the one of the page. If your text is already in it, or if the site is only shown in your language around foreign text, Lambë goes by the text of the page, then by your target language. A text too short to recognize is taken as written in your target language. The same rule applies to a selection inside a field, and a word too short to recognize there takes the language of the text around it.
- **Kept as they are**: line breaks, list and quote marks, code between backticks, links, addresses, `@mentions` and `:emoji:` codes.
- **Never written over**: if you go on typing, or if the translation is longer than the field allows, your text stays and the card offers the translation to copy. If you move to another field, the card waits for you to press **Replace**.
- **Editors with formatting**: when the text holds links, mentions, lists, bold or other formatting that a replacement would lose, the card only offers to copy.
- **Left out**: password, one time code and payment fields, fields for an email, a phone number or a web address, code editors such as Monaco, and fields inside a frame.

### What goes first

The main text on the screen is translated first and alone, then the main text of the next screen, then the other passages, and the menus last. Lambë finds the main text by itself on any page, and knows a few sites better:

- **GitHub**: the README, descriptions, comments, releases, wiki pages and titles first. The navigation, file list, diffs, labels, branches and user names stay in the original.
- **Wikipedia** and other MediaWiki sites: the body first; menus, info boxes, references and categories last.
- **Stack Overflow** and Stack Exchange, **Reddit**, **Hacker News**, **MDN** and **npm**: the question, post, comments or reference first.

A short text goes with the title of its section and the sentence before it, so that an ambiguous word gets the right meaning: "bow" is not the same under "Archery" and under "Parts of a ship". A passage of at least 40 characters in another language than the page, or a shorter one that the page marks as such, is sent with its own language.

Text left in the original on purpose does not count as missing. **Translate the menus too**, in the [panel of the dot](#the-panel-of-the-dot), translates it for the current page.

A request that fails for a passing reason is tried again, and the page goes on. When some passages still have no translation, the dot shows a dashed ring and its panel can try them again.

## The dot

Its shape tells where the page stands:

| The dot shows | Meaning |
| --- | --- |
| A pale disc | Original page |
| An arc that grows | Translating |
| A full ring | Page translated |
| A dashed ring | Translated in part: the panel can try the missing passages again |
| An exclamation mark | Failed: click to see what to do |
| A crossed out glyph | Model unavailable: click to see what to do |

- Drag it to any height on the left or right edge. The place is remembered and shared by every page.
- With the keyboard: `Tab` to it, `Enter` to translate, the up and down arrows to move it, the left and right arrows to change edge.
- Right click it, or press the context menu key on it, to open [its panel](#the-panel-of-the-dot).
- When it shows an exclamation mark or a crossed out glyph, a click opens a note with the cause and what to do. A second click closes it.
- It hides while a video is in fullscreen.
- Once hidden on a site, the toolbar icon and the shortcut still translate there. Bring it back in **Sites**.

### The panel of the dot

<img src="store/assets/screenshot-3-1280x800.png" alt="The panel of the dot, open beside a translated article, with its 3 views: Translation, Bilingual and Original" width="100%">

What you change most often, without leaving the page. Translating never needs it: a click on the dot, the toolbar icon and `Alt+L` still translate at once.

- **Page language**: the one the page declares, or else the one the browser recognizes in its titles. The model is not asked.
- **Translate to**: your target language, English, French and the ones you use most. A choice applies to this page at once and leaves your default alone; **More languages…** opens the settings.
- **View**: the translation, [both languages](#the-bilingual-view) or the original. The choice between the first 2 is kept for all your pages.
- **Translate the menus too**, when the page has text left in the original on purpose.
- **Mode**, with Ollama: [Fast or Quality](#fast-or-quality), saved at once for all your pages. If this page is translated, the new model translates it again, and going back to the previous mode uses the cache; pages open in other tabs keep their text. If the model is not installed, nothing changes and the panel gives the `ollama pull` command to copy. Another Ollama model is named and kept until you choose a mode; with another kind of server, the panel only names the model.
- **Always translate this site**: on at once if Chrome already lets Lambë read the site, otherwise the settings open to ask for it.
- **Hide the dot here**, and **Settings**.

When a translation failed, the panel opens on the cause with what to do; when passages are missing, it can try them again. `Tab` and the arrows move in the panel, `Esc` or a click elsewhere closes it.

## Settings

| Section | What you set |
| --- | --- |
| Provider | Ollama or OpenAI-compatible, base URL, mode ([Fast or Quality](#fast-or-quality)) or any other model (picked from the server's list), API key for OpenAI-compatible, and a connection test that explains each failure |
| Translation | The target language, by default the browser language, and the [bilingual view](#the-bilingual-view), off by default, and the [glossary](#the-glossary) |
| Sites | Show the dot on every site, and per site rules: translate automatically, hide the dot |
| YouTube | Translated captions in the player, whether they start on their own, their text size and their background; their place is set in the player |
| Prompt | The guidelines the model follows; editing them starts a fresh cache for that text, reset restores the default |
| Cache | Size of the translations kept on the device, and a clear button |
| Shortcut | The keys that translate the page (default `Alt+L`) and the selection or the field you type in (default `Alt+Shift+L`), a link to change them, and the key to hold over one paragraph |
| Privacy and about | What is sent and where, consent, version, the privacy policy |

Settings live in `chrome.storage.local` under `lambe:settings`; the API key is kept apart under `lambe:secrets` and never logged. If stored settings are invalid or come from a newer version, Lambë runs on defaults, leaves them untouched and shows an alert to reset or fix them.

## Providers

<img src="store/assets/screenshot-4-1280x800.png" alt="The Provider settings: Ollama on localhost and a successful connection test" width="100%">

- **Ollama** (default): `http://localhost:11434`, models listed from `/api/tags`. See [step 3 of the local AI guide](local-ai.md#3-let-lambë-talk-to-ollama).
- **OpenAI-compatible**: any server that speaks `POST /v1/chat/completions` with streaming and `GET /v1/models` (LM Studio, vLLM, llama.cpp server, hosted APIs). Enter the base URL with or without `/v1` and the API key if the server needs one. Saving a base URL that is not on `localhost` asks Chrome for access to that origin only.

Provider requests leave from the background worker or the settings page, never from a content script.

### Fast or Quality

With Ollama, the **Provider** settings offer 2 modes. Quality is the default. Choose one, then **Save provider**; if its model is not installed, the screen gives the `ollama pull` command to copy. The [panel of the dot](#the-panel-of-the-dot) changes the mode from any page.

| Measured on an RTX 5070 Ti, 4 slots, English to French | Fast, `translategemma:4b` | Quality, `translategemma:12b` |
| --- | --- | --- |
| Last main text on the screen, mean of 7 pages | 1.1 s (1.1 to 1.2) | 2.0 s (1.8 to 2.2) |
| Full screen, mean of 7 pages | 3.4 s (3.4 to 3.4) | 6.2 s (5.9 to 6.7) |
| Technical terms as expected | 55 of 66 | 62 of 66 |
| Numbers kept | 48 of 49 | 49 of 49 |
| Links, bold text and code lost | 4 of 108 | 0 of 108 |
| Memory, as `ollama ps` reports it | 4.8 GB | 11 GB |
| Download | 3.3 GB | 8.1 GB |

The speed lines are the mean of 3 runs, with the lowest and highest between brackets, measured before Lambë repaired lost links; pages full of links now send a few more requests in Quality mode. The quality lines come from 1 run on a fixed set of 72 passages. When the model loses a link, Lambë shows the text first, then asks again only for the words of that link or for its sentence.

The modes are only a shortcut to these 2 models. Any other model or server you choose stays in use: neither mode is then selected. Each model has its own translations in the cache, so changing mode never shows you the text of the other one, and changing back finds the first ones again.

### Optional: parallel requests

Nothing beyond `OLLAMA_ORIGINS` is required. Lambë keeps one request queued ahead of the one streaming, so the GPU never waits between requests. If you also [set `OLLAMA_NUM_PARALLEL` to 4](local-ai.md#ollama-answers-one-request-at-a-time), Lambë sees the replies stream side by side, raises its concurrency up to 8 and splits the visible screen across the slots. Without it, Lambë stays at 1 request at a time. The learned concurrency is shared by every tab and kept for 5 minutes after the last reply, then Lambë starts again from 1.

On an RTX 5070 Ti with `translategemma:12b` and 4 slots, 120 blocks took 10.4 s and the first one 0.52 s (median of 3 runs), for 10.3 GB of graphics memory.

More slots did not help on that card. On 7 pages, 3 runs each, the last main text on the screen came after 2.0 s on average with 4 slots (1.8 to 2.2 s from one run to the next), 2.0 s with 6 (1.9 to 2.2 s) and 2.2 s with 8 (2.0 to 2.4 s), while the model grew from 11 to 12 and 13 GB. Keep 4.

### Model memory

Each request asks Ollama to keep the model loaded for 5 minutes (`keep_alive`), so it stays ready while you read or watch. When the last translated page or video is turned off, closed or left, Lambë shortens that to about 1 minute, then Ollama frees the memory. Turn a translation back on within that minute and the model stays, with no reload. If the browser closes all at once, the 5 minutes apply.

Hovering the dot or focusing it from the keyboard loads the model early, for about 1 minute, so the first translation does not wait for it. Scrolling or clicking again does not stop a load that has begun. Nothing is loaded before you agree to the data disclosure, on a page already translated, for an Ollama cloud model or for another kind of server.

Changing the mode or the model unloads the old one at once, or as soon as its last request ends, so that 2 models never stay in memory. A model that the connection test had to load is unloaded when the test ends. Lambë reads `/api/ps` first and leaves the model alone if it is no longer loaded, if its context size changed or if another program pushed its deadline further. Ollama does not say who is using a model: a program in the middle of a reply can see its model unloaded about 1 minute after that reply, or right after it if you change the model, instead of after the time it asked for.

Since Lambë sends its own `keep_alive`, `OLLAMA_KEEP_ALIVE` has no effect on its requests. Other providers manage their memory themselves.

## Limits

- **Automatic captions.** Those without punctuation give no clear sentence ends. A translation can then spill over the next line or sound off.
- **Reading speed.** Some translated captions stay too fast to read with ease: 28 to 32 % were over 17 characters per second on 4 test tracks, with `translategemma:12b`.
- **Mistakes.** The model can pick the wrong word or gender. The [figures of both modes](#fast-or-quality) come from a fixed test set.
- **Memory.** When the model does not fit in the graphics memory, translation is slower: `ollama ps` then shows something else than `100% GPU`.
- **Out of reach.** Browser pages and the Chrome Web Store are closed to extensions. PDF files, text in images and videos without captions are not translated.

## Something is missing

| What you see | What to do |
| --- | --- |
| No dot on the page | Turn it on in **Sites**, and check the site is not set to hide it |
| No button in the YouTube player | Turn captions on in **YouTube**, grant access, then reload the video |

For a message about the model or the server, see the [local AI guide](local-ai.md#troubleshooting).

## Permissions

Lambë asks for the least it needs and requests the rest when you turn on a feature. What it stores, where data goes and how to delete it are in the [privacy policy](privacy-policy.md).

| Permission | Why |
| --- | --- |
| `storage`, `unlimitedStorage` | Settings, the optional API key and the translation cache, on the device only |
| `activeTab`, `scripting` | Inject the page script into the current tab when you click the toolbar icon, press a shortcut of Lambë or choose its line in the right click menu |
| `contextMenus` | Add that line to the right click menu when text is selected |
| `http://localhost/*`, `http://127.0.0.1/*` | Reach Ollama on your computer, on any port |
| `https://*/*`, `http://*/*` (optional) | Requested at click time for what you choose: the dot on every site, a site translated automatically, YouTube captions, a remote provider |

The manifest declares no content script. The dot on every site, automatic translation of a site and YouTube captions register their scripts at runtime once you grant the origin. Revoking an origin in `chrome://extensions` removes its scripts and turns the setting off.
