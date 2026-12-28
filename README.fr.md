<p align="center">
  <img src="assets/lambe-icon.svg" alt="Lambë : le tengwa lambe, un trait courbe argent clair de lune sur un carré arrondi bleu nuit" width="96">
</p>

<h1 align="center">Lambë</h1>

<p align="center">Une extension Chrome libre et gratuite qui traduit sur place les pages web et les sous-titres YouTube, avec un modèle qui tourne sur votre ordinateur.</p>

<p align="center"><a href="README.md">English</a></p>

<p align="center">
  <a href="https://github.com/axelhamil/lambe/actions/workflows/ci.yml"><img alt="ci" src="https://img.shields.io/github/actions/workflow/status/axelhamil/lambe/ci.yml?branch=develop&style=flat-square&label=ci"></a>
  <a href="https://github.com/axelhamil/lambe/releases"><img alt="dernière release" src="https://img.shields.io/github/v/release/axelhamil/lambe?include_prereleases&sort=semver&style=flat-square&color=4A6FC4&label=release"></a>
  <img alt="Chrome 130 ou plus récent" src="https://img.shields.io/badge/Chrome-130%2B-1D2740?style=flat-square">
  <a href="LICENSE"><img alt="licence MIT" src="https://img.shields.io/badge/licence-MIT-4A6FC4?style=flat-square"></a>
</p>

<p align="center">
  <img src="docs/store/assets/screenshot-1-1280x800.png" alt="Une vidéo en français dont Lambë traduit les sous-titres en anglais, avec sa transcription en anglais à côté du lecteur ; le bouton Lambë est allumé dans les commandes du lecteur" width="100%">
</p>

<p align="center"><sub>Démonstration : la vraie extension sur des pages locales créées pour l'occasion, avec des traductions préparées. Les autres captures sont faites de la même façon, avec l'interface en anglais.</sub></p>

## Ce qu'elle fait

- **Pages web.** Appuyez sur `Alt+L`, ou cliquez sur la pastille au bord de la page. Le texte est traduit sur place, en commençant par ce que vous voyez. Le code reste tel quel, seuls ses commentaires mis en couleur sont traduits. Recommencez pour retrouver l'original.
- **Vue bilingue.** Gardez l'original au-dessus de chaque paragraphe traduit.
- **Sous-titres YouTube.** Un bouton dans le lecteur, sur les vidéos, les Shorts et les lecteurs intégrés, avec une transcription où chercher et à enregistrer en SRT ou VTT.
- **Une sélection.** Un clic droit dessus, ou `Alt+Maj+L`, montre sa traduction dans une petite carte.
- **Ce que vous écrivez.** Le curseur dans un champ de texte, `Alt+Maj+L` remplace votre texte par sa traduction. `Ctrl+Z` le rend.
- **Glossaire.** Choisissez les termes à garder, ou à traduire toujours de la même façon, partout ou sur un seul site.

| | |
|---|---|
| <img src="docs/store/assets/screenshot-2-1280x800.png" alt="Un article sur les marées en vue bilingue : chaque titre et paragraphe français, estompé, se trouve au-dessus de sa traduction en anglais ; le code est inchangé"> | <img src="docs/store/assets/screenshot-3-1280x800.png" alt="Le panneau de la pastille sur l'article traduit : langue de la page, langue de traduction, 3 vues (traduction, bilingue, original), mode Rapide ou Qualité, toujours traduire ce site, masquer la pastille, réglages"> |
| **Vue bilingue** : l'original au-dessus de sa traduction. | **Panneau** : un clic droit sur la pastille pour la langue, la vue et le mode. |

Le [guide d'utilisation](docs/usage.fr.md) décrit chaque geste, touche et réglage. L'interface existe en français et en anglais.

## Installer

Il vous faut Chrome 130 ou plus récent, ou un navigateur de même base comme Brave, et [Ollama](https://ollama.com) pour faire tourner le modèle.

### 1. L'extension

1. Ouvrez la [dernière release](https://github.com/axelhamil/lambe/releases/latest) et téléchargez le fichier qui finit par `-chrome.zip`.
2. Décompressez-le dans un dossier que vous garderez : Chrome y lit l'extension.
3. Ouvrez `chrome://extensions`, activez le **mode développeur**, cliquez sur **Charger l'extension non empaquetée** et choisissez ce dossier.
4. Les réglages s'ouvrent. Cliquez sur **Accepter et activer la traduction**, puis laissez Chrome donner accès aux sites que vous visitez, pour la pastille et les sous-titres YouTube. Si vous refusez, l'icône de la barre d'outils et `Alt+L` marchent quand même.

Pour mettre à jour, remplacez le contenu du dossier par celui du nouveau zip, puis cliquez sur l'icône d'actualisation de Lambë dans `chrome://extensions`.

### 2. Le modèle

[Installez Ollama](docs/local-ai.fr.md#1-installer-ollama), puis téléchargez le modèle adapté à votre ordinateur :

| Votre ordinateur | Modèle | Taille |
| --- | --- | --- |
| Carte graphique avec 12 Go de mémoire, ou Mac Apple Silicon avec 16 Go | `ollama pull translategemma:12b` (par défaut) | 8,1 Go |
| Plus modeste, à partir de 8 Go de RAM | `ollama pull translategemma:4b`, puis le mode **Rapide** dans **Fournisseur** et **Enregistrer le fournisseur** | 3,3 Go |

Le petit modèle est plus rapide et [moins juste](docs/usage.fr.md#rapide-ou-qualité). Sans carte graphique, il faut attendre sur les longues pages.

### 3. Les relier

Ollama refuse les extensions qu'il ne connaît pas. Dans les réglages **Fournisseur**, cliquez sur **Tester la connexion** : le résultat montre les étapes pour votre système, avec les commandes à copier. Suivez-les, testez à nouveau, puis ouvrez une page et appuyez sur `Alt+L`.

Le [guide de l'IA locale](docs/local-ai.fr.md) explique chaque étape, pour un premier modèle local.

Lambë marche aussi avec tout serveur compatible OpenAI, comme LM Studio, llama.cpp, vLLM ou une API hébergée : voir les [fournisseurs](docs/usage.fr.md#fournisseurs).

## Confidentialité

- Le texte des pages et les sous-titres vont au fournisseur que vous configurez, et nulle part ailleurs. Avec Ollama sur votre ordinateur, ils y restent.
- Rien n'est envoyé avant votre accord, et ce que vous écrivez n'est lu que si vous appuyez sur le raccourci.
- Aucun compte, aucune statistique d'usage, aucun code distant. Rien ne va au développeur.

Les [règles de confidentialité](docs/privacy-policy.md#français) listent chaque donnée, et le guide d'utilisation explique les [autorisations](docs/usage.fr.md#autorisations).

## Bon à savoir

- Lambë est en `0.x` : son comportement peut encore changer d'une release à l'autre.
- Le modèle fait des erreurs, et sa vitesse dépend de votre ordinateur. Le guide donne les [chiffres mesurés](docs/usage.fr.md#rapide-ou-qualité) et les [limites](docs/usage.fr.md#limites).
- Les PDF, le texte des images, les vidéos en direct et celles sans sous-titres ne sont pas traduits.

Quelque chose ne marche pas ? Voyez le [guide de l'IA locale](docs/local-ai.fr.md#en-cas-de-problème) pour le modèle et le [guide d'utilisation](docs/usage.fr.md#il-manque-quelque-chose) pour le reste, ou [ouvrez une issue](https://github.com/axelhamil/lambe/issues).

## Développement

Il vous faut Node 24.22.1 ou plus récent, pnpm 12 et Bun 1.4.4.

```sh
pnpm install
pnpm --filter @lambe/extension build   # puis chargez apps/extension/.output/chrome-mv3
pnpm verify                            # lint, types, tests, frontières
```

La [page d'architecture](docs/architecture.md) montre comment le code est organisé, le [guide de développement](docs/development.md) donne les commandes et la version du store (les 2 en anglais), et [docs/README.md](docs/README.md) liste toutes les pages. Issues et pull requests sont les bienvenues en français ou en anglais : lisez d'abord [CONTRIBUTING.md](CONTRIBUTING.md), et signalez une faille selon [SECURITY.md](SECURITY.md).

## Licence

[MIT](LICENSE).

<sub>Lambë signifie « langue » en quenya ; le glyphe de la pastille est le tengwa du même nom.</sub>
