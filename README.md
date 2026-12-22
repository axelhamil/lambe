<p align="center">
  <img src="assets/lambe-icon.svg" alt="Lambë: the tengwa lambe, a curved stroke in pale moonlight silver on a midnight blue rounded square" width="96">
</p>

<h1 align="center">Lambë</h1>

<p align="center">A free, open source Chrome extension that translates web pages and YouTube captions in place, with a model that runs on your own computer.</p>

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

<p align="center"><sub>Demonstration: the real extension on local pages made for this, with prepared translations. The other screenshots are made the same way.</sub></p>

## What it does

- **Web pages.** Press `Alt+L`, or click the dot on the edge of the page. The text is translated in place, what you see first, and code stays as it is. Press again to get the original back.
- **Bilingual view.** Keep the original above each translated paragraph.
- **YouTube captions.** One button in the player, on videos, Shorts and embedded players, with a transcript to search and to save as SRT or VTT.
- **A selection.** Right click it, or press `Alt+Shift+L`, to read its translation in a small card.
- **What you type.** With the cursor in a text field, `Alt+Shift+L` replaces your text with its translation. `Ctrl+Z` brings it back.
- **Glossary.** Choose the terms to keep, or to always translate the same way, everywhere or on one site.

| | |
|---|---|
| <img src="docs/store/assets/screenshot-2-1280x800.png" alt="An article about tides in the bilingual view: each French title and paragraph stands, dimmed, above its English translation; the code is unchanged"> | <img src="docs/store/assets/screenshot-3-1280x800.png" alt="The panel of the dot on the translated article: page language, language to translate to, 3 views (Translation, Bilingual, Original), Fast or Quality mode, always translate this site, hide the dot, settings"> |
| **Bilingual view**: the original above its translation. | **Panel**: right click the dot for the language, the view and the mode. |

The [usage guide](docs/usage.md) describes every gesture, key and setting. The interface is in English and French.

## Install

You need Chrome 130 or newer, or a browser on the same base such as Brave, and [Ollama](https://ollama.com) to run the model.

### 1. The extension

1. Open the [latest release](https://github.com/axelhamil/lambe/releases/latest) and download the file that ends in `-chrome.zip`.
2. Unzip it in a folder you will keep: Chrome reads the extension from there.
3. Open `chrome://extensions`, turn on **Developer mode**, click **Load unpacked** and pick that folder.
4. The settings open. Click **Agree and turn on translation**, then let Chrome give access to the sites you visit, for the dot and YouTube. If you decline, the toolbar icon and `Alt+L` still work.

To update, replace the contents of the folder with the new zip, then click the reload icon of Lambë in `chrome://extensions`.

### 2. The model

Install Ollama, then download the model that fits your computer:

| Your computer | Model | Download |
| --- | --- | --- |
| Graphics card with 12 GB of memory, or a Mac with Apple Silicon and 16 GB | `ollama pull translategemma:12b` (default) | 8.1 GB |
| Anything smaller, from 8 GB of RAM | `ollama pull translategemma:4b`, then the **Fast** mode in **Provider** | 3.3 GB |

The small model is faster and [less accurate](docs/usage.md#fast-or-quality). Without a graphics card, expect to wait on long pages.

### 3. Connect them

Ollama refuses extensions it does not know. On Linux, run `sudo systemctl edit ollama`, add these 2 lines, then run `sudo systemctl restart ollama`:

```ini
[Service]
Environment="OLLAMA_ORIGINS=chrome-extension://dccgcoohbalgmgkflpndagoallbcgnch"
```

On Windows and macOS, it takes one command: see [step 3 of the local AI guide](docs/local-ai.md#3-let-lambë-talk-to-ollama).

In the **Provider** settings, click **Test connection**: if something is missing, it says what to do. Then open a page and press `Alt+L`.

Lambë also works with any OpenAI-compatible server, such as LM Studio, llama.cpp, vLLM or a hosted API: see [providers](docs/usage.md#providers).

## Privacy

- Page text and captions go to the provider you configure, and nowhere else. With Ollama on your computer, they stay on it.
- Nothing is sent before you agree, and what you type is read only when you press the shortcut.
- No account, no analytics, no remote code. Nothing goes to the developer.

The [privacy policy](docs/privacy-policy.md) lists every piece of data, and the usage guide explains the [permissions](docs/usage.md#permissions).

## Good to know

- Lambë is in `0.x`: behavior may still change between releases.
- The model makes mistakes, and its speed depends on your computer. The guide gives the [measured figures](docs/usage.md#fast-or-quality) and the [limits](docs/usage.md#limits).
- PDF files, text in images, live videos and videos without captions are not translated.

Something does not work? See the [local AI guide](docs/local-ai.md#troubleshooting) for the model and the [usage guide](docs/usage.md#something-is-missing) for the rest, or [open an issue](https://github.com/axelhamil/lambe/issues).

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
