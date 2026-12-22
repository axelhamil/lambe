<p align="center">
  <img src="assets/lambe-icon.svg" alt="Lambë : le tengwa lambe, un trait courbe argent clair de lune sur un carré arrondi bleu nuit" width="96">
</p>

<h1 align="center">Lambë</h1>

<p align="center">Une extension Chrome libre et gratuite qui traduit sur place les pages web et les sous-titres YouTube, pour celles et ceux qui veulent confier ce travail à un modèle sur leur ordinateur.</p>

<p align="center"><a href="README.md">English</a></p>

<p align="center">
  <a href="https://github.com/axelhamil/lambe/actions/workflows/ci.yml"><img alt="ci" src="https://img.shields.io/github/actions/workflow/status/axelhamil/lambe/ci.yml?branch=develop&style=flat-square&label=ci"></a>
  <a href="https://github.com/axelhamil/lambe/releases"><img alt="dernière release" src="https://img.shields.io/github/v/release/axelhamil/lambe?include_prereleases&sort=semver&style=flat-square&color=4A6FC4&label=release"></a>
  <img alt="Chrome 130 ou plus récent" src="https://img.shields.io/badge/Chrome-130%2B-1D2740?style=flat-square">
  <a href="LICENSE"><img alt="licence MIT" src="https://img.shields.io/badge/licence-MIT-4A6FC4?style=flat-square"></a>
</p>

<p align="center">
  <img src="docs/store/assets/screenshot-1-1280x800.png" alt="Une vidéo en français dont Lambë traduit les sous-titres en anglais, avec sa transcription en anglais à côté du lecteur ; le bouton Lambë est allumé dans les commandes du lecteur" width="100%">
</p>

<p align="center"><sub>Démonstration : la vraie extension sur une page locale qui imite le lecteur, avec des traductions préparées. Les autres captures sont faites de la même façon, avec l'interface en anglais.</sub></p>

> [!NOTE]
> Lambë est en `0.x` : son comportement peut encore changer d'une release à l'autre. Elle n'est pas sur le Chrome Web Store : on l'[installe depuis un zip](#installer).

## Ce qu'elle fait

### Sous-titres YouTube

Lambë ajoute un bouton au lecteur, à gauche de celui des sous-titres. Un clic affiche les sous-titres dans votre langue ; un autre rétablit ceux d'origine.

- **Des phrases entières.** Les sous-titres d'une même phrase sont traduits ensemble, puis répartis sur 2 lignes au plus.
- **En avance sur la vidéo.** Seule la minute qui suit est traduite. Si une ligne est en retard, l'originale s'affiche à sa place.
- **À votre goût.** Un clic droit sur le bouton règle la taille du texte et le fond. Glissez les sous-titres où vous voulez.
- **Transcription.** Lisez toute la vidéo à côté du lecteur, cherchez dedans, cliquez sur une phrase pour y aller, et enregistrez-la en SRT ou VTT.
- **Les Shorts et les lecteurs intégrés aussi.** Les vidéos en direct ne sont pas prises en charge.
- **Phrase par phrase.** `P` revient à la phrase précédente, `R` la rejoue, `N` passe à la suivante.
- **Automatiques.** Ils peuvent démarrer traduits sur toutes les vidéos, ou sur les chaînes de votre choix. Désactivé par défaut.

### Pages web

Appuyez sur `Alt+L`, ou cliquez sur l'icône de la barre d'outils ou sur la pastille. La partie visible est traduite d'abord, puis ce que vous faites défiler. Recommencez pour retrouver aussitôt l'original.

Pour traduire un seul paragraphe, choisissez une touche dans les réglages, puis maintenez-la sur le texte. Désactivé par défaut.

Pour traduire une sélection, faites un clic droit dessus ou appuyez sur `Alt+Maj+L` : une petite carte montre la traduction, à copier ou à mettre à la place du texte dans un champ. Le curseur dans un champ et sans rien sélectionner, le même raccourci remplace tout ce que vous avez écrit par sa traduction, et `Ctrl+Z` le rend.

<img src="docs/store/assets/screenshot-2-1280x800.png" alt="Un article sur les marées traduit du français vers l'anglais, son bloc de code inchangé, avec la pastille cerclée sur le bord droit" width="100%">

Ce que vous venez lire passe d'abord. Sur GitHub, le README, les descriptions et les commentaires sont traduits, et la navigation du dépôt est laissée telle quelle. Sur Wikipédia, l'article passe avant les menus. Stack Overflow, Reddit, Hacker News, MDN et npm ont aussi leurs règles, et partout ailleurs le texte principal passe en premier.

Le code reste tel quel, et le modèle a pour consigne de garder des termes comme `pull request` tels que les professionnels les écrivent.

### La pastille

La pastille est une petite commande ronde au bord de la page. Sa forme dit où en est la page :

| La pastille montre | Signification |
| --- | --- |
| Un disque pâle | Page d'origine |
| Un arc qui grandit | Traduction en cours |
| Un anneau plein | Page traduite |
| Un anneau en tirets | Traduite en partie : le panneau permet de réessayer les passages manquants |
| Un point d'exclamation | Échec : cliquez pour savoir quoi faire |
| Un glyphe barré | Modèle indisponible : cliquez pour savoir quoi faire |

Glissez-la le long du bord gauche ou droit, ou déplacez-la avec les flèches du clavier. Un double clic traduit la page de nouveau. Un clic droit ouvre son [panneau](docs/usage.fr.md#le-panneau-de-la-pastille) : les langues, la traduction ou l'original, le mode Rapide ou Qualité, ce site, et la dernière erreur avec la marche à suivre.

<img src="docs/store/assets/screenshot-3-1280x800.png" alt="Le panneau de la pastille sur un article en français : la langue de la page, celle de la traduction, la traduction ou l'original, le mode Rapide ou Qualité, toujours traduire ce site, masquer la pastille ici, ouvrir les réglages" width="100%">

### Réglages

Choisissez le modèle, votre langue, une règle par site, le style des sous-titres, le raccourci et les consignes que suit le modèle. L'interface existe en français et en anglais.

| | |
|---|---|
| <img src="docs/store/assets/screenshot-4-1280x800.png" alt="Les réglages du fournisseur : Ollama sur localhost, un test de connexion réussi et le modèle translategemma:12b"> | <img src="docs/store/assets/screenshot-5-1280x800.png" alt="Les réglages des sites : la pastille partout, ses 6 états et les règles de 2 sites d'exemple"> |
| **Fournisseur** : le serveur, un test de connexion, le modèle. | **Sites** : la pastille, ses états et une règle par site. |

Chaque geste, touche et réglage est décrit dans le [guide d'utilisation](docs/usage.fr.md).

## Installer

Il vous faut Chrome 130 ou plus récent, ou un navigateur Chromium de même base comme Brave.

1. Ouvrez la [dernière release](https://github.com/axelhamil/lambe/releases/latest) et téléchargez le fichier qui finit par `-chrome.zip`.
2. Décompressez-le dans un dossier que vous garderez : Chrome y lit l'extension.
3. Ouvrez `chrome://extensions` et activez le **mode développeur**.
4. Cliquez sur **Charger l'extension non empaquetée** et choisissez le dossier décompressé.
5. Les réglages s'ouvrent. Cliquez sur **Accepter et activer la traduction**, puis laissez Chrome donner accès aux sites que vous visitez, pour la pastille et YouTube. Si vous refusez, l'icône de la barre d'outils et `Alt+L` marchent quand même.

Pour mettre à jour, remplacez le contenu du dossier par celui du nouveau zip, puis cliquez sur l'icône d'actualisation de Lambë dans `chrome://extensions`.

## Démarrer avec Ollama

[Ollama](https://ollama.com) fait tourner le modèle sur votre ordinateur. Le [guide de l'IA locale](docs/local-ai.fr.md) détaille chaque système pas à pas, et le modèle adapté à votre matériel.

1. Installez Ollama, puis téléchargez le modèle par défaut (8,1 Go) :

   ```sh
   ollama pull translategemma:12b
   ```

   Avec 8 Go de mémoire, prenez `translategemma:4b` (3,3 Go) et choisissez le mode **Rapide** dans **Fournisseur** : presque 2 fois plus rapide, [moins juste](docs/usage.fr.md#rapide-ou-qualité).

2. Autorisez Lambë dans Ollama, qui refuse les extensions qu'il ne connaît pas. Sous Linux, lancez `sudo systemctl edit ollama` et ajoutez :

   ```ini
   [Service]
   Environment="OLLAMA_ORIGINS=chrome-extension://dccgcoohbalgmgkflpndagoallbcgnch"
   ```

   Lancez ensuite `sudo systemctl restart ollama`. Pour Windows et macOS, voir l'[étape 3 du guide](docs/local-ai.fr.md#3-autoriser-lambë-à-parler-à-ollama).

3. Dans les réglages **Fournisseur**, cliquez sur **Tester la connexion**. S'il manque quelque chose, le résultat dit quoi faire.
4. Ouvrez une page et appuyez sur `Alt+L`.

Lambë marche aussi avec tout serveur compatible OpenAI, comme LM Studio, llama.cpp, vLLM ou une API hébergée : voir les [fournisseurs](docs/usage.fr.md#fournisseurs).

## Confidentialité

- Le texte des pages et les sous-titres vont au fournisseur que vous configurez, et nulle part ailleurs. Avec Ollama sur votre ordinateur, ils y restent.
- Rien n'est envoyé avant votre accord, que vous pouvez retirer à tout moment.
- Aucun compte, aucune statistique d'usage, aucun code distant. Rien ne va au développeur.

Les [règles de confidentialité](docs/privacy-policy.md#français) listent chaque donnée. Le [guide d'utilisation](docs/usage.fr.md#autorisations) explique les autorisations.

## Limites

- **Sous-titres automatiques.** Sans ponctuation, rien n'y marque clairement la fin des phrases. Une traduction peut alors déborder sur la ligne suivante ou sonner faux.
- **Vitesse de lecture.** Certains sous-titres traduits restent trop rapides pour une lecture confortable : 28 à 32 % dépassaient 17 caractères par seconde sur 4 pistes de test, avec `translategemma:12b`.
- **Mémoire.** Le modèle par défaut demande de la mémoire vidéo : 10,3 Go mesurés avec 4 requêtes en parallèle sur une RTX 5070 Ti. S'il n'y tient pas, la traduction est plus lente.
- **La vitesse dépend de votre machine.** Sur cette même carte, 120 blocs ont pris 10,4 s et le premier 0,52 s (médiane de 3 passages).
- **Des erreurs.** Le modèle peut se tromper de mot ou de genre. Sur notre jeu de 72 segments, 62 termes techniques sur 66 sont sortis comme attendu.
- **Hors de portée.** Les pages du navigateur et le Chrome Web Store sont fermés aux extensions. Les PDF, le texte des images et les vidéos sans sous-titres ne sont pas traduits.

## Dépannage

| Ce que vous voyez | Que faire |
| --- | --- |
| Le serveur de modèles ne répond pas | Démarrez Ollama, puis réessayez |
| Ollama refuse les requêtes de Lambë | Réglez `OLLAMA_ORIGINS` comme ci-dessus, puis redémarrez Ollama |
| La traduction est lente | Lancez `ollama ps` : sans `100% GPU`, le modèle ne tient pas ; essayez `translategemma:4b` |
| Pas de pastille sur la page | Activez-la dans **Sites**, et vérifiez que le site ne la masque pas |
| Pas de bouton dans le lecteur YouTube | Activez les sous-titres dans **YouTube**, accordez l'accès, puis rechargez la vidéo |

D'autres cas sont dans le [guide de l'IA locale](docs/local-ai.fr.md#en-cas-de-problème). Pour le reste, [ouvrez une issue](https://github.com/axelhamil/lambe/issues).

## Développement

Il vous faut Node 24.22.1 ou plus récent, pnpm 12 et Bun 1.4.4.

```sh
pnpm install
pnpm --filter @lambe/extension build   # puis chargez apps/extension/.output/chrome-mv3
pnpm verify                            # lint, types, tests, frontières
```

Commandes, architecture et version du store sont dans le [guide de développement](docs/development.md) (en anglais), et [docs/README.md](docs/README.md) liste toutes les pages. Issues et pull requests sont les bienvenues en français ou en anglais : lisez d'abord [CONTRIBUTING.md](CONTRIBUTING.md), et signalez une faille selon [SECURITY.md](SECURITY.md).

## Licence

[MIT](LICENSE).

<sub>Lambë signifie « langue » en quenya ; le glyphe de la pastille est le tengwa du même nom.</sub>
