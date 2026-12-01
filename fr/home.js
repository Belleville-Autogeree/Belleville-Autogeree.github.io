/* ==========================================================
   ACCUEIL – script
   1. Écrit la phrase sous le titre : la dernière de la liste
      phrases-accueil.json (gérée dans Pages CMS).
   2. Affiche le cercle de l'événement spécial : le prochain
      événement spécial (en cours ou à venir) de l'agenda.
      Le choix et la date sont faits par special.js (partagé
      avec l'agenda).
   Si un fichier ne se charge pas, il manque seulement ce
   qu'il apporte (pas de phrase, ou pas de cercle).
   ========================================================== */
"use strict";

/* ----------------------------------------------------------
   RÉGLAGES (défaut) – modifie ici
   ---------------------------------------------------------- */
// Fichiers de l'agenda (depuis fr/). Pour tester : home.html?test lit le fichier de test.
const FICHIER_AGENDA = "calendar/agenda.json";
const FICHIER_TEST = "calendar/agenda-test.json";
const FICHIER_SUJETS = "sujets.json"; // couleur des sujets (fabriqué par Eleventy) : le cercle prend celle de l'événement
const MODE_TEST = new URLSearchParams(location.search).has("test");
const PAGE_AGENDA = "calendar/agenda.html";
const INTERVALLE_VERIFICATION = 60 * 1000; // en ms : le cercle disparaît tout seul à la fin de l'événement

// La phrase sous le titre (liste gérée dans Pages CMS : entrée « Phrase de l'accueil »)
const FICHIER_PHRASES = "phrases-accueil.json";
// Les guillemets ajoutés autour de la phrase : [avant, après].
// Exemple pour des guillemets français : ["« ", " »"]
const GUILLEMETS = ['"', '"'];

/* ----------------------------------------------------------
   PHRASE SOUS LE TITRE
   C'est la DERNIÈRE phrase de la liste (la plus basse, donc la
   dernière ajoutée) qui s'affiche ; les phrases vides sont
   sautées. Les anciennes phrases restent dans le fichier comme
   historique, sans être affichées.
   ---------------------------------------------------------- */
// Une phrase déjà tapée avec ses guillemets ("…", « … », “…”) : on les retire,
// sinon ils seraient en double avec ceux ajoutés par le site.
const ENTRE_GUILLEMETS = /^["«“„]\s*(.+?)\s*["»”]$/;

function choisirPhrase(donneesPhrases) {
    const liste = Array.isArray(donneesPhrases?.phrases) ? donneesPhrases.phrases : [];
    // On remonte la liste depuis la fin, jusqu'à la première phrase non vide
    for (let i = liste.length - 1; i >= 0; i--) {
        if (typeof liste[i] !== "string") continue;
        const texte = liste[i].trim();
        if (!texte) continue;
        const dejaEntreGuillemets = texte.match(ENTRE_GUILLEMETS);
        return dejaEntreGuillemets ? dejaEntreGuillemets[1] : texte;
    }
    return null; // aucune phrase
}

async function afficherPhrase() {
    const bloc = document.getElementById("phrase-accueil");
    try {
        const phrase = choisirPhrase(await chargerJson(FICHIER_PHRASES));
        if (!phrase) return; // liste vide : le bloc reste caché
        // textContent (et non innerHTML) : la phrase est écrite telle quelle, jamais lue comme du HTML
        bloc.querySelector("p").textContent = GUILLEMETS[0] + phrase + GUILLEMETS[1];
        bloc.hidden = false;
    } catch (erreur) {
        console.warn("[accueil] Phrases indisponibles : pas de texte sous le titre.", erreur);
    }
}

/* ----------------------------------------------------------
   CERCLE DE L'ÉVÉNEMENT SPÉCIAL
   ---------------------------------------------------------- */
let donnees = null;       // contenu de agenda.json, une fois chargé
let donneesSujets = null; // contenu de sujets.json (s'il manque : cercle bleu intense)

function afficherSpecial() {
    const lien = document.getElementById("special");
    const choisi = donnees ? EvenementSpecial.choisir(donnees) : null;
    if (!choisi) {
        lien.hidden = true;
        return;
    }

    // Couleur de son premier sujet, comme sa carte dans l'agenda (sans sujet : bleu intense)
    EvenementSpecial.appliquerCouleur(lien, EvenementSpecial.couleurDe(choisi.brut, donneesSujets));
    EvenementSpecial.remplir(lien, choisi);

    // Au clic : l'agenda, sur la semaine de l'événement, avec sa fenêtre déjà ouverte (?special)
    const parametres = MODE_TEST ? "?test&special" : "?special";
    lien.href = `${PAGE_AGENDA}${parametres}#${EvenementSpecial.jourAOuvrir(choisi)}`;
    lien.hidden = false;
    EvenementSpecial.ajusterTitre(lien); // une fois visible : le titre doit tenir sur le tracé
}

// Lit un fichier JSON du site ; ?v=… et no-store : toujours la dernière version (comme l'agenda)
async function chargerJson(fichier) {
    const reponse = await fetch(`${fichier}?v=${Date.now()}`, { cache: "no-store" });
    if (!reponse.ok) throw new Error(`réponse HTTP ${reponse.status} pour ${fichier}`);
    return reponse.json();
}

async function chargerAgenda() {
    const fichier = MODE_TEST ? FICHIER_TEST : FICHIER_AGENDA;
    // Les deux fichiers sont demandés en même temps ; chacun peut échouer sans gêner l'autre
    const [agenda, listeSujets] = await Promise.allSettled([chargerJson(fichier), chargerJson(FICHIER_SUJETS)]);

    donnees = agenda.status === "fulfilled" ? agenda.value : null;
    if (!donnees) console.warn("[accueil] Agenda indisponible : pas de cercle d'événement spécial.", agenda.reason);

    donneesSujets = listeSujets.status === "fulfilled" ? listeSujets.value : null;
    if (!donneesSujets) console.warn("[accueil] Sujets indisponibles : le cercle reste bleu.", listeSujets.reason);

    afficherSpecial();
}

/* ----------------------------------------------------------
   DÉMARRAGE
   ---------------------------------------------------------- */
afficherPhrase();
// Le contour des picots (calculé une fois : il tourne et grandit grâce aux variables CSS)
document.querySelector("#special .special-picots").style.setProperty("--forme-picots", EvenementSpecial.formePicots());
chargerAgenda();
setInterval(afficherSpecial, INTERVALLE_VERIFICATION);
// Quand les polices sont chargées, la longueur du titre change : on réajuste sa taille
document.fonts.ready.then(() => {
    const lien = document.getElementById("special");
    if (!lien.hidden) EvenementSpecial.ajusterTitre(lien);
});
// La taille du titre suit celle de « Ressources », qui change avec la largeur de la fenêtre
EvenementSpecial.suivreLaFenetre(document.getElementById("special"));
