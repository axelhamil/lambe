# Fixtures

Test pages for the DOM adapters in `src/infrastructure/dom`.

- `github-fork-a-repo.html`: GitHub Docs content, licensed CC BY 4.0. Source: https://docs.github.com/en/pull-requests/collaborating-with-pull-requests/working-with-forks/fork-a-repo (served at /en/pull-requests/how-tos/work-with-forks/fork-a-repo), captured on 2026-10-18. Scripts, iframes, preload, modulepreload and prefetch links and tracking images removed; stylesheet links made absolute.
- `react-like-page.html`: static tree whose inline script keeps references to every text node of `#app` and replaces them on `window.__frame.rerender()`, like keyed reconciliation. Holds the highlighted code comments.
- `spa-feed.html`: empty `#feed` filled by `window.__append(n)` and trimmed by `window.__trim()`.
- `repo-blob-readme.html`: hand-written page shaped like a code host's blob view of a README (global header, repo tabs, file tree, file header buttons, `article.markdown-body`). Generic names, no real branding or assets.

Site pages for the site rules, in `sites/`. The tags, roles and class names that the rules read were taken from public pages opened on 2026-12-22, then reduced by hand; every text, name and number is made up for this project (MIT, like the code), and scripts, images and generated class names are gone. `data-expect` is ours: it says where each part must go.

- `sites/github-*.html`: a repository, an issue, a list of issues, a pull request, the releases and a wiki page of github.com.
- `sites/wikipedia-article.html`: an article of en.wikipedia.org and a page of mediawiki.org.
- `sites/stack-overflow-question.html`, `sites/hacker-news-item.html`, `sites/mdn-reference.html`: a question of stackoverflow.com, a thread of news.ycombinator.com, a reference page of developer.mozilla.org.
- `sites/reddit-post.html`, `sites/npm-package.html`: from the copies kept by web.archive.org (2026-02-25 and 2025-12-17), as both sites refuse an automated browser.

Caption tracks for the YouTube adapters in `src/infrastructure/youtube`, in `youtube/`. Each body is the player's own `/api/timedtext` json3 response, read with CDP Network from a headless Brave loading the public watch page on 2026-10-23, then trimmed to the events of the first 60 s of captions (header keys kept). The captions belong to their authors and serve as test data only. `asr-punctuated-en` and `terms-en` are the exceptions: written by hand, in the shape of an automatic and of a manual track.

- `youtube/manual-en.json3.json`: manual English track of `iG9CE55wbtY` ("Do schools kill creativity?", Sir Ken Robinson, TED). Query: `v=iG9CE55wbtY&lang=en&fmt=json3`.
- `youtube/asr-en.json3.json`: automatic English track of `iG9CE55wbtY`. Query: `v=iG9CE55wbtY&lang=en&kind=asr&fmt=json3`.
- `youtube/asr-fr.json3.json`: automatic French track of `8g5Aif1khO8` ("CONFÉRENCE : C'est quoi un DevOps ?", Florian Dambrine), which has automatic captions only. Query: `v=8g5Aif1khO8&lang=fr&kind=asr&fmt=json3`.
- `youtube/asr-punctuated-en.json3.json`: automatic English track with punctuation. Its video id in tests and in the report is made up.
- `youtube/terms-en.json3.json`: manual English track of a made up video about a canal lock. It repeats 3 names and 4 words that have several translations (lock, gate, bank, paddle). Its video id is made up.

The 5 tracks are the caption set: `pnpm captions:report` measures them, and counts how often each name or word of `terms-en` keeps its most used translation.

Player pages, written by hand from the structure read on the public pages in a headless Brave on 2026-12-22, with made up content: `youtube/watch-player.html`, `youtube/shorts-player.html` (the player moves from one Short to the next and has no subtitles button; the watch player stays hidden in the page) and `youtube/embedded-player.html` (the controls are laid over the player, outside of it).

Quality set for `pnpm quality:report`, in `quality/`.

- `quality/en-fr.json`: 72 English segments on 6 made up pages, written by hand for this project (MIT, like the code). Tags use the engine's own markup. Each segment lists the translations accepted for its terms and numbers.
- `quality/context-en-fr.json` (`--set context-en-fr`): 24 short ambiguous segments, each with the title of its section and the sentence before it (MIT, like the code).
- `quality/glossary-en-fr.json` (`--set glossary-en-fr`): 18 segments on 5 made up pages, with a glossary that goes against what the model writes by itself (MIT, like the code).
- `quality/tagged-en-fr.json` (`--set tagged-en-fr`): 46 long segments full of links, bold, notes and code, to work on tags. `quality/held-out-en-fr.json` (`--set held-out-en-fr`): 56 segments of the same kind that are never read while the engine is changed; only its figures are. Real prose, captured on 2026-12-22 and turned into the engine's markup: attributes, images and link targets are gone, notes became `<xN/>`, some paragraphs were left out. Both files stay under the licence of their pages, not MIT:
  - Wikipedia, CC BY-SA 4.0, by its contributors (names in the history of each page). Work set: [Byzantine Empire](https://en.wikipedia.org/w/index.php?oldid=1391871667), [Cairn](https://en.wikipedia.org/w/index.php?oldid=1389892747), [Suspension bridge](https://en.wikipedia.org/w/index.php?oldid=1387969331). Held out: [Coffee](https://en.wikipedia.org/w/index.php?oldid=1392147729), [Johann Sebastian Bach](https://en.wikipedia.org/w/index.php?oldid=1391768039), [Lighthouse](https://en.wikipedia.org/w/index.php?oldid=1392035383), [Plate tectonics](https://en.wikipedia.org/w/index.php?oldid=1390066015).
  - MDN Web Docs, CC BY-SA 2.5, by Mozilla contributors. Work set: [Using the Fetch API](https://developer.mozilla.org/en-US/docs/Web/API/Fetch_API/Using_Fetch), [Using promises](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide/Using_promises). Held out: [Using Service Workers](https://developer.mozilla.org/en-US/docs/Web/API/Service_Worker_API/Using_Service_Workers), [Closures](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide/Closures), [Basic concepts of grid layout](https://developer.mozilla.org/en-US/docs/Web/CSS/Guides/Grid_layout/Basic_concepts).
