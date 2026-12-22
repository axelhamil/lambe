# State of the art, December 2026

What the other translation extensions do, how fast local translation gets, and what Lambë lacks. It feeds the [roadmap](../superpowers/plans/2026-12-22-roadmap-v2.md). A "?" means not found, not absent. Lines marked (r) come from search summaries, not from the page itself. Reddit was not reachable.

## Features

| | Immersive | Read Frog | KISS | DeepL | TWP | Trancy | Firefox | Lambë |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| License | closed | GPL-3.0 | GPL-3.0 | closed | open source | closed | MPL-2.0 | MIT |
| Bilingual view | yes | yes | yes | ? | ? | yes | ? | no |
| Selection | yes | yes | yes | yes | yes | ? | yes | no |
| Paragraph on hover | Shift | ? | yes | ? | yes | ? | ? | no |
| Input fields | yes | ? | yes | ? | ? | ? | ? | no |
| Glossary | ? | ? | yes | ? | ? | ? | ? | no |
| Per site rules | yes | button only | yes | ? | auto only | ? | ? | auto and hide |
| Video captions | 187 sites | 7 platforms | YouTube | ? | ? | several | ? | YouTube |
| PDF | yes | on their site | yes | ? | yes | ? | ? | no |
| Images | yes | ? | yes | ? | requested | ? | ? | no |
| Local model | ? | Ollama | Ollama, WebGPU | not found | requested | ? | built in | Ollama, any OpenAI-compatible |

Also checked: FluentRead, Language Reactor, Kagi Translate, and Local LLM Translator, the closest newcomer (Ollama and LM Studio, visible text first) (r).

## What users complain about

- **Slow long pages.** Immersive Translate [#1746](https://github.com/immersive-translate/immersive-translate/issues/1746) (90 comments) and [#3765](https://github.com/immersive-translate/immersive-translate/issues/3765). Read Frog dropped a Speedometer 3.1 score from 30 to under 10 ([#1093](https://github.com/mengxi-ream/read-frog/issues/1093), closed).
- **Broken sites.** Immersive Translate [#212](https://github.com/immersive-translate/immersive-translate/issues/212), 438 comments. Chrome's own translation crashes React apps ([react#11538](https://github.com/facebook/react/issues/11538), 193 reactions).
- **A floating button in the way.** Read Frog: turn it off per site ([#366](https://github.com/mengxi-ream/read-frog/issues/366)), move it to the left because of scrollbars ([#1486](https://github.com/mengxi-ream/read-frog/issues/1486)), a selection button clicked by mistake ([#401](https://github.com/mengxi-ream/read-frog/issues/401)).
- **More video sites.** Immersive Translate [#1179](https://github.com/immersive-translate/immersive-translate/issues/1179), 1,049 comments.

## Floating button

The only numbers found are in the KISS code ([fab.js](https://github.com/fishjar/kiss-translator/blob/master/src/config/fab.js)): 56 px, opacity 1 at rest, half hidden off screen, snaps to 4 edges, hidden in fullscreen video, and a reminder of the shortcut when it is turned off. Lambë's tab is 24 x 36 px, always filled, at 78 % opacity.

## Speed

| Source | Finding | For Lambë |
| --- | --- | --- |
| [Ollama FAQ](https://docs.ollama.com/faq) | 1 request at a time by default, outside MLX | Say so in the settings, with the command |
| [TranslateGemma report](https://arxiv.org/abs/2601.09012) | MetricX, lower is better: 4B 5.32, 12B 3.60, 27B 3.09 | 4B is a fast mode, not the default |
| [Chrome Translator API](https://developer.chrome.com/docs/ai/translator-api) | Chrome 138+, on device, 39 languages | [Off in Brave](https://github.com/brave/brave-browser/issues/61816): a bonus at best |
| [Firefox translation models](https://github.com/mozilla/firefox-translations-models) | MPL-2.0, run in WASM on the CPU | Best candidate for an instant draft, to prove in a spike |
| [Firefox source](https://raw.githubusercontent.com/mozilla-firefox/firefox/main/toolkit/components/translations/content/translations-document.sys.mjs) | Viewport first, cancels on scroll and hidden tab | Lambë already cancels on scroll |
| [KISS constants](https://raw.githubusercontent.com/fishjar/kiss-translator/master/src/config/apiConstants.js) | 20 segments or 10,000 characters per batch, 400 ms window | Larger batches were measured and rejected here in October |

No reliable tokens per second benchmark was found for TranslateGemma. Every speed gain has to be measured on our bench.

## Where Lambë loses time and text

Audit of `0eb618c`. Page figures were measured in headless Brave with the engine injected outside the extension. Model figures date from October: no model was installed on the day of the audit.

| Problem | Evidence |
| --- | --- |
| One failed request stops the whole page until the next click | Simulated: 30 paragraphs, failure on the 2nd call, 4 blocks translated |
| Visible text never queued, because the observed node has no box | 61 of 1,066 blocks on a Wikipedia article |
| Shadow DOM never read | MDN: 7,431 letters ignored, 4,633 read |
| Text changed in place, extended, or put back is never read again | 4 cases reproduced |
| Nothing translated ahead inside scrolling panels | Reproduced |
| Small labels sent to the model | GitHub: 34 requests, 45 % of segments under 12 characters |
| Model not loaded in advance, and cancelling a request aborts the load | 1.4 to 4.4 s on a cold click |
| A reply cut by the length limit is shown and cached | Simulated |
| A lost tag cuts the paragraph into fragments | 9 % of tagged segments on Wikipedia, October |
| Terms drift, no glossary | "pull request" kept in 1 block of 6, October |

Generation is the ceiling: 14.4 s of generation for 0.38 s of prompt reading on a docs page. With a warm model the first block shows in about 0.3 s; the full screen takes 8.1 s with 1 slot and 4.3 s with 4.

## YouTube captions

| | Read Frog | KISS | Trancy | Lambë |
| --- | --- | --- | --- | --- |
| Two languages at once | yes | yes | yes | no, by choice |
| Size, background, style | yes | yes | ? | no |
| Clickable transcript | side panel | yes | yes | no |
| Sentence shortcuts | ? | ? | previous, replay, next, loop | no |
| Export | SRT | ? | ? | no |
| Shorts, embeds | yes | ? | ? | watch page only |
| Videos without captions | paid | local, in development | ? | no |
| Translated ahead | 30 s | by blocks | ? | the whole track, playhead first |

Our lead: the whole track is translated ahead, and a seek shows its line in about 0.5 s. Our main weakness, read in `segmentation.ts`: only automatic captions are regrouped into sentences. Each manual cue is translated alone, so a sentence spread over 3 cues comes out in 3 pieces.

Reading rules, from the [Netflix French guide](https://partnerhelp.netflixstudios.com/hc/en-us/articles/217351577-French-Timed-Text-Style-Guide): 2 lines of 42 characters, 17 characters per second for adults. Lambë checks neither. To shorten a line, take spare time first, then ask the model again only for the lines still too long.

Common complaints elsewhere: slowness ([KISS #710](https://github.com/fishjar/kiss-translator/issues/710), 23 comments), captions that vanish ([Read Frog #1319](https://github.com/mengxi-ream/read-frog/issues/1319)), silent failures ([KISS #720](https://github.com/fishjar/kiss-translator/issues/720)), 429 on the caption file ([Read Frog #1798](https://github.com/mengxi-ream/read-frog/issues/1798)), and an empty reply when the token comes from an ad ([Read Frog #2379](https://github.com/mengxi-ream/read-frog/pull/2379)).

Without captions: [Parakeet v3](https://huggingface.co/nvidia/parakeet-tdt-0.6b-v3) is CC-BY-4.0, covers 25 European languages with word timings and punctuation, and reports a 5.15 % word error rate in French. Whisper covers more languages.

## What sets Lambë apart

Local by default, MIT, code and page structure untouched, instant way back to the original. The gaps worth closing are the selection, the paragraph on hover, the bilingual view, the glossary and more video sites. Accounts, vocabulary cards and speech are the core of other products.
