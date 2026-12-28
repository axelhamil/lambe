# Chrome Web Store listing (English)

Text to paste in the developer dashboard. Each `##` section matches a dashboard field. The privacy policy URL points to `docs/privacy-policy.md` on GitHub; it resolves once the repository is public.

## Name

Lambë

## Short description

Translate web pages and YouTube captions in place with your own model: local Ollama or any OpenAI-compatible server.

## Detailed description

Lambë translates the page you are reading without leaving it. The text is replaced in place, code stays as it is apart from its highlighted comments, and technical terms stay the way professionals write them. One click brings the original back at once, from memory.

Lambë uses the model you choose. Out of the box it talks to Ollama on your own computer, so the text never leaves your machine. You can also point it to any OpenAI-compatible server with an API key.

What it does:

- Translates the visible part of the page first, then what you scroll to.
- Toggles between the translation and the original with a click on the dot, the toolbar icon or Alt+L, with no new request.
- Double click on the dot translates again and refreshes the cache.
- Right click on the dot opens a small panel: the language, the translation, both languages or the original, the Fast or Quality mode with Ollama, and this site.
- Shows the original above each translated paragraph, in the bilingual view.
- Keeps the terms of your glossary, or always translates them the way you chose, everywhere or on one site.
- Translates a selection in a small card, or one paragraph when you hold a key of your choice over it.
- Translates what you typed in a field when you press the shortcut, and undo brings your text back.
- Translates YouTube captions in the player, on videos, Shorts and players embedded in other sites, a few sentences ahead of the playhead, styled like the native captions.
- Shows the transcript of the video beside the player, to search and to save as SRT or VTT.
- Keeps translations on your device so pages you revisit open at once.

Settings:

- Provider: Ollama or an OpenAI-compatible server, Fast or Quality mode, model picker and a connection test.
- Translation: the language you read in, the bilingual view and the glossary.
- Sites: show the dot on every site, or translate some sites automatically and hide the dot on others.
- YouTube: turn translated captions on or off, start them on their own, set their size and background.
- Prompt: edit the guidelines the model follows.
- Cache: see its size and clear it.
- Shortcut: see and change the keys that translate the page and the selection, and pick the one for a paragraph.
- Privacy and about: read what leaves your browser and withdraw your consent.

Privacy first: Lambë asks for your consent before it sends any text. Page text and captions go only to the provider you configure. Nothing goes to the developer, there are no analytics and no remote code. Lambë asks for access to a site only when you turn on a feature that needs it.

The interface is available in English and French.

## Category

Tools

## Language

English

## Single purpose

Lambë translates the text of the web page or YouTube video the user is viewing, in place, with a language model the user configures, and restores the original on demand.

## Permission justifications

### `storage`

Stores the user's settings (provider, target language, site rules, glossary, prompt guidelines, consent date), the optional API key of the provider and, until the browser closes, which model Lambë asked the provider to load, on the device only.

### `unlimitedStorage`

Keeps the translation cache on the device so pages and captions the user revisits are shown at once without a new request. The cache can grow past the default quota on long pages; the user can see its size and clear it in the settings.

### `activeTab`

When the user clicks the toolbar icon, presses a shortcut of Lambë or chooses its line in the right click menu, gives temporary access to the current tab only, so Lambë can translate that page or the selected text without a permanent host permission.

### `scripting`

Injects the translation script into the current tab after that gesture, and registers it on the sites the user explicitly allowed (dot on every site, automatic translation of a site, YouTube captions).

### `contextMenus`

Adds one line to the right click menu when text is selected, to translate that selection in a small card.

### `http://localhost/*`

Reaches Ollama, the default provider, which runs on the user's own computer on any port of localhost.

### `http://127.0.0.1/*`

Same as localhost, for users whose Ollama address is written as 127.0.0.1.

### `https://*/*`

Optional, requested at click time only. Granted origins are the sites the user chooses in the settings (dot everywhere, a site translated automatically, www.youtube.com and www.youtube-nocookie.com for YouTube captions) and the address of a remote OpenAI-compatible provider the user enters. Nothing is requested at install.

### `http://*/*`

Optional, requested at click time only, for the same choices as above on sites or providers served over plain http, such as a model server on the local network.

## Remote code

No, I am not using remote code. Every script ships in the package.

## Data usage

Data types to check in the dashboard:

- Website content: the text of the pages the user asks to translate, the text they select or type in a field and ask to translate, and the captions of the YouTube videos the user translates, with context: the site name, title, description and headings of the page and, for a short text, the title of its section and the sentence just before it, or, for a video, names and words taken from its title, channel and description, and a few nearby or already translated captions. Page text includes the tab title, field hints, form button labels and highlighted code comments. The glossary terms found in the text and the user's prompt guidelines go with it. Sent only to the provider the user configured, to get the translation back.
- Authentication information: the optional API key of an OpenAI-compatible provider. Stored on the device and sent only to that provider in the `Authorization` header.

No other type is collected. Settings and the translation cache stay on the device. Nothing is sent to the developer, there are no analytics, no ads and no tracking. Before the first translation, an onboarding screen explains what is sent and where, and asks for consent; the user can withdraw it at any time in the settings.

Certifications to check:

- I do not sell or transfer user data to third parties, outside of the approved use cases.
- I do not use or transfer user data for purposes that are unrelated to my item's single purpose.
- I do not use or transfer user data to determine creditworthiness or for lending purposes.

The use of information received from Google APIs will adhere to the Chrome Web Store User Data Policy, including the Limited Use requirements.

## Privacy policy URL

https://github.com/axelhamil/lambe/blob/main/docs/privacy-policy.md

Manual step: make the repository public so this URL resolves, then paste it in the dashboard.

## Assets

- Store icon: `apps/extension/public/icon/128.png` (128x128).
- Small promo tile: `docs/store/assets/promo-440x280.png` (440x280), rendered by `bun apps/extension/scripts/render-promo.ts`.
- Screenshots, 1280x800, in `docs/store/assets/`:
  1. `screenshot-1-1280x800.png`: "Captions in your language, in the player." French captions shown in English, in the Large size, with the transcript beside the player.
  2. `screenshot-2-1280x800.png`: "The translation, with the original above it." A French article in the bilingual view, with the dot on the right.
  3. `screenshot-3-1280x800.png`: "Language, view and mode, without leaving the page." The panel of the dot with its 3 views, on the same article once translated.
  4. `screenshot-4-1280x800.png`: "Your model, on your computer." The Provider settings, connected.
  5. `screenshot-5-1280x800.png`: "Your terms, translated your way." The Translation settings, with the bilingual view and the glossary.

The screenshots are a demonstration: the built extension runs in a browser on a local article and a local page that imitates the player, both made for this, and a local stand-in for Ollama returns translations written in advance. They do not show the output of a real model or a page of youtube.com.
