<p align="center">
  <img src="assets/lambe-icon.svg" alt="Lambë: the tengwa lambe, a curved stroke in pale moonlight silver on a midnight blue rounded square" width="96">
</p>

<h1 align="center">Lambë</h1>

<p align="center">A free, open source Chrome extension that translates web pages and YouTube captions in place, for people who want a model on their own computer to do it.</p>

<p align="center"><a href="README.fr.md">Français</a></p>

<p align="center">
  <a href="https://github.com/axelhamil/lambe/actions/workflows/ci.yml"><img alt="ci" src="https://img.shields.io/github/actions/workflow/status/axelhamil/lambe/ci.yml?branch=develop&style=flat-square&label=ci"></a>
  <a href="https://github.com/axelhamil/lambe/releases"><img alt="latest release" src="https://img.shields.io/github/v/release/axelhamil/lambe?include_prereleases&sort=semver&style=flat-square&color=4A6FC4&label=release"></a>
  <img alt="Chrome 130 or newer" src="https://img.shields.io/badge/Chrome-130%2B-1D2740?style=flat-square">
  <a href="LICENSE"><img alt="license MIT" src="https://img.shields.io/badge/license-MIT-4A6FC4?style=flat-square"></a>
</p>

<p align="center">
  <img src="docs/store/assets/screenshot-1-1280x800.png" alt="A French video with its captions translated into English by Lambë, and its transcript in English beside the player; the Lambë button is lit in the player controls" width="100%">
</p>

<p align="center"><sub>Demonstration: the real extension on a local page that imitates the player, with prepared translations. The other screenshots are made the same way.</sub></p>

> [!NOTE]
> Lambë is in `0.x`: behavior may still change between releases. It is not on the Chrome Web Store: you [install it from a zip](#install).

## What it does

### YouTube captions

Lambë adds a button to the player, left of the subtitles button. Click it and the captions appear in your language; click again and the original ones are back.

- **Whole sentences.** Captions that share a sentence are translated together, then laid out on 2 lines at most.
- **Ahead of the video.** Only the next minute is translated. If a line is late, the original shows in its place.
- **Your style.** Right click the button for text size and background. Drag the captions where you want them.
- **Transcript.** Read the whole video beside the player, search it, click a sentence to go there, and save it as SRT or VTT.
- **Shorts and embedded players too.** Live videos are not supported.
- **By sentence.** `P` goes to the previous sentence, `R` replays, `N` goes to the next.
- **On their own.** Captions can start translated on every video, or on the channels you pick. Off by default.

### Web pages

Press `Alt+L`, or click the toolbar icon or the dot. The visible part is translated first, then what you scroll to. Do it again to get the original back at once.

To translate one paragraph alone, choose a key in the settings, then hold it over the text. Off by default.

To translate a selection, right click it or press `Alt+Shift+L`: a small card shows the translation, to copy or to put in place of the text in a field. With the cursor in a field and nothing selected, the same shortcut replaces all you typed with its translation, and `Ctrl+Z` brings it back.

<img src="docs/store/assets/screenshot-2-1280x800.png" alt="An article about tides translated from French into English, its code block unchanged, with the dot ringed on the right edge" width="100%">

What you came to read goes first. On GitHub, the README, the descriptions and the comments are translated and the repository navigation is left alone. On Wikipedia, the article comes before the menus. Stack Overflow, Reddit, Hacker News, MDN and npm have their own rules too, and any other site gets its main text first.

Code stays as it is, and the model is asked to keep terms such as `pull request` the way professionals write them.

### The dot

The dot is a small round control on the edge of the page. Its shape tells you where things stand:

| The dot shows | Meaning |
| --- | --- |
| A pale disc | Original page |
| An arc that grows | Translating |
| A full ring | Page translated |
| A dashed ring | Translated in part: the panel can try the missing passages again |
| An exclamation mark | Failed: click to see what to do |
| A crossed out glyph | Model unavailable: click to see what to do |

Drag it along the left or right edge, or move it with the arrow keys. Double click translates the page again. Right click opens its [panel](docs/usage.md#the-panel-of-the-dot): the languages, the translation or the original, the Fast or Quality mode, this site, and the last error with what to do.

<img src="docs/store/assets/screenshot-3-1280x800.png" alt="The panel of the dot on a French article: the page language, the language to translate to, the translation or the original, the Fast or Quality mode, always translate this site, hide the dot here, open the settings" width="100%">

### Settings

Pick the model, your language, a rule per site, the caption style, the shortcut and the guidelines the model follows. The interface is in English and French.

| | |
|---|---|
| <img src="docs/store/assets/screenshot-4-1280x800.png" alt="The Provider settings: Ollama on localhost, a successful connection test and the translategemma:12b model"> | <img src="docs/store/assets/screenshot-5-1280x800.png" alt="The Sites settings: the dot on every site, its 6 states, and the rules of 2 example sites"> |
| **Provider**: the server, a connection test, the model. | **Sites**: the dot, its states, and a rule per site. |

Every gesture, key and setting is described in the [usage guide](docs/usage.md).

## Install

You need Chrome 130 or newer, or a Chromium browser on the same base such as Brave.

1. Open the [latest release](https://github.com/axelhamil/lambe/releases/latest) and download the file that ends in `-chrome.zip`.
2. Unzip it in a folder you will keep: Chrome reads the extension from there.
3. Open `chrome://extensions` and turn on **Developer mode**.
4. Click **Load unpacked** and pick the unzipped folder.
5. The settings open. Click **Agree and turn on translation**, then let Chrome give access to the sites you visit, for the dot and YouTube. If you decline, the toolbar icon and `Alt+L` still work.

To update, replace the contents of the folder with the new zip, then click the reload icon of Lambë in `chrome://extensions`.

## Start with Ollama

[Ollama](https://ollama.com) runs the model on your computer. The [local AI guide](docs/local-ai.md) covers each system step by step, and the model that suits your hardware.

1. Install Ollama, then download the default model (8.1 GB):

   ```sh
   ollama pull translategemma:12b
   ```

   With 8 GB of memory, take `translategemma:4b` (3.3 GB) and choose the **Fast** mode in **Provider**: almost twice as fast, [less accurate](docs/usage.md#fast-or-quality).

2. Let Lambë talk to Ollama, which refuses extensions it does not know. On Linux, run `sudo systemctl edit ollama` and add:

   ```ini
   [Service]
   Environment="OLLAMA_ORIGINS=chrome-extension://dccgcoohbalgmgkflpndagoallbcgnch"
   ```

   Then run `sudo systemctl restart ollama`. For Windows and macOS, see [step 3 of the guide](docs/local-ai.md#3-let-lambë-talk-to-ollama).

3. In the **Provider** settings, click **Test connection**. If something is missing, the result says what to do.
4. Open a page and press `Alt+L`.

Lambë also works with any OpenAI-compatible server, such as LM Studio, llama.cpp, vLLM or a hosted API: see [providers](docs/usage.md#providers).

## Privacy

- Page text and captions go to the provider you configure, and nowhere else. With Ollama on your computer, they stay on it.
- Nothing is sent before you agree, and you can withdraw your consent at any time.
- No account, no analytics, no remote code. Nothing goes to the developer.

The [privacy policy](docs/privacy-policy.md) lists every piece of data. The [usage guide](docs/usage.md#permissions) explains the permissions.

## Limits

- **Automatic captions.** Those without punctuation give no clear sentence ends. A translation can then spill over the next line or sound off.
- **Reading speed.** Some translated captions stay too fast to read with ease: 28 to 32 % were over 17 characters per second on 4 test tracks, with `translategemma:12b`.
- **Memory.** The default model needs graphics memory: 10.3 GB measured with 4 parallel requests on an RTX 5070 Ti. When it does not fit, translation is slower.
- **Speed depends on your machine.** On that same card, 120 blocks took 10.4 s and the first one 0.52 s (median of 3 runs).
- **Mistakes.** The model can pick the wrong word or gender. In our test set of 72 segments, 62 of 66 technical terms came out as expected.
- **Out of reach.** Browser pages and the Chrome Web Store are closed to extensions. PDF files, text in images and videos without captions are not translated.

## Troubleshooting

| What you see | What to do |
| --- | --- |
| The model server is not answering | Start Ollama, then try again |
| Ollama refuses requests from Lambë | Set `OLLAMA_ORIGINS` as above, then restart Ollama |
| Translation is slow | Run `ollama ps`: if it does not say `100% GPU`, the model does not fit; try `translategemma:4b` |
| No dot on the page | Turn it on in **Sites**, and check the site is not set to hide it |
| No button in the YouTube player | Turn captions on in **YouTube**, grant access, then reload the video |

More cases are in the [local AI guide](docs/local-ai.md#troubleshooting). For anything else, [open an issue](https://github.com/axelhamil/lambe/issues).

## Development

You need Node 24.22.1 or newer, pnpm 12 and Bun 1.4.4.

```sh
pnpm install
pnpm --filter @lambe/extension build   # then load apps/extension/.output/chrome-mv3
pnpm verify                            # lint, types, tests, boundaries
```

Commands, architecture and store build are in the [development guide](docs/development.md), and [docs/README.md](docs/README.md) lists every page. Issues and pull requests are welcome in English or French: read [CONTRIBUTING.md](CONTRIBUTING.md) first, and report a vulnerability through [SECURITY.md](SECURITY.md).

## License

[MIT](LICENSE).

<sub>Lambë is Quenya for "tongue, language"; the glyph on the dot is the tengwa of the same name.</sub>
