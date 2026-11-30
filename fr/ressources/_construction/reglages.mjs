/* ==========================================================
   RESSOURCES – réglages et textes de la CONSTRUCTION du site
   (lus par Eleventy sur GitHub, jamais envoyés aux visiteurs :
   les fichiers .mjs ne sont pas publiés).

   ⚠️ Les valeurs des natures doivent rester identiques à
   celles de .pages.yml (champ nature).
   Les sujets ne sont pas ici : ils se gèrent dans Pages CMS
   (dossier fr/sujets/, lu par sujets.mjs).
   ========================================================== */

/* ----------------------------------------------------------
   RÉGLAGES (défaut) – modifie ici
   ---------------------------------------------------------- */
export const LANGUE = "fr-FR";                                   // "en-GB" pour la version anglaise
export const ADRESSE_SITE = "https://belleville-autogeree.github.io"; // pour les aperçus de partage (WhatsApp…)
export const DOSSIER_SITE = "_site";                             // dossier du site construit (= eleventy.config.js)

// Poids maximum des fichiers envoyés : au-delà, le document n'est PAS publié
// (le reste du site l'est normalement ; la raison est écrite dans le journal Actions).
export const POIDS_MAX_IMAGE = 2 * 1024 * 1024;    // 2 Mo
export const POIDS_MAX_PDF = 10 * 1024 * 1024;     // 10 Mo

// Sécurité globale : GitHub Pages refuse un site de plus de 1 Go.
// Au-delà de cette limite, la construction échoue et rien n'est publié.
export const POIDS_MAX_SITE = 900 * 1024 * 1024;   // 900 Mo

// Images réduites fabriquées à partir de l'image envoyée (largeurs en pixels).
// Elles sont rangées dans _site/fr/ressources/img/ ; les originaux ne sont jamais publiés.
export const IMAGES = {
    dossier: "/fr/ressources/img/",
    vignette: [360, 720],     // preview de la liste (1 colonne sur 3 ; 720 pour les écrans haute définition)
    page: [540, 1080],        // image en haut de la page d'un document
    partage: 720,             // image des aperçus WhatsApp, Instagram… (en JPG : mieux reconnu)
    texte: [700, 1400],       // images insérées dans le corps d'un texte

    // AGENDA : l'image d'un événement (affiche…), réduite pour sa fenêtre (environ 340 px de large ;
    // 760 pour les écrans haute définition). Rangées à part, dans _site/fr/calendar/img/.
    // Aucune image de l'agenda n'est refusée : l'originale reste publiée, en secours.
    dossierAgenda: "/fr/calendar/img/",
    agenda: [380, 760],
};

/* ----------------------------------------------------------
   NATURES (valeur → nom affiché)
   L'ordre ici est l'ordre des boutons de filtre.
   ---------------------------------------------------------- */
export const NATURES = {
    "fr-FR": {
        "compte-rendu": "Compte rendu",
        manifeste: "Manifeste",
        organisation: "Organisation",
        evenement: "Événement",
        presse: "Médias",
        analyse: "Analyse",
    },
};

/* ----------------------------------------------------------
   TEXTES DES PAGES DE DOCUMENT – tout est regroupé ici.
   Pour l'anglais : ajouter une entrée "en-GB" et changer LANGUE.
   ---------------------------------------------------------- */
export const TEXTES = {
    "fr-FR": {
        nomSite: "Mobilisation ENSA Paris-Belleville",
        retour: "Toutes les ressources",                      // lu par les lecteurs d'écran (la flèche)
        accueil: "Accueil",                                    // disques en haut à droite
        calendrier: "Calendrier",
        sujets: "Sujets",
        ouvrirPdf: "Ouvrir le PDF",
        lecteurPdf: (titre) => `${titre} (PDF)`,              // nom du lecteur, pour les lecteurs d'écran
        ouvrirLien: "Ouvrir le lien",
        lienExterne: (domaine) => `Sur ${domaine}`,
        nouvelOnglet: "(s'ouvre dans un nouvel onglet)",
        // Vidéos YouTube (lecteur chargé au clic, voir youtube.mjs et fr/video.js)
        video: "Vidéo YouTube",                                     // nom d'une vidéo sans titre
        lireVideo: (titre) => `Lire la vidéo : ${titre} (YouTube)`, // lu par les lecteurs d'écran
        voirSurYoutube: "Voir sur YouTube",
    },
};

/* ----------------------------------------------------------
   MISE EN PAGE DES TEXTES (voir markdown.mjs)
   ---------------------------------------------------------- */

// ENCADRÉS : > [!NOTE] Titre. Cinq familles (une couleur chacune, dans document.css),
// avec leur titre par défaut. Les noms d'Obsidian et quelques noms français sont acceptés.
export const ENCADRES = {
    titres: {
        note: "Note",
        tip: "Astuce",
        important: "Important",
        warning: "Attention",
        caution: "Danger",
    },
    alias: {
        note: "note", info: "note", remarque: "note", abstract: "note", summary: "note", resume: "note",
        tldr: "note", todo: "note", quote: "note", cite: "note", citation: "note", example: "note",
        exemple: "note", question: "note", help: "note", faq: "note",
        tip: "tip", astuce: "tip", hint: "tip", success: "tip", check: "tip", done: "tip",
        important: "important",
        warning: "warning", attention: "warning",
        caution: "caution", danger: "caution", error: "caution", erreur: "caution",
        failure: "caution", fail: "caution", missing: "caution", bug: "caution",
    },
};

// FAUX LIENS : fins de mots d'écriture inclusive que l'éditeur de Pages CMS peut prendre
// pour des adresses de sites (« étudiant.es » → http://étudiant.es, « citoyen.ne »…).
// Un lien dont le texte est exactement son adresse, terminée par une de ces fins, redevient du texte.
export const FINS_ECRITURE_INCLUSIVE = [
    "e", "es", "ne", "nes", "le", "les", "s", "x", "ve", "ves", "fe", "fes",
    "euse", "euses", "rice", "rices", "trice", "trices", "ère", "ères", "ière", "ières",
];

// Raccourcis pour la langue choisie
export const T = TEXTES[LANGUE];
export const NOMS_NATURES = NATURES[LANGUE];

// « 2 novembre 2026 ». Les dates sont lues à minuit UTC : on les affiche en UTC
// pour ne jamais tomber la veille.
export const formatDate = new Intl.DateTimeFormat(LANGUE, {
    day: "numeric", month: "long", year: "numeric", timeZone: "UTC",
});
