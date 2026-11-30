/* ==========================================================
   RESSOURCES – mise en page du corps des textes (Markdown)
   (code de CONSTRUCTION : lu par Eleventy, jamais publié)

   Le corps d'un document est écrit dans Pages CMS (éditeur
   visuel, ou mode « Source » en Markdown, comme dans Obsidian).
   Eleventy le transforme en HTML avec markdown-it ; ce fichier
   lui ajoute quelques règles, sans aucune dépendance en plus :

   1. TITRES décalés d'un niveau (# → h2, ## → h3…) : le titre du
      document est le seul grand titre (h1) de la page.
   2. ENCADRÉS « à la Obsidian », reconnus aussi par Pages CMS :
        > [!NOTE] Titre facultatif
        > Le texte de l'encadré.
      Types : NOTE, TIP, IMPORTANT, WARNING, CAUTION (et les noms
      d'Obsidian ou français : info, astuce, attention, danger…).
   3. SURLIGNAGE : ==texte== → texte surligné (<mark>).
   4. IMAGES AVEC LÉGENDE : une image suivie d'une ligne en
      italique (juste en dessous, ou au paragraphe suivant) :
        ![](/fr/ressources/fichiers/photo.jpg)
        *La légende de la photo*
      Une image seule est aussi mise en forme (sans légende).
   5. FAUX LIENS retirés : l'éditeur visuel transforme parfois
      « étudiant.es » en lien vers http://étudiant.es (le « .es »
      est pris pour un site espagnol). Ces liens redeviennent du
      texte ; les vrais liens ne sont pas touchés.
   6. IMAGES FACULTATIVES : une image introuvable est retirée
      (avec sa légende) sans arrêter la construction.
   7. VIDÉOS YOUTUBE : un lien YouTube SEUL sur sa ligne (collé
      tel quel, ou transformé en lien par l'éditeur) devient un
      lecteur vidéo (voir youtube.mjs). Un lien YouTube au milieu
      d'une phrase reste un lien.
   ========================================================== */
import path from "node:path";
import { existsSync, statSync } from "node:fs";
import { ENCADRES, FINS_ECRITURE_INCLUSIVE } from "./reglages.mjs";
import { lireVideoYoutube, htmlVideo } from "./youtube.mjs";

/* ----------------------------------------------------------
   PETITS OUTILS
   ---------------------------------------------------------- */

// Le nom du document en cours (pour les messages du journal), si Eleventy le donne
const nomDocument = (env) => (env?.page?.inputPath ? path.basename(env.page.inputPath) : "un document");

// Image locale ("/fr/ressources/fichiers/x.jpg") : vrai si le fichier existe dans le dépôt.
// Une image d'un autre site (https://…) est considérée comme présente.
function imagePresente(src) {
    if (!src.startsWith("/") || src.startsWith("//")) return true;
    const racine = process.cwd();
    let fichier;
    try {
        fichier = path.join(racine, decodeURIComponent(src.split(/[?#]/)[0]));
    } catch {
        return false;
    }
    return fichier.startsWith(racine + path.sep) && existsSync(fichier) && statSync(fichier).isFile();
}

// Un morceau de texte vide (espaces, retour à la ligne) ?
const estVide = (jeton) => (jeton.type === "text" && !jeton.content.trim())
    || jeton.type === "softbreak" || jeton.type === "hardbreak";

/* ----------------------------------------------------------
   1. TITRES : # → h2, ## → h3… (h6 au plus)
   ---------------------------------------------------------- */
function decalerTitres(state) {
    for (const jeton of state.tokens) {
        if (jeton.type === "heading_open" || jeton.type === "heading_close") {
            const niveau = Math.min(Number(jeton.tag.slice(1)) + 1, 6);
            jeton.tag = `h${niveau}`;
        }
    }
}

/* ----------------------------------------------------------
   2. ENCADRÉS : > [!NOTE] Titre
   La citation devient un <div class="encadre encadre--note">,
   avec son titre en premier paragraphe. Un marqueur échappé
   (\[!NOTE\]) reste une citation ordinaire, comme dans Pages CMS.
   ---------------------------------------------------------- */
const MARQUEUR_ENCADRE = /^\[!([\p{L}-]+)\][+-]?[ \t]*([^\n]*)(?:\n|$)/u;

function creerEncadres(state) {
    const jetons = state.tokens;
    for (let i = 0; i < jetons.length; i++) {
        if (jetons[i].type !== "blockquote_open") continue;
        const premierTexte = jetons[i + 2];
        if (jetons[i + 1]?.type !== "paragraph_open" || premierTexte?.type !== "inline") continue;
        const r = MARQUEUR_ENCADRE.exec(premierTexte.content);
        if (!r) continue;

        // Le type (« NOTE », « astuce »…) → une des 5 familles, et son titre
        const type = r[1].toLowerCase();
        const famille = ENCADRES.alias[type] ?? "note";
        const titre = r[2].trim() || ENCADRES.titres[famille];

        // La citation devient un encadré (même fermeture : on cherche la bonne, à la même profondeur)
        jetons[i].tag = "div";
        jetons[i].attrSet("class", `encadre encadre--${famille}`);
        let profondeur = 0;
        for (let j = i; j < jetons.length; j++) {
            if (jetons[j].type === "blockquote_open") profondeur++;
            if (jetons[j].type === "blockquote_close" && --profondeur === 0) {
                jetons[j].tag = "div";
                break;
            }
        }

        // Le premier paragraphe perd son marqueur ; vide, il disparaît
        premierTexte.content = premierTexte.content.slice(r[0].length);
        if (!premierTexte.content.trim()) jetons.splice(i + 1, 3);

        // Le titre de l'encadré, en premier (le Markdown y reste permis : **gras**…)
        const ouverture = new state.Token("paragraph_open", "p", 1);
        ouverture.attrSet("class", "encadre-titre");
        const contenu = new state.Token("inline", "", 0);
        contenu.content = titre;
        contenu.children = [];
        const fermeture = new state.Token("paragraph_close", "p", -1);
        for (const jeton of [ouverture, contenu, fermeture]) jeton.block = true;
        jetons.splice(i + 1, 0, ouverture, contenu, fermeture);
    }
}

/* ----------------------------------------------------------
   3. SURLIGNAGE : ==texte== → <mark>texte</mark>
   (dans un même morceau de texte ; ==\s n'est pas un surlignage)
   ---------------------------------------------------------- */
const SURLIGNAGE = /==(?=\S)([^\n]*?\S)==/g;

function surligner(state) {
    for (const bloc of state.tokens) {
        if (bloc.type !== "inline" || !bloc.children) continue;
        const enfants = [];
        for (const jeton of bloc.children) {
            if (jeton.type !== "text" || !jeton.content.includes("==")) {
                enfants.push(jeton);
                continue;
            }
            let reste = 0;
            for (const r of jeton.content.matchAll(SURLIGNAGE)) {
                const avant = new state.Token("text", "", 0);
                avant.content = jeton.content.slice(reste, r.index);
                const ouverture = new state.Token("html_inline", "", 0);
                ouverture.content = "<mark>";
                const dedans = new state.Token("text", "", 0);
                dedans.content = r[1];
                const fermeture = new state.Token("html_inline", "", 0);
                fermeture.content = "</mark>";
                enfants.push(avant, ouverture, dedans, fermeture);
                reste = r.index + r[0].length;
            }
            const apres = new state.Token("text", "", 0);
            apres.content = jeton.content.slice(reste);
            enfants.push(apres);
        }
        bloc.children = enfants;
    }
}

/* ----------------------------------------------------------
   4. IMAGES AVEC LÉGENDE (et 6. images introuvables)
   Un paragraphe qui ne contient qu'une image devient une figure.
   Sa légende : une ligne en italique juste dessous, dans le même
   paragraphe ou dans le paragraphe suivant.
   ---------------------------------------------------------- */

// Les enfants d'un paragraphe qui ne contient QUE de l'italique (*…*) → ce qu'il y a dedans ;
// sinon null. (Le gras ou un lien dans l'italique restent permis.)
function contenuItalique(enfants) {
    const utiles = enfants.filter((j) => !estVide(j));
    if (utiles.length < 2 || utiles[0].type !== "em_open" || utiles.at(-1).type !== "em_close") return null;
    // Le premier italique doit se fermer à la toute fin (pas « *a* et *b* »)
    let profondeur = 0;
    for (let k = 0; k < utiles.length; k++) {
        if (utiles[k].type === "em_open") profondeur++;
        if (utiles[k].type === "em_close") profondeur--;
        if (profondeur === 0 && k < utiles.length - 1) return null;
    }
    return utiles.slice(1, -1);
}

function creerFigures(state) {
    const jetons = state.tokens;
    for (let i = 0; i < jetons.length; i++) {
        const [ouverture, contenu, fermeture] = [jetons[i], jetons[i + 1], jetons[i + 2]];
        if (ouverture.type !== "paragraph_open" || ouverture.hidden || contenu?.type !== "inline") continue;

        const utiles = contenu.children.filter((j) => !estVide(j));
        const image = utiles[0];
        if (image?.type !== "image") continue;

        // La légende : la suite du même paragraphe (en italique)…
        let legende = utiles.length > 1 ? contenuItalique(utiles.slice(1)) : [];
        if (legende === null) continue; // une image au milieu d'un texte : on n'y touche pas
        let jetonsLegende = 0;
        // … ou le paragraphe suivant, s'il n'est qu'en italique
        const suivant = jetons[i + 4];
        if (!legende.length && jetons[i + 3]?.type === "paragraph_open" && suivant?.type === "inline") {
            const italique = contenuItalique(suivant.children);
            if (italique) {
                legende = italique;
                jetonsLegende = 3; // paragraph_open, inline, paragraph_close de la légende
            }
        }

        // Image introuvable : retirée, avec sa légende (sinon la légende resterait seule)
        const src = image.attrGet("src") ?? "";
        if (!imagePresente(src)) {
            console.warn(`[ressources] ${nomDocument(state.env)} : image du texte introuvable (${src}) → retirée${legende.length ? ", avec sa légende" : ""}.`);
            jetons.splice(i, 3 + jetonsLegende);
            i--;
            continue;
        }

        // <figure class="doc-figure"> image <figcaption>légende</figcaption> </figure>
        ouverture.tag = "figure";
        ouverture.attrSet("class", "doc-figure");
        fermeture.tag = "figure";
        const enfants = [image];
        if (legende.length) {
            const debut = new state.Token("html_inline", "", 0);
            debut.content = "<figcaption>";
            const fin = new state.Token("html_inline", "", 0);
            fin.content = "</figcaption>";
            enfants.push(debut, ...legende, fin);
        }
        contenu.children = enfants;
        if (jetonsLegende) jetons.splice(i + 3, jetonsLegende);
    }
}

/* ----------------------------------------------------------
   5. FAUX LIENS : [étudiant.es](http://étudiant.es) → étudiant.es
   Retiré seulement si le texte du lien EST son adresse (sans
   http://), en un seul mot terminé par une fin d'écriture
   inclusive (.es, .e, .ne… : FINS_ECRITURE_INCLUSIVE, reglages.mjs).
   ---------------------------------------------------------- */
function retirerFauxLiens(md) {
    const finsInclusives = new Set(FINS_ECRITURE_INCLUSIVE);
    return (state) => {
        for (const bloc of state.tokens) {
            if (bloc.type !== "inline" || !bloc.children) continue;
            const enfants = bloc.children;
            for (let i = 0; i < enfants.length; i++) {
                if (enfants[i].type !== "link_open") continue;
                const fin = enfants.findIndex((j, k) => k > i && j.type === "link_close");
                if (fin === -1) continue;
                const dedans = enfants.slice(i + 1, fin);
                if (!dedans.length || !dedans.every((j) => j.type === "text")) continue;

                const texteLien = dedans.map((j) => j.content).join("").trim();
                // L'adresse, lisible (sans le codage des accents « xn--… »), sans http:// ni / final
                const adresse = md.normalizeLinkText(enfants[i].attrGet("href") ?? "")
                    .replace(/^https?:\/\//i, "").replace(/\/$/, "");
                const r = /^[\p{L}\p{N}-]+\.([\p{L}]+)$/u.exec(texteLien);
                if (adresse === texteLien && r && finsInclusives.has(r[1].toLowerCase())) {
                    enfants.splice(fin, 1);   // on retire la fermeture…
                    enfants.splice(i, 1);     // … puis l'ouverture : le texte reste
                    i--;
                }
            }
        }
    };
}

/* ----------------------------------------------------------
   7. VIDÉOS : un paragraphe qui ne contient qu'un lien YouTube
   (texte brut, ou un seul lien) → le lecteur (miniature + bouton)
   ---------------------------------------------------------- */
function creerVideos(state) {
    const jetons = state.tokens;
    for (let i = 0; i < jetons.length; i++) {
        const [ouverture, contenu] = [jetons[i], jetons[i + 1]];
        if (ouverture.type !== "paragraph_open" || ouverture.hidden || contenu?.type !== "inline") continue;

        const utiles = contenu.children.filter((j) => !estVide(j));
        let adresse = null;
        if (utiles.length === 1 && utiles[0].type === "text") {
            adresse = utiles[0].content.trim();                       // lien collé tel quel
        } else if (utiles.length >= 3 && utiles[0].type === "link_open" && utiles.at(-1).type === "link_close"
            && utiles.slice(1, -1).every((j) => j.type === "text")) {
            adresse = utiles[0].attrGet("href");                       // un seul lien, rien autour
        }
        const video = adresse ? lireVideoYoutube(adresse) : null;
        if (!video) continue; // pas une vidéo YouTube : on n'y touche pas

        // Le paragraphe (ouverture, contenu, fermeture) est remplacé par le lecteur
        const lecteur = new state.Token("html_block", "", 0);
        lecteur.content = htmlVideo(video, state.env?.titre);
        lecteur.block = true;
        jetons.splice(i, 3, lecteur);
    }
}

/* ----------------------------------------------------------
   BRANCHEMENT SUR LE MARKDOWN D'ELEVENTY
   (appelé dans eleventy.config.js : amendLibrary("md", …))
   ---------------------------------------------------------- */
export function ameliorerMarkdown(md) {
    // Avant la lecture du texte de chaque bloc
    md.core.ruler.after("block", "titres-decales", decalerTitres);
    md.core.ruler.after("titres-decales", "encadres", creerEncadres);
    // À la fin (texte déjà découpé en gras, italique, liens…)
    md.core.ruler.push("faux-liens", retirerFauxLiens(md));
    md.core.ruler.push("surlignage", surligner);
    md.core.ruler.push("videos", creerVideos);
    md.core.ruler.push("figures", creerFigures);

    // 6. Chaque image du texte est marquée « facultative » (eleventy:optional) : si elle
    // ne peut pas être réduite, elle est retirée proprement au lieu d'arrêter la construction.
    const imageParDefaut = md.renderer.rules.image;
    md.renderer.rules.image = (jetons, i, options, env, moteur) => {
        jetons[i].attrSet("eleventy:optional", "");
        return imageParDefaut(jetons, i, options, env, moteur);
    };
}
