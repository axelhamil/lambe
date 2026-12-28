# Changelog

## [0.1.6](https://github.com/axelhamil/lambe/compare/v0.1.5...v0.1.6) (2026-12-28)


### Features

* **extension:** say when a command could not be copied ([ece390e](https://github.com/axelhamil/lambe/commit/ece390ec9b713faf015d300f053440215ae69c53))
* **kernel:** let an aggregate record what happened and a bus tell the others ([88cd7f9](https://github.com/axelhamil/lambe/commit/88cd7f951c0272b4612de3ca76b64c3475f931a2))


### Bug fixes

* **pages:** stop asking for a passage that has left the page ([8766bc0](https://github.com/axelhamil/lambe/commit/8766bc024cfb58ffc93e7220e37fed3af654df04))
* **youtube:** keep captions off when they are turned off during a permission prompt ([32ef37b](https://github.com/axelhamil/lambe/commit/32ef37b5408e9413b13a96be54dec56c5873d87f))
* **youtube:** leave no youtube captions behind once lambë is off ([0de4e6c](https://github.com/axelhamil/lambe/commit/0de4e6ca647183bf343b30f60a5f0612c43d98b8))


### Documentation

* add guides for coding agents and correct the developer docs ([12b3bbc](https://github.com/axelhamil/lambe/commit/12b3bbcc8cb6a718be4bce1a0735b593172e6035))
* explain the architecture and give each module its own rules ([3a83ff4](https://github.com/axelhamil/lambe/commit/3a83ff464058b8b6292277e219a1c48cd4a51cf6))
* remove finished plans and keep the open points in a roadmap ([d2d6b85](https://github.com/axelhamil/lambe/commit/d2d6b85d00faafe05335f184ca55fe7812c8b2d7))
* say exactly what goes to the model and match the user docs with the code ([8e72f7e](https://github.com/axelhamil/lambe/commit/8e72f7e2ebba770d601bc09dd7199f28e4f04f5d))

## [0.1.5](https://github.com/axelhamil/lambe/compare/v0.1.4...v0.1.5) (2026-12-22)


### Bug fixes

* **settings:** keep both settings when two tabs save at once ([1a4a820](https://github.com/axelhamil/lambe/commit/1a4a820e771196435f31ad6e156a36456c5cdab2))


### Performance

* **extension:** take 60 kb off the scripts loaded on every page ([f8c4dae](https://github.com/axelhamil/lambe/commit/f8c4dae6582d4a494c8bd7eabd2ed6a6dd1ec251))
* **translation:** show a translated paragraph before its link repairs ([813b140](https://github.com/axelhamil/lambe/commit/813b14053c02379033b025b31dd05e5c8a5b235b))


### Documentation

* **roadmap:** close the roadmap with the last real test ([2e11864](https://github.com/axelhamil/lambe/commit/2e11864e0a5c0e8eb244cfff61f98f5151b4f54f))

## [0.1.4](https://github.com/axelhamil/lambe/compare/v0.1.3...v0.1.4) (2026-12-22)


### Features

* **translation:** show the original above its translation on demand ([ec5728e](https://github.com/axelhamil/lambe/commit/ec5728e6dce404a88cbcf20c422a7bd13aa07415))
* **translation:** repair a lost link without redoing its paragraph ([70c37be](https://github.com/axelhamil/lambe/commit/70c37be65139b53eb7d885817423352dace905fe))
* **extension:** translate what you type with one shortcut ([ffb3fa4](https://github.com/axelhamil/lambe/commit/ffb3fa45c8b34e5b80e7328486cedf08279b9a88))
* **translation:** give short texts their context and own language ([19d7505](https://github.com/axelhamil/lambe/commit/19d75053d9cf3f595bb36c7a0413fc98afe75b19))
* **translation:** keep or force the terms you choose with a glossary ([9a3d813](https://github.com/axelhamil/lambe/commit/9a3d81327f700855317b12b63c20e2c972f8dc06))


### Bug fixes

* **extension:** answer in the language of a page shown translated ([703561d](https://github.com/axelhamil/lambe/commit/703561ddd98356b73b2f69a9a92ecaf85ba75ffe))
* **extension:** keep out more password and payment fields ([88546c3](https://github.com/axelhamil/lambe/commit/88546c36ef4aa7c7d7589dc5234d5951f560c874))
* **extension:** leave untranslated tabs alone when settings change ([e572978](https://github.com/axelhamil/lambe/commit/e572978cdfd5e04beeb6aef6e3e1f0e4a6749736))
* **extension:** translate a single word selected in an editor again ([fc8b456](https://github.com/axelhamil/lambe/commit/fc8b45680b24f17ffcfd7cf8b00544f212898f17))
* **translation:** keep a glossary translation to its own language ([a1086be](https://github.com/axelhamil/lambe/commit/a1086bea3feb2d051dad096f7fb297b23e2e5b9f))
* **translation:** keep a passage short of its terms out of the cache ([268189c](https://github.com/axelhamil/lambe/commit/268189cb918750113ad275d7a9f2b0bf75bc5969))
* **translation:** keep the context of a section out of the menus ([115aacf](https://github.com/axelhamil/lambe/commit/115aacf02586c79de39826adde7e2f9e65cf1a9d))
* **translation:** keep the surrounding text out of what is shown ([75df725](https://github.com/axelhamil/lambe/commit/75df7256e335b79d65a11314d6430f9d94e2ff6c))
* **translation:** stop an endless word from freezing the page ([160b48c](https://github.com/axelhamil/lambe/commit/160b48c4208808ea79619a38daf1febff0eec147))


### Documentation

* list every feature with the test that proves it ([6f2a1fc](https://github.com/axelhamil/lambe/commit/6f2a1fc4076781beb0394fa5f17f5964be23acec))
* name the released zip in the local ai guide ([db7f0b2](https://github.com/axelhamil/lambe/commit/db7f0b207810ca160f47920edb50fd880aea4a2b))
* **roadmap:** record the real test of the accurate release ([43b45a5](https://github.com/axelhamil/lambe/commit/43b45a5da6effb7ad6cf5875082ad2dfacee395c))
* shorten the readmes and show the bilingual view and glossary ([381b823](https://github.com/axelhamil/lambe/commit/381b823d244b8d276b2191975ce0bfcf691ba193))
* show the language of each glossary term in the screenshot ([0db83ea](https://github.com/axelhamil/lambe/commit/0db83ea3d3c3865512e8eea392657e5ff3fbaeaa))

## [0.1.3](https://github.com/axelhamil/lambe/compare/v0.1.2...v0.1.3) (2026-12-22)


### Features

* **dot:** change language, view, mode and site from one panel ([4a62b8e](https://github.com/axelhamil/lambe/commit/4a62b8e249b55f588d0f6e50bc31cb089c0bb7ce))
* **options:** choose between a fast and a quality mode ([1ec8516](https://github.com/axelhamil/lambe/commit/1ec8516ef2b36ee29ff7e6828f918311825bc59f))
* **translation:** translate the tab title, placeholders and input buttons ([85a6e05](https://github.com/axelhamil/lambe/commit/85a6e0537a5d409a31dd047a321b5549196e238b))
* **translation:** translate the text inside open shadow doms ([268f8a1](https://github.com/axelhamil/lambe/commit/268f8a1885531dcef1e61bef51d88bdd197ad73f))
* **ui:** bring the settings back to standard shadcn and geist ([78e07d4](https://github.com/axelhamil/lambe/commit/78e07d4b9ef2630d26c4bf481246ae148c4841bd))
* **ui:** draw the dot menu and its notes with shadcn ([d6b8d8a](https://github.com/axelhamil/lambe/commit/d6b8d8a812c6c9afada9f4c8a9680577cdbc7e1e))
* **ui:** draw the selection card with shadcn, loaded when it opens ([43dbf98](https://github.com/axelhamil/lambe/commit/43dbf988755e24cc50715ac2b09900ddd684def1))
* **ui:** draw the youtube panels with shadcn ([0c15fab](https://github.com/axelhamil/lambe/commit/0c15fab9ff82ea4923e4440eb5c84c126c6d784a))


### Bug fixes

* **dot:** forget a mode choice that changes nothing ([88d7584](https://github.com/axelhamil/lambe/commit/88d75848be75f0fef1fe852810f6183ca821c2a7))
* **extension:** unload the old model before the new one loads ([22dc2fb](https://github.com/axelhamil/lambe/commit/22dc2fbb51415bd82f462b8c47b206bb07ec01f3))
* **translation:** bring back links dropped at the start of a block ([5e74908](https://github.com/axelhamil/lambe/commit/5e74908cd9e9470564a237494395b206a71e6a23))
* **translation:** give the page back when the extension is updated ([b076bcd](https://github.com/axelhamil/lambe/commit/b076bcd9c69d0021e044ae621e12cb64d539d2ef))
* **translation:** keep the github tab title and searches as written ([1b0c4cf](https://github.com/axelhamil/lambe/commit/1b0c4cf1037a8cbc5f31788570efd1fcd9642327))
* **translation:** keep typed text private across shadow roots ([85f671c](https://github.com/axelhamil/lambe/commit/85f671c413bad0979c94d9cbad31ee0e2f050910))
* **translation:** never show the previous model after a mode change ([bb105bb](https://github.com/axelhamil/lambe/commit/bb105bb6549cfc5ec27bb5ec886a03f558adfe04))
* **ui:** make the chosen option of a panel easy to tell ([1fbac18](https://github.com/axelhamil/lambe/commit/1fbac18a527038f1c5d522289a3708fb96f27341))


### Documentation

* refresh the screenshots with the quick panel and transcript ([262d949](https://github.com/axelhamil/lambe/commit/262d94976c9cdec087e63a6e4b48d317dbe1ee84))
* **roadmap:** plan the panels on standard shadcn ([590bc28](https://github.com/axelhamil/lambe/commit/590bc284cf2877f0714dd933536d69f0cd873aae))
* **roadmap:** record the open shadow dom ([8cbd6e0](https://github.com/axelhamil/lambe/commit/8cbd6e02058af1ed17c98e04b24df8d705fdf26a))
* **roadmap:** record the panels on standard shadcn ([b02cd1c](https://github.com/axelhamil/lambe/commit/b02cd1cad8ac8640787bc5e738d5b7550094172d))
* **roadmap:** record the quick panel ([45a09cb](https://github.com/axelhamil/lambe/commit/45a09cb8d57018bd1f837e938396b5933b205bd3))
* **roadmap:** record the real test of the fast release ([aaef08b](https://github.com/axelhamil/lambe/commit/aaef08b5b007f26a734f00afb752700f0fec0584))
* show the clearer chosen option in the panel screenshot ([37cb3d0](https://github.com/axelhamil/lambe/commit/37cb3d0625240906cae6b3972b723c78b1378a5b))
* **translation:** keep 12 segments and 4 slots after measuring 9 pairs ([9621195](https://github.com/axelhamil/lambe/commit/9621195d22c4f92eef96af883e372b0052cf39a6))

## [0.1.2](https://github.com/axelhamil/lambe/compare/v0.1.1...v0.1.2) (2026-12-22)


### Features

* **extension:** load the model when the pointer reaches the dot ([b85502a](https://github.com/axelhamil/lambe/commit/b85502a87a9a14c73914328d590cbaa59364b1c4))
* **translation:** translate the main text of a page first ([53fb133](https://github.com/axelhamil/lambe/commit/53fb13371aea2379b67689c08aabefe19ab2407d))
* **youtube:** download the translated captions as srt or vtt ([6b926bd](https://github.com/axelhamil/lambe/commit/6b926bda54b1ddc354ca705bf213f5da3f431b50))
* **youtube:** read the translated video in a transcript panel ([3e83bde](https://github.com/axelhamil/lambe/commit/3e83bdee61df0a9fcc9ff5782281e2635fe3aab8))
* **youtube:** translate shorts and embedded players, refuse live videos ([191f918](https://github.com/axelhamil/lambe/commit/191f9184ad74b3e667c04c9abda1f7bf594d72e3))


### Bug fixes

* **extension:** fail after a single delay when ollama stays silent ([e351c7f](https://github.com/axelhamil/lambe/commit/e351c7f73d4ed22f70bbf80dfc003d728682e758))
* **extension:** offer to finish the transcript after a failed export ([a4ddbda](https://github.com/axelhamil/lambe/commit/a4ddbda980636bd5b7630cd13d6004d2c71d013d))
* **translation:** drop the full stop the model adds to titles ([f0e2cbc](https://github.com/axelhamil/lambe/commit/f0e2cbcaafb58fc80a57c46f1deefc198fe428eb))
* **translation:** finish the menus of a page that keeps receiving text ([1ccb6d0](https://github.com/axelhamil/lambe/commit/1ccb6d0837c9b2cfcc4df03e0fbb859bebed4e9a))
* **translation:** follow text that the page changes after the first read ([dc99388](https://github.com/axelhamil/lambe/commit/dc99388ac7b38aa3bde8243db3f512a97298f96c))
* **translation:** keep sentences with a live date in one language ([9b0607b](https://github.com/axelhamil/lambe/commit/9b0607bcd558719bb54681c60ead0335b78d8ed7))
* **translation:** leave the labels and counts of github alone ([d2be80c](https://github.com/axelhamil/lambe/commit/d2be80c04bf9285b02d26c654d19bc45d714cd6d))
* **translation:** leave the text and the order of the site untouched ([172f2cb](https://github.com/axelhamil/lambe/commit/172f2cb32626eb50a8076f4dc5d22c44747f7eb9))
* **translation:** lose no space when a paragraph is put together ([8323954](https://github.com/axelhamil/lambe/commit/8323954c64de340c02f720f48bd4fdfd603d4866))
* **translation:** never translate what the reader types in a field ([b321510](https://github.com/axelhamil/lambe/commit/b32151011059c162facc22de43a50a851280eef9))
* **translation:** stop reading the whole page for each added article ([4c890d6](https://github.com/axelhamil/lambe/commit/4c890d6e8885ee10691bc71061e5d6d9d9017529))
* **youtube:** announce the end once no sentence changes any more ([053c737](https://github.com/axelhamil/lambe/commit/053c73724fbc3db3a54cc81edddf8edd3bfde9b8))
* **youtube:** keep the translated sentences when the reader stops ([051e501](https://github.com/axelhamil/lambe/commit/051e5010bb0ee835cd12eb2371a82977df0deb5c))


### Performance

* **translation:** read a burst of new content in short slices ([a9f1721](https://github.com/axelhamil/lambe/commit/a9f17219af3ceb2006775d946b2fd4c26e462db5))


### Documentation

* add the transcript and the reading order to the readmes ([5b61d26](https://github.com/axelhamil/lambe/commit/5b61d26bdd337f525ffc30051bf5204976403173))
* **roadmap:** put the text that matters first, per site ([fed54fb](https://github.com/axelhamil/lambe/commit/fed54fb20c3e1f28d89bddcd317e9391bd2022ca))
* **roadmap:** record the measures of the block watcher ([75dd7e2](https://github.com/axelhamil/lambe/commit/75dd7e2b31d84bfe73623254bfdf5d3ae3363f65))
* **roadmap:** record the measures of the third release ([b5ab025](https://github.com/axelhamil/lambe/commit/b5ab02587b4f5e931948d9d72f12d819ab4a3926))
* **roadmap:** record the real test of the third release ([e71ac0d](https://github.com/axelhamil/lambe/commit/e71ac0d2733ef81d00f32440cb836c3b69eb4533))

## [0.1.1](https://github.com/axelhamil/lambe/compare/v0.1.0...v0.1.1) (2026-12-22)


### Features

* **extension:** replace the side tab with a dot you can place anywhere ([47ebf7b](https://github.com/axelhamil/lambe/commit/47ebf7ba434eb175a99d8cdbe47a69ba27fd2eb9))
* **extension:** say what is wrong on the page and how to fix it ([e280395](https://github.com/axelhamil/lambe/commit/e28039576b075b645eee8125c8cfd76eaa95167f))
* **options:** redesign the settings page around the dot ([6088b1d](https://github.com/axelhamil/lambe/commit/6088b1ddb482fa81ed93f6da2e7b535aed10243d))


### Bug fixes

* **extension:** show failed retries and follow the pointer everywhere ([c54cfb8](https://github.com/axelhamil/lambe/commit/c54cfb81df8be4559a6b7ba587ad8623da3eba3c))
* **options:** keep long channel names on screen and clear up messages ([f3921ed](https://github.com/axelhamil/lambe/commit/f3921edcac5b032e8edbca8bf490a6f2d3d57dda))
* **options:** say why the consent could not be saved ([13597d2](https://github.com/axelhamil/lambe/commit/13597d22781050c73980d389e3d17bd9c3d7ca5c))
* **translation:** count the blocks whose reply is refused ([710bd33](https://github.com/axelhamil/lambe/commit/710bd33fa85150b0ef1e20804d6c2a2840623d3a))
* **translation:** forget removed blocks and stop chasing cut replies ([078b027](https://github.com/axelhamil/lambe/commit/078b027a05e963b45ce05a0212014b618bb8df74))
* **translation:** never cache a reply cut by the length limit ([e5eb163](https://github.com/axelhamil/lambe/commit/e5eb16399979348ecfb883b7c55cda70da708d2d))


### Documentation

* rewrite the readmes around the dot and refresh the screenshots ([3a6de23](https://github.com/axelhamil/lambe/commit/3a6de239f8b36b2a1eac3c79a4cd58bdc4e9d1cd))
* **roadmap:** bring the new control and the settings page forward ([5cc1aa8](https://github.com/axelhamil/lambe/commit/5cc1aa867f1ac0c464186a34543451d153f2c943))
* **roadmap:** record the second release and its measures ([ed611be](https://github.com/axelhamil/lambe/commit/ed611be897b1d9066cec8ab1c87252eb269f1568))
* test the connection before picking the model ([ab3546c](https://github.com/axelhamil/lambe/commit/ab3546cfa049ad66d33271a5beca96341265b6c6))

## 0.1.0 (2026-12-22)


### Features

* **extension:** activate the page script on click and gate on consent ([cdee6a8](https://github.com/axelhamil/lambe/commit/cdee6a8aea33ae624bd9a54dc6c35fe87cc5e6a2))
* **extension:** add draggable snapping bubble in shadow dom ([15b23bd](https://github.com/axelhamil/lambe/commit/15b23bda479d9b824108ead1bf84e2d0cd4b340d))
* **extension:** add english and french catalogs for the manifest and errors ([c187a84](https://github.com/axelhamil/lambe/commit/c187a842a570ec5536f775ff6e7253e034bc1580))
* **extension:** add prompt, cache, shortcut and privacy settings ([27c4ddf](https://github.com/axelhamil/lambe/commit/27c4ddfc79fd3a9908f13d86850e5948e48c0b62))
* **extension:** add target language, sites and youtube settings ([875b7fc](https://github.com/axelhamil/lambe/commit/875b7fcac3d3812d09df0694bdbfa02faecc7d10))
* **extension:** add the bubble context menu ([ea14277](https://github.com/axelhamil/lambe/commit/ea142772ba96e5d9efdea71a3675367e47e0068b))
* **extension:** add the options page shell with onboarding consent ([2854b2b](https://github.com/axelhamil/lambe/commit/2854b2bd451221cd04ef07d006db2131598efba5))
* **extension:** add the provider settings with a connection test ([9b0b4a5](https://github.com/axelhamil/lambe/commit/9b0b4a5a78c29242bfa89350304699276ef643fe))
* **extension:** add the youtube player button and caption overlay ([d982eb7](https://github.com/axelhamil/lambe/commit/d982eb7febab2a4cb5d5887a5c3a299ae4b872b5))
* **extension:** dock a side tab and blend the youtube button in ([22661f8](https://github.com/axelhamil/lambe/commit/22661f82d3f3e861588b5fe1056bde74e0691531))
* **extension:** drop static host access and register content scripts at runtime ([85b278c](https://github.com/axelhamil/lambe/commit/85b278c3ce0707c3f9e0807776e5d7b18a265a46))
* **extension:** link the local model guide and open the language settings from the menu ([1858b5c](https://github.com/axelhamil/lambe/commit/1858b5c0202c5014b3a7ab3952c1e2f5e0c569fc))
* **extension:** move the captions anywhere in the player ([3a759c5](https://github.com/axelhamil/lambe/commit/3a759c55b24faffa91204b6a90748f3165d1fc67))
* **extension:** move through a video by sentence ([4b95b25](https://github.com/axelhamil/lambe/commit/4b95b2547ec4d170b691ab82e87941439f8c6486))
* **extension:** react to settings changes in the worker and the pages ([a558c7f](https://github.com/axelhamil/lambe/commit/a558c7f214412132eb717644bd57888b7443c5f6))
* **extension:** register content scripts from settings and granted origins ([d1306ff](https://github.com/axelhamil/lambe/commit/d1306ff9df793e0f0ae2cfdda0f4aa506ecd644c))
* **extension:** render the bubble and the youtube button through the catalog ([d1b3dfa](https://github.com/axelhamil/lambe/commit/d1b3dfaac0db183dce683488ae559aa04e103e96))
* **extension:** say on the player what stopped the captions ([7fc6c01](https://github.com/axelhamil/lambe/commit/7fc6c01d86656fb2942608026db713c83954f5c5))
* **extension:** set the caption size and background from the player ([070f410](https://github.com/axelhamil/lambe/commit/070f410f2eadfff2a3b3768c72e08191ec15f67c))
* **extension:** start the translated captions on their own ([78decec](https://github.com/axelhamil/lambe/commit/78decec01daa07380057c700420bc2c39d1f030e))
* **extension:** store typed versioned settings behind the config port ([0cdea05](https://github.com/axelhamil/lambe/commit/0cdea053bb1575d258c0efd47388bfca3da8c9ee))
* **extension:** translate youtube captions from the player button ([be98ac3](https://github.com/axelhamil/lambe/commit/be98ac3c4b45c01dc382e18eeb7d0fb7e8e2f30f))
* **extension:** turn the brand from mint green to ithildin silver ([53a3b0f](https://github.com/axelhamil/lambe/commit/53a3b0fcb416c584aeabd5529cfd82c523931521))
* **extension:** turn the bubble everywhere and youtube on by default ([a5b68d7](https://github.com/axelhamil/lambe/commit/a5b68d782a486e73f6330c282a44c6572c46e540))
* **extension:** wire worker, content script, commands and adapters ([030a5f2](https://github.com/axelhamil/lambe/commit/030a5f29fce92e06ff3229d4f128693c651a9d25))
* **options:** rebuild the settings page on a lambe shadcn theme ([a53f1b0](https://github.com/axelhamil/lambe/commit/a53f1b08105d8f70c1502687d71a9e0f8ca737a0))
* page translation engine, extension and bubble (plan 1) ([a8ff521](https://github.com/axelhamil/lambe/commit/a8ff521ed9ba8aa8d762b3817fee05e25bbee5f1))
* translate youtube captions from the player button ([22b5a3a](https://github.com/axelhamil/lambe/commit/22b5a3a3ee4f9a77edc4a53f36f8c92c178201d2))
* **translation:** add an openai compatible provider and a connection check ([d7946dd](https://github.com/axelhamil/lambe/commit/d7946dd774cc14cd7223d0f2a04a4ca17a56579d))
* **translation:** add batch translation service with retry and cache ([b4394a2](https://github.com/axelhamil/lambe/commit/b4394a2b7874ce2a7dd34559f5c63918758ae962))
* **translation:** add caption vocabulary and caption prompt context ([9e05b2a](https://github.com/axelhamil/lambe/commit/9e05b2a2c92906b55addde4dec60d16bfa65fb58))
* **translation:** add dom block reader, protected nodes and fixtures ([7fe26eb](https://github.com/axelhamil/lambe/commit/7fe26ebb31a862d726c0f284b5c33b4d9ce8d3d8))
* **translation:** add in place dom patching, restore and watcher ([ff4c358](https://github.com/axelhamil/lambe/commit/ff4c3583e6eea0e6c2ed30b7cbbfbbee70da2b86))
* **translation:** add language, block id and provider error vocabulary ([315f049](https://github.com/axelhamil/lambe/commit/315f049b3ca630df6ef7a6bf490e6f643df3a5dd))
* **translation:** add ollama provider, concurrency limit and hasher ([c0f98ad](https://github.com/axelhamil/lambe/commit/c0f98ad125730eecef7daa01c7d6307fac81e8c3))
* **translation:** add placeholder markup and structure validation ([769b44b](https://github.com/axelhamil/lambe/commit/769b44b47ec8acd22939c3a98e956f284d7f8e2b))
* **translation:** add priority queue and page translation service ([822b1a2](https://github.com/axelhamil/lambe/commit/822b1a22c4ff776ffd90efad639ba0ae798e6fa4))
* **translation:** add prompt adapters, batch format and budgeting ([1fcef89](https://github.com/axelhamil/lambe/commit/1fcef897ff056966a54fefbe8524ae64c976775e))
* **translation:** give the model memory back when tabs stop translating ([74e8650](https://github.com/axelhamil/lambe/commit/74e8650692dcbd24ab9644897ed66008a6024094))
* **translation:** keep names and terms steady through a video ([be356ae](https://github.com/axelhamil/lambe/commit/be356ae203866ad8d9b1a8acedc55a2fa3019881))
* **translation:** lay captions out to be read ([d924e29](https://github.com/axelhamil/lambe/commit/d924e2922f93b89dfff668ef76707f4e18ffccd2))
* **translation:** make the prompt guidelines editable and versioned in the cache key ([af602cc](https://github.com/axelhamil/lambe/commit/af602ccfd9e08202d96f2bf35cb7d8f07cf7ba9c))
* **translation:** observe the player's caption responses from the main world ([57ce135](https://github.com/axelhamil/lambe/commit/57ce135cdd35ab62aea708a4f5df22973eeb9eeb))
* **translation:** parse the player's json3 caption tracks ([ed084c4](https://github.com/axelhamil/lambe/commit/ed084c4d6d41cc5c24ca66aa9b58b14514d05e5e))
* **translation:** rank caption sentences from the playhead ([e582799](https://github.com/axelhamil/lambe/commit/e5827998904b208f0ac6e126ed81f295a436a87c))
* **translation:** re-segment auto captions into timed sentences ([db35d74](https://github.com/axelhamil/lambe/commit/db35d74535c0288902168f3e0389ec542496ceb8))
* **translation:** read and drive the youtube player ([f7ec733](https://github.com/axelhamil/lambe/commit/f7ec733180635f8b6b9034b19b3a8faa0aeb6f07))
* **translation:** shorten the captions that are too fast to read ([1138504](https://github.com/axelhamil/lambe/commit/1138504e70d873e44c158964325bbd9dac7a8ed4))
* **translation:** translate captions ahead of the playhead ([d1bd0ec](https://github.com/axelhamil/lambe/commit/d1bd0ecce0599e537ed220627234560a1caa2968))
* **translation:** translate whole sentences from manual captions ([0a49f42](https://github.com/axelhamil/lambe/commit/0a49f421d9149dbae87eac7a166bffeac28ebc17))


### Bug fixes

* address final review of page translation ([fdc0d18](https://github.com/axelhamil/lambe/commit/fdc0d18562250be7b00c32b8bb1e49cbaad0bbeb))
* **extension:** align the setup guide link with the provider fields ([69bfb69](https://github.com/axelhamil/lambe/commit/69bfb69db4bea875601b44f7ca0d29f9058e0e19))
* **extension:** bind the api key to its origin and keep needed access ([8ccecb2](https://github.com/axelhamil/lambe/commit/8ccecb2d640dce491f30c14b5a541d3dbaf7c376))
* **extension:** call the page control a side tab everywhere in the settings ([6b17b90](https://github.com/axelhamil/lambe/commit/6b17b9066c9a58388ced12e98f8585551efff48c))
* **extension:** carry tolerated group losses across the worker message ([8bb63f5](https://github.com/axelhamil/lambe/commit/8bb63f523fd04d20c82cf70ae9dc1c17ceee28bb))
* **extension:** detect a refused ollama origin in the connection test ([14fe85c](https://github.com/axelhamil/lambe/commit/14fe85c87d42b2792e57d36f868e0bb22b55728d))
* **extension:** dispose the caption service when the script is invalidated ([a01c445](https://github.com/axelhamil/lambe/commit/a01c4458def3e5b9c68c34f2b676f84977b95951))
* **extension:** give the youtube glyph cutout the weight of the cc letters ([e418e97](https://github.com/axelhamil/lambe/commit/e418e97007fcb518a832c3b49f1f91276f725630))
* **extension:** keep captions, notice and panel out of each other's way ([c7efe16](https://github.com/axelhamil/lambe/commit/c7efe165a56e69f1eac97b4c0c8aef1f987c06d5))
* **extension:** keep youtube captions above the fullscreen quick actions ([4997e5d](https://github.com/axelhamil/lambe/commit/4997e5d389334de47741eb5c121f58991bc8b7a4))
* **extension:** open the settings when the bubble is used before consent ([aa509e1](https://github.com/axelhamil/lambe/commit/aa509e1dbb004ca7e12e7b2d69c46d6ea8aff4ca))
* **extension:** read the port disconnect error in the service worker ([9ff17b4](https://github.com/axelhamil/lambe/commit/9ff17b4fdaf40c08a73e7c62339a6da949518182))
* **extension:** remove the side tab left in open tabs after an update ([0eb618c](https://github.com/axelhamil/lambe/commit/0eb618cea2d737593fc2b455b2745d1add2ba336))
* **extension:** remove the side tab left in open tabs after an update ([123412f](https://github.com/axelhamil/lambe/commit/123412f36fb770a6a373db3dd2ccb186b1f8b006))
* **extension:** run the caption frame loop only while lines are shown ([fab0aab](https://github.com/axelhamil/lambe/commit/fab0aabb363306a8e403a38e0db78b43ee1c3567))
* **extension:** show the whole youtube error and keep the dragged tab place ([3a5db9f](https://github.com/axelhamil/lambe/commit/3a5db9ffce6a4a905ed53cb185c18be3077c4da2))
* **extension:** stabilize worker, bubble, scripts, rate limits and labels ([e777170](https://github.com/axelhamil/lambe/commit/e777170311aeb3f68b9d9e47e6e8dc4911f32656))
* **extension:** start each page from the concurrency already learned ([4286193](https://github.com/axelhamil/lambe/commit/4286193ebdec457fafe06828f523564e19628d5f))
* **translation:** cap auto captions by real words and scope requests per session ([9b8cced](https://github.com/axelhamil/lambe/commit/9b8ccede593a296ed602c150454d8be8dbf8f0fd))
* **translation:** cap each reply so a runaway generation stops early ([253c278](https://github.com/axelhamil/lambe/commit/253c278c5d49b42abd0bf1c9843b940f56806282))
* **translation:** keep a reply whose timing counters are broken ([3e6b8a7](https://github.com/axelhamil/lambe/commit/3e6b8a7d590f973f7bc46f4b9e51177194173cce))
* **translation:** keep hidden inline text in place without extra tags ([22030e0](https://github.com/axelhamil/lambe/commit/22030e03e3dfab956b5766805185deb97aeee29b))
* **translation:** keep link-dense translations when groups are lost ([d529cfa](https://github.com/axelhamil/lambe/commit/d529cfa4e7aa5650d9556794f878455f3a5505f5))
* **translation:** keep sound captions out of the model requests ([6fd0cf2](https://github.com/axelhamil/lambe/commit/6fd0cf2a108b639d1f1268184cbc0392c3f20a15))
* **translation:** keep the proximity rank in step with scrolling ([c53da78](https://github.com/axelhamil/lambe/commit/c53da78c61c3d982f2ccd9a2fb54a8e4f078a296))
* **translation:** keep translating after a failed request ([6a3a1a9](https://github.com/axelhamil/lambe/commit/6a3a1a952180148a0a643b389bdbad1ae40b30c7))
* **translation:** keep zod out of the youtube main world ([d6b505b](https://github.com/axelhamil/lambe/commit/d6b505b3ad284d30d3ad868e1327c326dca42dc0))
* **translation:** never apply a reply whose lines do not match ([b583855](https://github.com/axelhamil/lambe/commit/b5838554445555a3fe38e86936aafd8d9bc81165))
* **translation:** put a lost atom back mid text when words have no spaces ([022b042](https://github.com/axelhamil/lambe/commit/022b0423a10367a1aadfc0a07dcff13f2d5ec144))
* **translation:** put a lost footnote back right after the link it follows ([e49d5a4](https://github.com/axelhamil/lambe/commit/e49d5a4a89fdb64341bf0086af19da7d8d457807))
* **translation:** read hidden content once it is revealed ([3916bdf](https://github.com/axelhamil/lambe/commit/3916bdfa0f936c4b10016762f15df2370d781ed9))
* **translation:** read hidden content up front instead of on reveal ([86f585c](https://github.com/axelhamil/lambe/commit/86f585c3c12961519cf84b1b067d07732a2f2d84))
* **translation:** read the youtube brief of the current video only ([f0ea6ae](https://github.com/axelhamil/lambe/commit/f0ea6aeee8b147659b6026d498f0da01138bb21b))
* **translation:** recover a caption track the player failed to load ([b59f29c](https://github.com/axelhamil/lambe/commit/b59f29cae5b3ccc4f02427e61b3ae42867a3e1db))
* **translation:** report a video without captions instead of waiting ([2bec65c](https://github.com/axelhamil/lambe/commit/2bec65c8f31f44b58907936898860c9685b1e21f))
* **translation:** retry a segment that loses one of its only two links ([54dd3e5](https://github.com/axelhamil/lambe/commit/54dd3e57dc7ef4ae82f0dabd78239e93d2f886f0))
* **translation:** scope pump failures and the lead to their own request ([7f5aa97](https://github.com/axelhamil/lambe/commit/7f5aa97a98b3985407932ec59389a24d96f8abf8))
* **translation:** sign caption tracks by content and drop tag rules from caption prompts ([5e996ee](https://github.com/axelhamil/lambe/commit/5e996eefe4c8be333685adc2b9a88c9ca89a2b86))
* **translation:** skip the lone retry when the batch held one segment ([b9132a8](https://github.com/axelhamil/lambe/commit/b9132a84d1f8e60365ca6d784f0d585ff929f15e))
* **translation:** stop an ignored cc restore from swallowing a cc off ([951fd15](https://github.com/axelhamil/lambe/commit/951fd1545ac591157adb50f873c3f6dd76f6f29c))
* **translation:** survive a seek or a scroll during a short outage ([3042555](https://github.com/axelhamil/lambe/commit/3042555a2faef94ce31564c779d8084f5fa6c2c2))
* **translation:** unwrap a group tag the model never closes ([0bbad86](https://github.com/axelhamil/lambe/commit/0bbad86286e3e8d21a7c10da73fb148ff7c5510f))


### Performance

* **extension:** keep the gpu busy and adapt concurrency to the server ([5aec4a2](https://github.com/axelhamil/lambe/commit/5aec4a23c603212c126f14483fdc759874f9716a))
* **extension:** stream segments, cancel stale work and trim first request ([8109019](https://github.com/axelhamil/lambe/commit/8109019fe38d76e15c6d85a8dc8ad620dff88155))
* **translation:** cancel requests whose blocks scrolled out of range ([105e688](https://github.com/axelhamil/lambe/commit/105e688b503ecaa5ee1586348107f8dbe9b7bf41))
* **translation:** hold chrome and next-screen work until visible content ([64e2595](https://github.com/axelhamil/lambe/commit/64e25950c02af8cd5a1660dac35fe95993bb4988))
* **translation:** repair dropped atoms and retry broken groups alone ([37631fa](https://github.com/axelhamil/lambe/commit/37631fae0231790b390c94bdcb173664996c65d8))
* **translation:** run visible fallbacks ahead of next-screen work ([9e0c502](https://github.com/axelhamil/lambe/commit/9e0c502af2ff53dd7af4e9462014c49653784e6d))
* **translation:** send lighter inline markup for each segment ([af45328](https://github.com/axelhamil/lambe/commit/af45328586612c8d1fcd217e9aec62c1ac244369))
* **translation:** send the first screen in parallel from the start ([ebfc521](https://github.com/axelhamil/lambe/commit/ebfc5211744eb2a3513726ae4fb9700f20a032f7))
* **translation:** send the next request once the first one streams ([57a1669](https://github.com/axelhamil/lambe/commit/57a16692fad33828cfd9f4f27815afaff58fb787))
* **translation:** skip citation markup and futile structure retries ([53a5e2d](https://github.com/axelhamil/lambe/commit/53a5e2d1b9cf1fa9d74cab8c9519d39880f97fb5))
* **translation:** translate content before chrome and skip hidden text ([6cae019](https://github.com/axelhamil/lambe/commit/6cae0190397a9f4c4a23a71299002aba2a8d368f))
* **translation:** translate main content before page chrome ([15d99b2](https://github.com/axelhamil/lambe/commit/15d99b26def87e1119f0b005e7edc8ef35717f09))


### Documentation

* add a beginner guide to running a local model ([6aaf46e](https://github.com/axelhamil/lambe/commit/6aaf46e259b26ec0c9fe623288354235ecff4181))
* add design spec, mockup and glyph ([a4eeaee](https://github.com/axelhamil/lambe/commit/a4eeaee88bee3a50acc48fd0f921dc5a631c99d6))
* add plan 3 youtube captions ([6682835](https://github.com/axelhamil/lambe/commit/668283502d9b5ec07f95d74266bc7397e7742976))
* add readme, proof page and release automation ([d50adc7](https://github.com/axelhamil/lambe/commit/d50adc7c0e4bf2ba25dff28512cec16afe1847c5))
* add the lost and shifted lines ticket to the roadmap ([37e6912](https://github.com/axelhamil/lambe/commit/37e6912d41a66ac3c0374e74026f9ce3753bfe9c))
* add the store listing, the promo tile and the bilingual readme ([167ca56](https://github.com/axelhamil/lambe/commit/167ca569f476f843e16af7d43955fd26c65b7be2))
* add the store screenshots ([24536b9](https://github.com/axelhamil/lambe/commit/24536b9517e44ed3580c63ef78aed7e3ca8fea76))
* add the version 2 roadmap, youtube captions first ([34197d8](https://github.com/axelhamil/lambe/commit/34197d8485d30e84c856ea6a2b2f4267748a2c05))
* close the roadmap with a slim down and an optimization pass ([1867c4b](https://github.com/axelhamil/lambe/commit/1867c4b05bdad0f54a6737199bb18bd7a34b80df))
* describe the new store screenshot ([acd0e7d](https://github.com/axelhamil/lambe/commit/acd0e7d2bfbd8bc5f8bce417fe276dcff0c4bfb5))
* mark plan 1 merged and plan 3 next in the roadmap ([745a045](https://github.com/axelhamil/lambe/commit/745a045478a1459fdfce8ef2b247e1a2d4949771))
* mark plan 2 as shipped in the roadmap ([f9d71c7](https://github.com/axelhamil/lambe/commit/f9d71c7675f126f9b66f05c53b3ca913f735d366))
* mark plan 3 merged in the roadmap ([4965ade](https://github.com/axelhamil/lambe/commit/4965adeb46762d443bea4c78364ebe1b7992b458))
* match the local model guide to the settings labels ([6dfda51](https://github.com/axelhamil/lambe/commit/6dfda51a965132f8d69e43e586e40736d632bd90))
* plan settings, providers, fr/en and store readiness ([6d7e7ab](https://github.com/axelhamil/lambe/commit/6d7e7abe00ab63a1bc0956a12a06962f9b2542e7))
* plan the ollama against llama-swap measure ([34d7f4f](https://github.com/axelhamil/lambe/commit/34d7f4faaf9e6906bcba7120e5d6011e2f9247c3))
* record the youtube captions proof ([5a62861](https://github.com/axelhamil/lambe/commit/5a628613bc9bd653eec7295532655bad554fd985))
* **roadmap:** mark the first release as delivered ([36338c8](https://github.com/axelhamil/lambe/commit/36338c8599729213c5831aa8c0a1ad565a443edd))
* **roadmap:** plan to give the model memory back ([02b25fa](https://github.com/axelhamil/lambe/commit/02b25fa33159bfe871e71ee0d28b84c53e21b2d5))
* **roadmap:** record the measured caption speed ([0052d73](https://github.com/axelhamil/lambe/commit/0052d73e028692d2e14d788a8f99c1c469b4a844))
* **roadmap:** stay on ollama after measuring llama.cpp ([916c32f](https://github.com/axelhamil/lambe/commit/916c32fea577e7ac6ac18314cc3f9328681e09bb))
* say youtube is on by default and date the frame measurements ([63b910e](https://github.com/axelhamil/lambe/commit/63b910e845403e0335b74ba1c17d855100ad96b6))
* state the 10 minute keep alive and the concurrency it drives ([a4de53a](https://github.com/axelhamil/lambe/commit/a4de53aec6b93e1c4492630d4a4ea89970b72edf))
* **store:** show the connection result and the access notice in the shots ([6e2fab1](https://github.com/axelhamil/lambe/commit/6e2fab1e60f6cdc1167a9682aa61f7f73217133b))
