# Utiliser Lambë

[English](usage.md)

Chaque geste, touche et réglage, et ce qui se passe derrière. Pour installer Lambë, commencez par le [README](../README.fr.md#installer) ; pour un premier modèle local, lisez le [guide de l'IA locale](local-ai.fr.md).

## Sous-titres YouTube

YouTube est activé par défaut : Chrome demande l'accès aux sites, `https://www.youtube.com/*` et `https://www.youtube-nocookie.com/*` compris, quand vous acceptez sur l'écran d'accueil, ou plus tard depuis le réglage YouTube. Sur une page de vidéo, Lambë ajoute alors un bouton aux commandes du lecteur, à gauche du bouton des sous-titres. Un clic affiche les sous-titres traduits dans la langue cible, avec le style de ceux de YouTube ; les sous-titres natifs sont masqués, et activés s'ils étaient coupés. Un nouveau clic rétablit les sous-titres natifs tels que vous les aviez, sans requête ; encore un et la traduction revient, sans requête non plus. Couper les sous-titres dans le lecteur coupe aussi Lambë. Lambë lit la piste que le lecteur charge lui-même et ne demande au modèle que quelques phrases d'avance sur la tête de lecture : l'avance rapide et la navigation dans YouTube marchent sans rechargement. Une piste déjà dans la langue cible s'affiche telle quelle, sans requête.

Les Shorts et les lecteurs YouTube intégrés à d'autres sites marchent de la même façon, avec le bouton en haut à droite du lecteur. Il apparaît une fois la lecture lancée. Sur les Shorts, le suivant prend le relais tout seul et rien du précédent ne reste. Un site peut intégrer ses vidéos depuis `www.youtube-nocookie.com` : si vous aviez activé YouTube avant que Lambë demande cette adresse, les réglages YouTube proposent de l'**Autoriser**, et tout le reste marche sans elle.

Les vidéos en direct ne sont pas traduites : le bouton le dit et ne demande rien au modèle. Une fois le direct terminé et ses sous-titres publiés, il marche comme sur toute autre vidéo.

Tant qu'une ligne attend sa traduction, la ligne d'origine s'affiche à sa place. Si quelque chose arrête la traduction, un message en haut du lecteur dit quoi faire, avec un bouton pour réessayer ou ouvrir les réglages.

Un clic droit sur le bouton, ou la flèche à côté, règle la taille du texte et le fond des sous-titres. Le choix se voit aussitôt, est retenu et s'applique à tous les onglets ouverts.

Le même panneau peut démarrer les sous-titres traduits automatiquement, ce qui est désactivé par défaut : **Toujours**, ou seulement pour **Cette chaîne**. Ils démarrent dès que la vidéo joue et que la publicité éventuelle est finie, et seulement si ses sous-titres d'origine sont dans une autre langue que la vôtre. Coupez-les sur une vidéo : ils restent coupés pour elle, et la suivante suit votre choix. Les réglages YouTube listent les chaînes, où vous pouvez les retirer.

Faites glisser les sous-titres où vous voulez dans le lecteur : leur place est retenue en proportion du lecteur, donc valable en vue normale, en mode cinéma et en plein écran, et ils s'écartent toujours des commandes. Un double clic les remet à leur place d'origine. Le même panneau les déplace avec les flèches du clavier et propose **Rétablir** dès qu'ils ont bougé.

Quand les sous-titres traduits sont affichés, trois touches avancent ou reculent d'une phrase entière, dans la page comme en plein écran : `P` pour la précédente, `R` pour rejouer la dernière phrase dite, `N` pour la suivante. La vidéo continue, ou reste en pause. `Maj+P` et `Maj+N`, propres à YouTube, changent toujours de vidéo.

Le même panneau ouvre la **Transcription** de la vidéo : chaque phrase avec sa minute, à côté de la vidéo, dans le lecteur en mode cinéma et en plein écran, ou dessous dans une fenêtre étroite. Les Shorts et les petits lecteurs intégrés n'ont pas la place : le panneau ne la propose pas ; un lecteur intégré la propose à partir de 1000 pixels de large et en plein écran. La phrase dite est éclairée et suivie ; faites défiler pour lire ailleurs et la liste ne bouge plus, jusqu'à **Revenir à la phrase en cours**. Un clic sur une phrase y emmène la vidéo. La recherche ignore les accents et les majuscules. Depuis le champ de recherche, `↓` entre dans la liste, les flèches, `Page préc.`, `Page suiv.`, `Début` et `Fin` s'y déplacent, `Entrée` va à la phrase et `Échap` ferme.

Une phrase pas encore traduite s'affiche dans sa langue, estompée, avec un trait pointillé. Ouvrir la transcription ne demande rien de plus au modèle : c'est **Traduire toute la vidéo** qui le fait, avec sa progression et un arrêt qui garde ce qui est fait. Les phrases proches de la lecture passent toujours en premier.

**SRT** et **VTT**, au pied de la transcription, téléchargent les sous-titres traduits dans un fichier que VLC ouvre, avec les temps et les retours à la ligne vus à l'écran. Le fichier porte le nom de la vidéo. S'il reste des phrases dans la langue d'origine, Lambë dit combien et propose de les traduire d'abord ; une fois terminé, appuyez de nouveau sur le bouton.

## Pages

- Icône de la barre d'outils ou `Alt+L` : traduit la page courante, puis bascule entre la traduction et l'original.
- Clic sur la pastille : traduit la partie visible de la page, puis ce que vous faites défiler. Un texte que la page change ensuite est retraduit dès qu'il se stabilise ; un texte qui change sans arrêt, comme une horloge, reste dans la langue d'origine.
- Nouveau clic : retour à l'original, depuis la mémoire, sans requête. Encore un : la traduction revient, sans requête.
- Double clic : traduit de nouveau en ignorant le cache, qui est réécrit.
- Un seul paragraphe : choisissez une touche dans **Raccourci** (`Ctrl`, `Maj` ou `Alt` ; désactivé par défaut), pointez un paragraphe et maintenez la touche une demi-seconde. Maintenez-la de nouveau pour retrouver l'original ou, sur une page traduite, pour revoir un seul original. Une pression brève, un raccourci qui utilise la touche et la saisie ne font rien. Cela marche là où la pastille s'affiche, et dans un onglet où vous avez déjà utilisé Lambë.

Chaque passage s'affiche dès que le modèle a fini sa ligne, sans attendre les autres. Un long paragraphe sans lien ni mise en forme se remplit pendant que le modèle l'écrit : la traduction remplace l'original depuis le début, mot après mot. Si la requête s'arrête en route, l'original revient. Si votre système demande de réduire les animations, et dans les parties d'une page qu'un lecteur d'écran annonce de lui-même, les passages ne s'affichent qu'entiers.

Le titre de l'onglet, les indications dans les champs vides et le libellé des boutons de formulaire à l'ancienne (`<input>`) sont traduits aussi, après le texte de la page, et reviennent exactement avec l'original. Ce que vous tapez n'est jamais lu pour cela, ni modifié : seul [le raccourci](#ce-que-vous-écrivez) le fait. Le code reste tel quel, mais les commentaires d'un bloc de code mis en couleur sont traduits. Un bouton dont le formulaire envoie le libellé au site reste dans la langue d'origine : le site reçoit ce qu'il attend. Si le site change son titre ou une indication, son nouveau texte l'emporte et est traduit à son tour ; s'il réécrit sans cesse son propre texte, Lambë n'y touche plus. Sur GitHub, le titre de l'onglet et les champs de recherche restent dans la langue d'origine, comme le reste de sa navigation.

### La vue bilingue

<img src="store/assets/screenshot-2-1280x800.png" alt="Un article français en vue bilingue : chaque titre et paragraphe, estompé, se trouve au-dessus de sa traduction en anglais" width="100%">

Désactivée par défaut. Choisissez **Bilingue** dans le [panneau de la pastille](#le-panneau-de-la-pastille), ou activez-la dans les réglages **Traduction** : l'original se place alors au-dessus de sa traduction, un peu estompé, pour chaque paragraphe, titre, élément de liste et citation du texte principal. Les liens fonctionnent dans les deux. Les menus, boutons, libellés, cellules de tableau et colonnes étroites montrent la traduction seule, pour ne pas casser la mise en page.

Le choix est gardé pour toutes les pages. La pastille, l'icône de la barre d'outils et `Alt+L` basculent alors entre cette vue et l'original, qui revient exactement. Passer d'une vue à l'autre ne demande rien au modèle. YouTube ne la propose pas, ni pour ses pages ni pour ses sous-titres.

Les grandes images, les vidéos et les contenus intégrés ne sont pas répétés dans la copie de l'original, et un bouton placé dans un paragraphe n'y est que du texte.

### Le glossaire

<img src="store/assets/screenshot-5-1280x800.png" alt="Les réglages Traduction : la vue bilingue activée, et un glossaire de 4 termes, 3 pour un site et 1 gardé tel quel partout" width="100%">

Vide par défaut. Dans les réglages **Traduction**, ajoutez un terme et la traduction voulue, ou laissez-la vide pour le garder tel quel. Une traduction vaut pour la langue cible choisie au moment de l'ajout, indiquée dans la liste : un terme peut donc en avoir une par langue, et un terme gardé tel quel vaut pour toutes. Il vaut pour tous les sites, ou pour un seul et ses sous-domaines ; un terme propre à un site l'emporte sur le même terme pour tous les sites. Pour changer une traduction, ajoutez de nouveau le terme.

Lambë reconnaît un terme sans tenir compte des majuscules, au singulier comme au pluriel en « s », et n'envoie au modèle que ceux que contient le texte à traduire. Quand vous changez le glossaire, une page déjà traduite se met à jour : seuls les passages qui contiennent le terme sont redemandés, le reste vient du cache. Les sous-titres YouTube le suivent aussi, mais pour une vidéo déjà ouverte, rechargez la page. C'est le modèle qui l'applique, il peut donc encore manquer un terme de temps en temps.

### Une sélection

Sélectionnez des mots, une phrase ou plusieurs paragraphes, puis faites un clic droit et choisissez **Traduire la sélection avec Lambë**, ou appuyez sur `Alt+Maj+L`. Une petite carte s'ouvre près du texte avec la traduction et un bouton pour la copier. Dans un champ de texte modifiable, **Remplacer** écrit la traduction à la place de la sélection, et `Ctrl+Z` l'annule. `Échap` ou un clic ailleurs ferme la carte. Aucun bouton ne surgit de lui-même quand vous sélectionnez du texte, et les champs de mot de passe ou de paiement ne sont jamais lus.

### Ce que vous écrivez

Le curseur dans un champ de texte et sans rien sélectionner, `Alt+Maj+L` traduit tout le champ et met la traduction à la place de votre texte. `Ctrl+Z` rend votre texte. Une petite carte montre que le travail est en cours ; `Échap` annule. Rien de ce que vous écrivez n'est lu ni envoyé avant l'appui sur le raccourci.

- **Langue** : celle de la page. Si votre texte est déjà dans cette langue, ou si le site est seulement affiché dans votre langue autour de textes étrangers, Lambë suit le texte de la page, puis votre langue cible. Un texte trop court pour être reconnu est considéré comme écrit dans votre langue cible. La même règle vaut pour une sélection dans un champ, et un mot trop court pour être reconnu y prend la langue du texte qui l'entoure.
- **Gardés tels quels** : les sauts de ligne, les marques de liste et de citation, le code entre accents graves, les liens, les adresses, les `@mentions` et les codes `:emoji:`.
- **Jamais écrasé** : si vous continuez d'écrire, ou si la traduction dépasse la longueur permise par le champ, votre texte reste et la carte propose de copier la traduction. Si vous passez à un autre champ, la carte attend que vous appuyiez sur **Remplacer**.
- **Éditeurs avec mise en forme** : quand le texte contient des liens, des mentions, des listes, du gras ou une autre mise en forme qu'un remplacement ferait perdre, la carte propose seulement de copier.
- **Exclus** : les champs de mot de passe, de code à usage unique et de paiement, les champs d'e-mail, de téléphone ou d'adresse web, les éditeurs de code comme Monaco, et les champs placés dans un cadre.

### Ce qui passe en premier

Le texte principal à l'écran est traduit d'abord et seul, puis celui de l'écran suivant, puis les autres passages, et les menus en dernier. Lambë trouve seul le texte principal de n'importe quelle page, et connaît mieux quelques sites :

- **GitHub** : d'abord le README, les descriptions, les commentaires, les versions publiées, les pages de wiki et les titres. La navigation, la liste des fichiers, les diffs, les étiquettes, les branches et les noms d'utilisateurs restent dans la langue d'origine.
- **Wikipédia** et les autres sites MediaWiki : d'abord le corps de l'article ; les menus, encadrés, références et catégories en dernier.
- **Stack Overflow** et Stack Exchange, **Reddit**, **Hacker News**, **MDN** et **npm** : d'abord la question, la publication, les commentaires ou la référence.

Un texte court part avec le titre de sa section et la phrase qui le précède, pour qu'un mot ambigu prenne le bon sens : « bow » ne veut pas dire la même chose sous « Archery » et sous « Parts of a ship ». Un passage d'au moins 40 caractères dans une autre langue que la page, ou plus court si la page l'indique, est envoyé avec sa propre langue.

Un texte laissé exprès dans la langue d'origine ne compte pas comme manquant. **Traduire aussi les menus**, dans le [panneau de la pastille](#le-panneau-de-la-pastille), le traduit pour la page courante.

Une requête qui échoue pour une raison passagère est retentée, et la page continue. S'il reste des passages sans traduction, la pastille montre un anneau en tirets et son panneau permet de les réessayer.

## La pastille

Sa forme dit où en est la page :

| La pastille montre | Signification |
| --- | --- |
| Un disque pâle | Page d'origine |
| Un arc qui grandit | Traduction en cours |
| Un anneau plein | Page traduite |
| Un anneau en tirets | Traduite en partie : le panneau permet de réessayer les passages manquants |
| Un point d'exclamation | Échec : cliquez pour savoir quoi faire |
| Un glyphe barré | Modèle indisponible : cliquez pour savoir quoi faire |

- Glissez-la à la hauteur voulue sur le bord gauche ou droit. Sa place est retenue et commune à toutes les pages.
- Au clavier : `Tab` pour l'atteindre, `Entrée` pour traduire, les flèches haut et bas pour la déplacer, gauche et droite pour changer de bord.
- Un clic droit, ou la touche menu quand elle a le focus, ouvre [son panneau](#le-panneau-de-la-pastille).
- Quand elle montre un point d'exclamation ou un glyphe barré, un clic ouvre une note avec la cause et la marche à suivre. Un second clic la ferme.
- Elle se cache pendant une vidéo en plein écran.
- Une fois masquée sur un site, l'icône de la barre d'outils et le raccourci y traduisent toujours. Rétablissez-la dans **Sites**.

### Le panneau de la pastille

<img src="store/assets/screenshot-3-1280x800.png" alt="Le panneau de la pastille, ouvert à côté d'un article traduit, avec ses 3 vues : traduction, bilingue et original" width="100%">

Ce que vous changez le plus souvent, sans quitter la page. Traduire n'en a jamais besoin : un clic sur la pastille, l'icône de la barre d'outils et `Alt+L` traduisent toujours tout de suite.

- **Langue de la page** : celle que la page déclare, sinon celle que le navigateur reconnaît dans ses titres. Rien n'est demandé au modèle.
- **Traduire en** : votre langue cible, l'anglais, le français et celles que vous utilisez le plus. Un choix s'applique aussitôt à cette page et ne change pas votre langue par défaut ; **Plus de langues…** ouvre les réglages.
- **Vue** : la traduction, [les 2 langues](#la-vue-bilingue) ou l'original. Le choix entre les 2 premières est gardé pour toutes vos pages.
- **Traduire aussi les menus**, quand la page a du texte laissé exprès dans la langue d'origine.
- **Mode**, avec Ollama : [Rapide ou Qualité](#rapide-ou-qualité), enregistré aussitôt pour toutes vos pages. Si cette page est traduite, le nouveau modèle la retraduit, et revenir au mode précédent passe par le cache ; les pages ouvertes dans d'autres onglets gardent leur texte. Si le modèle n'est pas installé, rien ne change et le panneau donne la commande `ollama pull` à copier. Un autre modèle Ollama est nommé et gardé tant que vous ne choisissez pas de mode ; avec un autre type de serveur, le panneau nomme seulement le modèle.
- **Toujours traduire ce site** : actif aussitôt si Chrome laisse déjà Lambë lire le site, sinon les réglages s'ouvrent pour le demander.
- **Masquer la pastille ici**, et **Réglages**.

Quand une traduction a échoué, le panneau s'ouvre sur la cause et la marche à suivre ; quand des passages manquent, il permet de les réessayer. `Tab` et les flèches se déplacent dans le panneau, `Échap` ou un clic ailleurs le ferme.

## Réglages

| Section | Ce que vous réglez |
| --- | --- |
| Fournisseur | Ollama ou compatible OpenAI, URL de base, mode ([Rapide ou Qualité](#rapide-ou-qualité)) ou tout autre modèle (choisi dans la liste du serveur), clé d'API pour le compatible OpenAI, et un test de connexion qui explique chaque échec |
| Traduction | La langue cible, par défaut celle du navigateur, et la [vue bilingue](#la-vue-bilingue), désactivée par défaut, et le [glossaire](#le-glossaire) |
| Sites | La pastille sur tous les sites, et des règles par site : traduction automatique, pastille masquée |
| YouTube | Les sous-titres traduits dans le lecteur, leur démarrage automatique, la taille de leur texte et leur fond ; leur place se règle dans le lecteur |
| Consignes | Les consignes que suit le modèle ; les modifier repart d'un cache neuf pour ce texte, la réinitialisation rétablit celles par défaut |
| Cache | La taille des traductions gardées sur l'appareil, et un bouton pour le vider |
| Raccourci | Les touches qui traduisent la page (`Alt+L` par défaut) et la sélection ou le champ en cours de saisie (`Alt+Maj+L` par défaut), un lien pour les changer, et la touche à maintenir sur un paragraphe |
| Confidentialité et à propos | Ce qui est envoyé et où, le consentement, la version, les règles de confidentialité |

Les réglages sont dans `chrome.storage.local` sous `lambe:settings` ; la clé d'API est rangée à part sous `lambe:secrets` et n'apparaît jamais dans les journaux. Si les réglages enregistrés sont invalides ou viennent d'une version plus récente, Lambë tourne avec les valeurs par défaut, n'y touche pas et affiche une alerte pour les réinitialiser ou les corriger.

## Fournisseurs

<img src="store/assets/screenshot-4-1280x800.png" alt="Les réglages du fournisseur : Ollama sur localhost et un test de connexion réussi" width="100%">

- **Ollama** (par défaut) : `http://localhost:11434`, modèles lus depuis `/api/tags`. Voir l'[étape 3 du guide de l'IA locale](local-ai.fr.md#3-autoriser-lambë-à-parler-à-ollama).
- **Compatible OpenAI** : tout serveur qui parle `POST /v1/chat/completions` en streaming et `GET /v1/models` (LM Studio, vLLM, serveur llama.cpp, API hébergées). Saisissez l'URL de base avec ou sans `/v1`, et la clé d'API si le serveur en demande une. Enregistrer une URL de base hors de `localhost` demande à Chrome l'accès à cette seule origine.

Les requêtes vers le fournisseur partent du service worker ou de la page des réglages, jamais d'un script de contenu.

### Rapide ou Qualité

Avec Ollama, les réglages **Fournisseur** proposent 2 modes. Qualité est le mode par défaut. Choisissez-en un, puis **Enregistrer le fournisseur** ; si son modèle n'est pas installé, l'écran donne la commande `ollama pull` à copier. Le [panneau de la pastille](#le-panneau-de-la-pastille) change le mode depuis n'importe quelle page.

| Mesuré sur une RTX 5070 Ti, 4 emplacements, de l'anglais au français | Rapide, `translategemma:4b` | Qualité, `translategemma:12b` |
| --- | --- | --- |
| Dernier texte principal de l'écran, moyenne de 7 pages | 1,1 s (1,1 à 1,2) | 2,0 s (1,8 à 2,2) |
| Écran complet, moyenne de 7 pages | 3,4 s (3,4 à 3,4) | 6,2 s (5,9 à 6,7) |
| Termes techniques comme attendu | 55 sur 66 | 62 sur 66 |
| Nombres gardés | 48 sur 49 | 49 sur 49 |
| Liens, gras et code perdus | 4 sur 108 | 0 sur 108 |
| Mémoire, selon `ollama ps` | 4,8 Go | 11 Go |
| Téléchargement | 3,3 Go | 8,1 Go |

Les lignes de vitesse sont la moyenne de 3 passages, avec le plus bas et le plus haut entre parenthèses, mesurés avant que Lambë ne répare les liens perdus ; une page pleine de liens envoie maintenant quelques requêtes de plus en mode Qualité. Les lignes de qualité viennent d'un passage sur un jeu fixe de 72 textes. Quand le modèle perd un lien, Lambë affiche d'abord le texte, puis redemande seulement les mots de ce lien ou sa phrase.

Les modes ne sont qu'un raccourci vers ces 2 modèles. Tout autre modèle ou serveur que vous choisissez reste utilisé : aucun mode n'est alors sélectionné. Chaque modèle a ses propres traductions dans le cache : changer de mode ne montre jamais le texte de l'autre, et revenir en arrière retrouve les premières.

### Facultatif : requêtes en parallèle

Rien n'est requis en dehors d'`OLLAMA_ORIGINS`. Lambë garde une requête en attente derrière celle qui arrive, pour que le GPU n'attende jamais. Si vous [réglez aussi `OLLAMA_NUM_PARALLEL` à 4](local-ai.fr.md#ollama-répond-à-une-demande-à-la-fois), Lambë voit les réponses arriver en parallèle, monte jusqu'à 8 requêtes simultanées et répartit l'écran visible entre elles. Sans ce réglage, Lambë reste à 1 requête à la fois. Le parallélisme appris est partagé par tous les onglets et gardé 5 minutes après la dernière réponse, puis Lambë repart de 1.

Sur une RTX 5070 Ti, avec `translategemma:12b` et 4 emplacements, 120 blocs ont pris 10,4 s et le premier 0,52 s (médiane de 3 passages), pour 10,3 Go de mémoire vidéo.

Davantage d'emplacements n'apporte rien sur cette carte. Sur 7 pages, 3 passages chacune, le dernier texte principal de l'écran arrive en moyenne après 2,0 s avec 4 emplacements (1,8 à 2,2 s d'un passage à l'autre), 2,0 s avec 6 (1,9 à 2,2 s) et 2,2 s avec 8 (2,0 à 2,4 s), alors que le modèle passe de 11 à 12 puis 13 Go. Gardez 4.

### Mémoire du modèle

Chaque requête demande à Ollama de garder le modèle chargé 5 minutes (`keep_alive`), pour qu'il reste prêt pendant que vous lisez ou regardez. Quand la dernière page ou vidéo traduite est éteinte, fermée ou quittée, Lambë réduit ce délai à environ 1 minute, puis Ollama libère la mémoire. Rallumez une traduction dans cette minute et le modèle reste en place, sans rechargement. Si le navigateur se ferme d'un coup, les 5 minutes s'appliquent.

Survoler la pastille ou lui donner le focus au clavier charge le modèle à l'avance, pour environ 1 minute, afin que la première traduction ne l'attende pas. Faire défiler ou recliquer n'arrête pas un chargement commencé. Rien n'est chargé avant votre accord sur les données, sur une page déjà traduite, pour un modèle cloud d'Ollama ou pour un autre type de serveur.

Changer de mode ou de modèle décharge aussitôt l'ancien, ou dès la fin de sa dernière requête, pour ne jamais garder 2 modèles en mémoire. Un modèle que le test de connexion a dû charger est déchargé à la fin du test. Lambë lit d'abord `/api/ps` et ne touche pas au modèle s'il n'est plus chargé, si sa taille de contexte a changé ou si un autre programme a repoussé son échéance. Ollama ne dit pas qui utilise un modèle : un programme en pleine réponse peut voir son modèle déchargé environ 1 minute après cette réponse, ou juste après si vous changez de modèle, au lieu du délai qu'il avait demandé.

Comme Lambë envoie son propre `keep_alive`, `OLLAMA_KEEP_ALIVE` n'a pas d'effet sur ses requêtes. Les autres fournisseurs gèrent eux-mêmes leur mémoire.

## Limites

- **Sous-titres automatiques.** Sans ponctuation, rien n'y marque clairement la fin des phrases. Une traduction peut alors déborder sur la ligne suivante ou sonner faux.
- **Vitesse de lecture.** Certains sous-titres traduits restent trop rapides pour une lecture confortable : 28 à 32 % dépassaient 17 caractères par seconde sur 4 pistes de test, avec `translategemma:12b`.
- **Des erreurs.** Le modèle peut se tromper de mot ou de genre. Les [chiffres des 2 modes](#rapide-ou-qualité) viennent d'un jeu de test fixe.
- **Mémoire.** Quand le modèle ne tient pas dans la mémoire vidéo, la traduction est plus lente : `ollama ps` montre alors autre chose que `100% GPU`.
- **Hors de portée.** Les pages du navigateur et le Chrome Web Store sont fermés aux extensions. Les PDF, le texte des images et les vidéos sans sous-titres ne sont pas traduits.

## Il manque quelque chose

| Ce que vous voyez | Que faire |
| --- | --- |
| Pas de pastille sur la page | Activez-la dans **Sites**, et vérifiez que le site ne la masque pas |
| Pas de bouton dans le lecteur YouTube | Activez les sous-titres dans **YouTube**, accordez l'accès, puis rechargez la vidéo |

Pour un message sur le modèle ou le serveur, voir le [guide de l'IA locale](local-ai.fr.md#en-cas-de-problème).

## Autorisations

Lambë demande le strict nécessaire et réclame le reste au moment où vous activez une fonction. Ce que l'extension stocke, où vont les données et comment les supprimer : voir les [règles de confidentialité](privacy-policy.md#français).

| Autorisation | Pourquoi |
| --- | --- |
| `storage`, `unlimitedStorage` | Les réglages, la clé d'API facultative et le cache des traductions, sur l'appareil uniquement |
| `activeTab`, `scripting` | Injecter le script de page dans l'onglet courant quand vous cliquez sur l'icône, utilisez un raccourci de Lambë ou choisissez sa ligne dans le menu du clic droit |
| `contextMenus` | Ajouter cette ligne au menu du clic droit quand du texte est sélectionné |
| `http://localhost/*`, `http://127.0.0.1/*` | Joindre Ollama sur votre ordinateur, sur n'importe quel port |
| `https://*/*`, `http://*/*` (facultatives) | Demandées au moment du clic pour ce que vous choisissez : la pastille partout, un site traduit automatiquement, les sous-titres YouTube, un fournisseur distant |

Le manifeste ne déclare aucun script de contenu. La pastille partout, la traduction automatique d'un site et les sous-titres YouTube enregistrent leurs scripts à l'exécution, une fois l'origine accordée. Retirer une origine dans `chrome://extensions` supprime ses scripts et désactive le réglage.
