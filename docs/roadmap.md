# Roadmap

## Next

A first run screen for people new to local AI, without a terminal:

- install Ollama;
- download the model from a button, with its progress;
- try it on a sentence.

Test to run first: getting rid of the `OLLAMA_ORIGINS` setting.

Local AI only: no online translator.

## Open points

Optional ideas:

- Y15, videos without captions: transcribe them locally, ahead of the playhead.
- L32, iframes: translate the text of the frames the user granted.
- L33, captions on other video sites with standard text tracks.
- L34, PDF, opened in a reader page of the extension.
- L35, Firefox.

Known gaps:

- The page script target of under 90 kB is missed: 197 kB, mostly the engine.
- The dot was missing for 20 s twice on an early build, never explained and never seen again.
- The `N` and `P` keys did not move the video on the mock YouTube page.
- Glossary: only plurals in "s" are recognized, 24 terms at most go with a request, and the captions of a video already open follow a change after a reload.
- Context: a request that starts with a title carries the section before it, and a cached block keeps its translation when what surrounds it changes.
- Typed text: fields in frames and Monaco are left out.

Never checked for real:

- Real YouTube captions.
- Sites behind a sign in, including typed text on GitHub, Reddit and Slack.
