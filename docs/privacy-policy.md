# Lambë privacy policy

[English](#english) · [Français](#français)

Last updated: December 28, 2026.

## English

Lambë is a Chrome extension that translates the web page or YouTube video you are viewing with a language model you configure. This policy describes every piece of data the extension handles.

### Data processed

- Page text: the text of the pages you ask Lambë to translate, either with a click or because you turned on automatic translation for that site. This includes the title of the tab, the hints inside empty fields, the labels of form buttons the form does not send, and the comments of highlighted code blocks. The rest of the code, what is in form fields and text marked not to translate are left out.
- Selected text: the words you select, only when you choose Lambë in the right click menu or press its shortcut, form fields included. Password, one time code and payment fields are never read.
- Text you type: all the text of the field you are typing in, only when you press that same shortcut with nothing selected. Lambë never reads or sends what you type before that, and keeps the same fields out. The translation is kept in the translation cache like any other.
- YouTube captions: the captions of the videos you translate, on YouTube or in a YouTube player embedded in another site, with a click or because you turned on their automatic start, read from the player.
- Context sent with that text, so the model picks the right terms: the site name, the page title, its meta description and headings, and for a short text the title of its section and the sentence just before it; for YouTube, the names and words of the video title, channel and description that its captions also say, the 2 caption sentences before the ones to translate, and up to 4 sentences of the video already translated, with their translation. The title, channel and description of a video are not sent as they are.
- Your instructions to the model: the terms of your glossary that the text holds, with their translations, and, for pages and selections, your prompt guidelines.
- Translations to shorten: when a translated caption is too long to read in time, Lambë sends it back to the provider with its original sentence to get a shorter one.

This text is sent only to the provider you configured, to get the translation back. Nothing is sent before you accept the data disclosure in the onboarding screen.

### Data stored on your device

Lambë stores, in the extension storage of your browser (`chrome.storage.local`, never synced to your Google account):

- Settings: provider kind, address and model, target language and recent languages, site rules, the dot on every site and its place, the bilingual view, the key for one paragraph, YouTube switch, caption style and place, whether translated captions start on their own, glossary terms with their languages and sites, the YouTube channels whose translated captions start on their own (channel id and name), prompt guidelines, debug switch and the date you gave your consent.
- Translation cache: past translations, keyed by a hash of the source text, so pages and captions you revisit are shown at once.
- Optional API key: the key of an OpenAI-compatible provider, if you enter one. It is sent only to that provider, in the `Authorization` header, and never written to a log or an error message.

It also keeps, in `chrome.storage.session`, which models it asked the provider to load: kind, address, model name and times. No text is in it, and the browser erases it when it closes.

### Where data goes

- To the provider you configured, and nowhere else. By default this is Ollama on your own computer (`http://localhost:11434`), so the text never leaves your machine. If you enter a remote OpenAI-compatible server, its own privacy policy applies to what it receives.
- The settings page also contacts that provider to test the connection and list its models. With Ollama, the test also has the model translate 2 fixed sample sentences.
- Nothing is sent to the developer. Lambë has no server, no analytics, no ads, no tracking and no telemetry.
- No remote code: every script ships in the extension package.

### Permissions

Lambë reads a site only after you click the toolbar icon, press a shortcut or choose its line in the right click menu on it (temporary access to that tab), or after you grant access to that site for a feature you turned on. For YouTube captions, those sites are `www.youtube.com` and `www.youtube-nocookie.com`, the address of some embedded players: Lambë reads the player there, not the page around it. You can revoke site access at any time in `chrome://extensions`.

### Deletion

- Clear the translation cache in the Cache section of the settings.
- Remove the API key in the Provider section: empty the field, then save.
- Withdraw your consent in the Privacy and about section: no text is sent until you accept again.
- Uninstall the extension to delete all its data from your browser.

### Limited Use

The use of information received from Google APIs will adhere to the Chrome Web Store User Data Policy, including the Limited Use requirements.

### Changes and contact

Changes to this policy are published in this file, with a new date. For any question, open an issue at [github.com/axelhamil/lambe/issues](https://github.com/axelhamil/lambe/issues).

## Français

Lambë est une extension Chrome qui traduit la page web ou la vidéo YouTube que vous consultez avec un modèle de langage que vous configurez. Ces règles décrivent toutes les données que l'extension manipule.

### Données traitées

- Texte des pages : le texte des pages que vous demandez à Lambë de traduire, d'un clic ou parce que vous avez activé la traduction automatique de ce site. Cela comprend le titre de l'onglet, les indications dans les champs vides, le libellé des boutons de formulaire que le formulaire n'envoie pas, et les commentaires des blocs de code mis en couleur. Le reste du code, le contenu des champs de formulaire et le texte marqué à ne pas traduire sont exclus.
- Texte sélectionné : les mots que vous sélectionnez, seulement quand vous choisissez Lambë dans le menu du clic droit ou utilisez son raccourci, y compris dans un champ de formulaire. Les champs de mot de passe, de code à usage unique et de paiement ne sont jamais lus.
- Texte que vous écrivez : tout le texte du champ en cours de saisie, seulement quand vous appuyez sur ce même raccourci sans rien sélectionner. Lambë ne lit ni n'envoie jamais ce que vous écrivez avant ce geste, et les mêmes champs restent exclus. La traduction est gardée dans le cache des traductions, comme les autres.
- Sous-titres YouTube : les sous-titres des vidéos que vous traduisez, sur YouTube ou dans un lecteur YouTube intégré à un autre site, d'un clic ou parce que vous avez activé leur démarrage automatique, lus dans le lecteur.
- Contexte joint à ce texte, pour que le modèle choisisse les bons termes : le nom du site, le titre de la page, sa description et ses intertitres, et pour un texte court le titre de sa section et la phrase qui le précède ; pour YouTube, les noms et les mots du titre, de la chaîne et de la description de la vidéo que ses sous-titres disent aussi, les 2 phrases de sous-titres qui précèdent celles à traduire, et jusqu'à 4 phrases de la vidéo déjà traduites, avec leur traduction. Le titre, la chaîne et la description d'une vidéo ne sont pas envoyés tels quels.
- Vos instructions au modèle : les termes de votre glossaire que le texte contient, avec leurs traductions, et, pour les pages et les sélections, vos consignes.
- Traductions à raccourcir : quand un sous-titre traduit est trop long pour être lu à temps, Lambë le renvoie au fournisseur avec sa phrase d'origine pour en obtenir un plus court.

Ce texte est envoyé uniquement au fournisseur que vous avez configuré, pour recevoir la traduction. Rien n'est envoyé avant que vous acceptiez la déclaration sur les données de l'écran d'accueil.

### Données stockées sur votre appareil

Lambë stocke, dans l'espace de stockage de l'extension de votre navigateur (`chrome.storage.local`, jamais synchronisé avec votre compte Google) :

- Réglages : type, adresse et modèle du fournisseur, langue cible et langues récentes, règles par site, pastille sur tous les sites et sa place, vue bilingue, touche pour un paragraphe, interrupteur YouTube, style et place des sous-titres, démarrage automatique des sous-titres traduits, termes du glossaire avec leurs langues et leurs sites, chaînes YouTube dont les sous-titres traduits démarrent automatiquement (identifiant et nom de la chaîne), consignes du prompt, interrupteur de débogage et date de votre consentement.
- Cache des traductions : les traductions déjà faites, indexées par une empreinte du texte source, pour afficher aussitôt les pages et les sous-titres que vous revoyez.
- Clé d'API facultative : la clé d'un fournisseur compatible OpenAI, si vous en saisissez une. Elle est envoyée uniquement à ce fournisseur, dans l'en-tête `Authorization`, et n'apparaît jamais dans un journal ni dans un message d'erreur.

Lambë garde aussi, dans `chrome.storage.session`, les modèles qu'il a demandé au fournisseur de charger : type, adresse, nom du modèle et horaires. Aucun texte n'y figure, et le navigateur l'efface à sa fermeture.

### Destination des données

- Le fournisseur que vous avez configuré, et aucun autre. Par défaut, c'est Ollama sur votre propre ordinateur (`http://localhost:11434`) : le texte ne quitte pas votre machine. Si vous indiquez un serveur distant compatible OpenAI, ses propres règles de confidentialité s'appliquent à ce qu'il reçoit.
- La page des réglages contacte aussi ce fournisseur pour tester la connexion et lister ses modèles. Avec Ollama, le test fait aussi traduire au modèle 2 phrases d'exemple fixes.
- Rien n'est envoyé au développeur. Lambë n'a ni serveur, ni statistiques d'usage, ni publicité, ni pistage, ni télémétrie.
- Aucun code distant : tous les scripts sont livrés dans le paquet de l'extension.

### Autorisations

Lambë ne lit un site qu'après un clic sur son icône, l'appui sur un raccourci ou le choix de sa ligne dans le menu du clic droit sur ce site (accès temporaire à cet onglet), ou après que vous avez autorisé ce site pour une fonction que vous avez activée. Pour les sous-titres YouTube, ces sites sont `www.youtube.com` et `www.youtube-nocookie.com`, l'adresse de certains lecteurs intégrés : Lambë y lit le lecteur, pas la page qui l'entoure. Vous pouvez retirer l'accès à un site à tout moment dans `chrome://extensions`.

### Suppression

- Videz le cache des traductions dans la section Cache des réglages.
- Supprimez la clé d'API dans la section Fournisseur : videz le champ, puis enregistrez.
- Retirez votre consentement dans la section Confidentialité et à propos : aucun texte n'est envoyé tant que vous ne l'acceptez pas de nouveau.
- Désinstallez l'extension pour effacer toutes ses données de votre navigateur.

### Utilisation limitée

L'utilisation des informations reçues des API Google respectera le Règlement sur les données utilisateur du Chrome Web Store, y compris les exigences d'utilisation limitée.

### Modifications et contact

Toute modification de ces règles est publiée dans ce fichier, avec une nouvelle date. Pour toute question, ouvrez un ticket sur [github.com/axelhamil/lambe/issues](https://github.com/axelhamil/lambe/issues).
