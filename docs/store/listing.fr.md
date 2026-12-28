# Fiche Chrome Web Store (français)

Texte à coller dans le tableau de bord développeur. Chaque section `##` correspond à un champ du tableau de bord. L'URL des règles de confidentialité pointe vers `docs/privacy-policy.md` sur GitHub ; elle répond dès que le dépôt est public.

## Nom

Lambë

## Description courte

Traduisez pages web et sous-titres YouTube sur place avec votre modèle : Ollama en local ou un serveur compatible OpenAI.

## Description détaillée

Lambë traduit la page que vous lisez sans la quitter. Le texte est remplacé sur place, le code reste tel quel, hormis ses commentaires mis en couleur, et les termes techniques restent tels que les professionnels les écrivent. Un clic rétablit aussitôt l'original, depuis la mémoire.

Lambë utilise le modèle de votre choix. Par défaut, il s'adresse à Ollama sur votre ordinateur : le texte ne quitte jamais votre machine. Vous pouvez aussi le brancher sur n'importe quel serveur compatible OpenAI avec une clé d'API.

Ce qu'il fait :

- Traduit d'abord la partie visible de la page, puis ce que vous faites défiler.
- Bascule entre la traduction et l'original d'un clic sur la pastille, sur l'icône de la barre d'outils ou avec Alt+L, sans nouvelle requête.
- Un double clic sur la pastille relance la traduction et rafraîchit le cache.
- Un clic droit sur la pastille ouvre un petit panneau : la langue, la traduction, les 2 langues ou l'original, le mode Rapide ou Qualité avec Ollama, et ce site.
- Montre l'original au-dessus de chaque paragraphe traduit, en vue bilingue.
- Garde les termes de votre glossaire, ou les traduit toujours comme vous l'avez choisi, partout ou sur un seul site.
- Traduit une sélection dans une petite carte, ou un seul paragraphe quand vous maintenez dessus la touche de votre choix.
- Traduit ce que vous avez écrit dans un champ quand vous appuyez sur le raccourci, et l'annulation rend votre texte.
- Traduit les sous-titres YouTube dans le lecteur, sur les vidéos, les Shorts et les lecteurs intégrés à d'autres sites, quelques phrases avant la tête de lecture, avec le style des sous-titres natifs.
- Affiche la transcription de la vidéo à côté du lecteur, pour y chercher et l'enregistrer en SRT ou VTT.
- Garde les traductions sur votre appareil : les pages déjà vues s'ouvrent aussitôt.

Réglages :

- Fournisseur : Ollama ou un serveur compatible OpenAI, mode Rapide ou Qualité, choix du modèle et test de connexion.
- Traduction : la langue dans laquelle vous lisez, la vue bilingue et le glossaire.
- Sites : afficher la pastille sur tous les sites, traduire certains sites automatiquement et masquer la pastille sur d'autres.
- YouTube : activer ou couper les sous-titres traduits, les démarrer automatiquement, régler leur taille et leur fond.
- Consignes : modifier les consignes que suit le modèle.
- Cache : voir sa taille et le vider.
- Raccourci : voir et changer les touches qui traduisent la page et la sélection, et choisir celle du paragraphe.
- Confidentialité et à propos : savoir ce qui sort du navigateur et retirer votre accord.

La confidentialité d'abord : Lambë demande votre consentement avant d'envoyer le moindre texte. Le texte des pages et les sous-titres partent uniquement vers le fournisseur que vous configurez. Rien ne part vers le développeur, aucune statistique d'usage, aucun code distant. Lambë ne demande l'accès à un site qu'au moment où vous activez une fonction qui en a besoin.

L'interface existe en français et en anglais.

## Catégorie

Outils

## Langue

Français

## Objectif unique

Lambë traduit sur place le texte de la page web ou de la vidéo YouTube que l'utilisateur consulte, avec un modèle de langue qu'il configure, et rétablit l'original à la demande.

## Justification des autorisations

### `storage`

Enregistre les réglages de l'utilisateur (fournisseur, langue cible, règles par site, glossaire, consignes, date de l'accord), la clé d'API facultative du fournisseur et, jusqu'à la fermeture du navigateur, le modèle que Lambë a demandé au fournisseur de charger, sur l'appareil uniquement.

### `unlimitedStorage`

Garde le cache des traductions sur l'appareil pour que les pages et les sous-titres déjà vus s'affichent aussitôt, sans nouvelle requête. Sur de longues pages, le cache peut dépasser le quota par défaut ; l'utilisateur voit sa taille et peut le vider dans les réglages.

### `activeTab`

Quand l'utilisateur clique sur l'icône de la barre d'outils, utilise un raccourci de Lambë ou choisit sa ligne dans le menu du clic droit, donne un accès temporaire à l'onglet courant uniquement, pour que Lambë traduise cette page ou le texte sélectionné sans autorisation permanente sur le site.

### `scripting`

Injecte le script de traduction dans l'onglet courant après ce geste, et l'enregistre sur les sites que l'utilisateur a explicitement autorisés (pastille sur tous les sites, traduction automatique d'un site, sous-titres YouTube).

### `contextMenus`

Ajoute une ligne au menu du clic droit quand du texte est sélectionné, pour traduire cette sélection dans une petite carte.

### `http://localhost/*`

Joint Ollama, le fournisseur par défaut, qui tourne sur l'ordinateur de l'utilisateur, sur n'importe quel port de localhost.

### `http://127.0.0.1/*`

Comme localhost, pour les utilisateurs dont l'adresse d'Ollama s'écrit 127.0.0.1.

### `https://*/*`

Facultative, demandée uniquement au moment du clic. Les origines accordées sont les sites que l'utilisateur choisit dans les réglages (pastille partout, site traduit automatiquement, www.youtube.com et www.youtube-nocookie.com pour les sous-titres YouTube) et l'adresse d'un fournisseur distant compatible OpenAI qu'il saisit. Rien n'est demandé à l'installation.

### `http://*/*`

Facultative, demandée uniquement au moment du clic, pour les mêmes choix sur des sites ou des fournisseurs servis en http simple, comme un serveur de modèles sur le réseau local.

## Code distant

Non, je n'utilise pas de code distant. Tous les scripts sont dans le paquet.

## Utilisation des données

Types de données à cocher dans le tableau de bord :

- Contenu de site web : le texte des pages que l'utilisateur demande de traduire, celui qu'il sélectionne ou écrit dans un champ et demande de traduire, et les sous-titres des vidéos YouTube qu'il traduit, avec du contexte : le nom du site, le titre, la description et les intertitres de la page et, pour un texte court, le titre de sa section et la phrase qui le précède ou, pour une vidéo, des noms et des mots tirés de son titre, de sa chaîne et de sa description, et quelques sous-titres voisins ou déjà traduits. Le texte des pages comprend le titre de l'onglet, les indications des champs, le libellé des boutons de formulaire et les commentaires de code mis en couleur. Les termes du glossaire présents dans le texte et les consignes de l'utilisateur l'accompagnent. Envoyés uniquement au fournisseur qu'il a configuré, pour recevoir la traduction.
- Informations d'authentification : la clé d'API facultative d'un fournisseur compatible OpenAI. Stockée sur l'appareil et envoyée uniquement à ce fournisseur, dans l'en-tête `Authorization`.

Aucun autre type n'est collecté. Les réglages et le cache des traductions restent sur l'appareil. Rien n'est envoyé au développeur : aucune statistique d'usage, aucune publicité, aucun pistage. Avant la première traduction, un écran d'accueil explique ce qui est envoyé et où, puis demande le consentement ; l'utilisateur peut le retirer à tout moment dans les réglages.

Certifications à cocher :

- Je ne vends ni ne transfère les données des utilisateurs à des tiers, en dehors des cas d'usage approuvés.
- Je n'utilise ni ne transfère les données des utilisateurs à des fins sans rapport avec l'objectif unique de l'article.
- Je n'utilise ni ne transfère les données des utilisateurs pour évaluer leur solvabilité ou accorder des prêts.

L'utilisation des informations reçues des API Google respectera le Règlement sur les données utilisateur du Chrome Web Store, y compris les exigences d'utilisation limitée.

## URL des règles de confidentialité

https://github.com/axelhamil/lambe/blob/main/docs/privacy-policy.md

Étape manuelle : rendre le dépôt public pour que cette URL réponde, puis la coller dans le tableau de bord.

## Visuels

- Icône de la fiche : `apps/extension/public/icon/128.png` (128x128).
- Petite vignette promotionnelle : `docs/store/assets/promo-440x280.png` (440x280), générée par `bun apps/extension/scripts/render-promo.ts`.
- Captures d'écran, 1280x800, dans `docs/store/assets/`, interface en anglais :
  1. `screenshot-1-1280x800.png` : « Les sous-titres dans votre langue, dans le lecteur. » Des sous-titres français affichés en anglais, en grande taille, avec la transcription à côté du lecteur.
  2. `screenshot-2-1280x800.png` : « La traduction, avec l'original au-dessus. » Un article français en vue bilingue, avec la pastille à droite.
  3. `screenshot-3-1280x800.png` : « Langue, affichage et mode, sans quitter la page. » Le panneau de la pastille, avec ses 3 vues, sur le même article une fois traduit.
  4. `screenshot-4-1280x800.png` : « Votre modèle, sur votre ordinateur. » Les réglages du fournisseur, connecté.
  5. `screenshot-5-1280x800.png` : « Vos termes, traduits à votre façon. » Les réglages de traduction, avec la vue bilingue et le glossaire.

Ces captures sont une démonstration : l'extension compilée tourne dans un navigateur sur un article local et une page locale qui imite le lecteur, créés pour l'occasion, et un remplaçant local d'Ollama renvoie des traductions écrites à l'avance. Elles ne montrent ni le résultat d'un vrai modèle, ni une page de youtube.com.
