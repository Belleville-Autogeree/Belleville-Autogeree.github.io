/* ==========================================================
   SUJETS – la liste unique, partagée par l'agenda et les
   ressources (lue à la CONSTRUCTION du site, jamais publiée).

   Un sujet = un petit fichier .json dans fr/sujets/, créé et
   modifié dans Pages CMS (entrée « Sujets ») :
       { "nom": "Paysage", "couleur": "#9fe2bf", "ordre": 3,
         "masquer_filtres": false }
   Son identifiant est le nom du fichier sans .json : « paysage ».

   Dans les documents (et les événements de l'agenda), le champ
   « sujets » contient ce qu'écrit Pages CMS : le chemin du
   fichier ("fr/sujets/paysage.json"). identifiantSujet() le
   ramène à « paysage ».

   Règles (un sujet mal rempli ne casse jamais le site) :
   - fichier illisible ou sans nom         → sujet ignoré
   - couleur absente ou mal écrite         → couleur neutre
   - couleur foncée                        → texte clair sur les cartes
   - ordre absent                          → rangé après les autres
   - sujet supprimé mais encore cité       → ignoré là où il est cité
   Chaque problème est écrit dans le journal de construction
   (onglet Actions de GitHub), avec le nom du fichier.
   ========================================================== */
import path from "node:path";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { LANGUE } from "./reglages.mjs";

// Dossier des sujets (= path de l'entrée « sujets » dans .pages.yml)
export const DOSSIER_SUJETS = "fr/sujets";

// Les deux couleurs possibles pour le texte posé sur la couleur d'un sujet.
// ⚠️ Mêmes valeurs que --couleur-texte-carte (agenda.css) et
// --couleur-texte-sur-sujet-fonce (couleurs.css).
const TEXTE_SOMBRE = "#2b1a1f";
const TEXTE_CLAIR = "#f5f9a3";

// Renvoie un texte nettoyé, ou "" si la valeur n'est pas un texte
const texte = (valeur) => (typeof valeur === "string" ? valeur.trim() : "");

// "fr/sujets/paysage.json" (ou "paysage", ou "paysage.json") → "paysage" ; sinon ""
export function identifiantSujet(valeur) {
    return texte(valeur).split("/").pop().replace(/\.json$/i, "").trim();
}

// Code couleur saisi dans Pages CMS → "#rrggbb" (minuscules), ou null s'il est mal écrit.
// Accepte « #9fe2bf », « #9FE2BF », « 9fe2bf » et la forme courte « #9e7 ».
function lireCouleur(valeur) {
    const r = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(texte(valeur));
    if (!r) return null;
    const chiffres = r[1].length === 3 ? [...r[1]].map((c) => c + c).join("") : r[1];
    return `#${chiffres.toLowerCase()}`;
}

// Luminance d'une couleur "#rrggbb" (0 = noir, 1 = blanc), selon la formule des normes d'accessibilité
function luminance(hexa) {
    const [r, v, b] = [1, 3, 5].map((i) => {
        const c = parseInt(hexa.slice(i, i + 2), 16) / 255;
        return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * v + 0.0722 * b;
}

// Contraste entre deux couleurs (de 1 à 21 : plus c'est haut, plus c'est lisible)
const contraste = (a, b) => {
    const [la, lb] = [luminance(a), luminance(b)];
    return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
};

// Vrai si un texte clair est plus lisible qu'un texte sombre sur cette couleur
const estFoncee = (couleur) => contraste(couleur, TEXTE_CLAIR) > contraste(couleur, TEXTE_SOMBRE);

// Ordre de la liste (= ordre des filtres) : par « ordre », puis par nom.
// Un sujet sans ordre est rangé après ceux qui en ont un.
function comparerSujets(a, b) {
    const ordreA = a.ordre ?? Infinity;
    const ordreB = b.ordre ?? Infinity;
    return (ordreA - ordreB) || a.nom.localeCompare(b.nom, LANGUE);
}

// Lit un fichier de sujet → { valeur, nom, couleur, fonce, masque, ordre }, ou null s'il est inutilisable
function lireSujet(dossier, fichier) {
    const avertir = (message) => console.warn(`[sujets] ${fichier} : ${message}.`);

    let brut;
    try {
        brut = JSON.parse(readFileSync(path.join(dossier, fichier), "utf8"));
    } catch (erreur) {
        avertir(`fichier illisible (${erreur.message}) → sujet ignoré`);
        return null;
    }

    const nom = texte(brut?.nom);
    if (!nom) {
        avertir("nom manquant → sujet ignoré");
        return null;
    }

    const couleur = lireCouleur(brut.couleur);
    if (!couleur) {
        const saisie = texte(brut.couleur);
        avertir(saisie ? `code couleur mal écrit (« ${saisie} », attendu par exemple #9fe2bf) → couleur neutre` : "couleur manquante → couleur neutre");
    }

    // Pages CMS peut écrire un nombre, un texte, ou rien du tout
    const ordre = brut.ordre === null || brut.ordre === undefined || brut.ordre === ""
        ? null
        : Number(brut.ordre);

    return {
        valeur: identifiantSujet(fichier),
        nom,
        couleur,                                            // "#9fe2bf", ou null = couleur neutre
        fonce: couleur ? estFoncee(couleur) : false,        // vrai = texte clair sur cette couleur
        masque: brut.masquer_filtres === true || brut.masquer_filtres === "true", // caché des filtres de Ressources
        ordre: Number.isFinite(ordre) ? ordre : null,
    };
}

/* ----------------------------------------------------------
   LA LISTE DES SUJETS, triée
   Elle est relue seulement si un fichier du dossier a changé
   (utile avec npm run local) : les avertissements ne sont
   donc écrits qu'une fois par changement.
   ---------------------------------------------------------- */
let memoire = { signature: null, sujets: [] };

export function lireSujets() {
    const dossier = path.join(process.cwd(), DOSSIER_SUJETS);
    if (!existsSync(dossier)) {
        console.warn(`[sujets] Dossier ${DOSSIER_SUJETS} introuvable : aucun sujet.`);
        return [];
    }

    const fichiers = readdirSync(dossier).filter((f) => f.toLowerCase().endsWith(".json")).sort();
    // « Signature » du dossier : noms et dates de modification des fichiers
    const signature = JSON.stringify(fichiers.map((f) => [f, statSync(path.join(dossier, f)).mtimeMs]));

    if (signature !== memoire.signature) {
        const sujets = fichiers.map((f) => lireSujet(dossier, f)).filter(Boolean);
        memoire = { signature, sujets: sujets.sort(comparerSujets) };
    }
    return memoire.sujets;
}

// Ce qui est publié (index des ressources, fichier de l'agenda) : sans l'ordre, déjà appliqué
export const sujetPublic = ({ valeur, nom, couleur, fonce, masque }) => ({ valeur, nom, couleur, fonce, masque });
