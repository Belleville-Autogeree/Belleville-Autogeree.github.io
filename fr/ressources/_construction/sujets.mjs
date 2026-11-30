/* ==========================================================
   SUJETS – la liste unique, partagée par l'agenda et les
   ressources (lue à la CONSTRUCTION du site, jamais publiée).

   Un sujet = un petit fichier .json dans fr/sujets/, créé et
   modifié dans Pages CMS (entrée « Sujets ») :
       { "nom": "Paysage", "couleur": "menthe", "ordre": 3 }
   Son identifiant est le nom du fichier sans .json : « paysage ».
   La couleur est un nom de la palette de fr/couleurs.css.

   Dans les documents (et les événements de l'agenda), le champ
   « sujets » contient ce qu'écrit Pages CMS : le chemin du
   fichier ("fr/sujets/paysage.json"). identifiantSujet() le
   ramène à « paysage ».

   Règles (un sujet mal rempli ne casse jamais le site) :
   - fichier illisible ou sans nom         → sujet ignoré
   - couleur absente ou hors de la palette → couleur neutre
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

// La palette : sert seulement à vérifier que la couleur choisie y existe
const FICHIER_PALETTE = "fr/couleurs.css";

// Renvoie un texte nettoyé, ou "" si la valeur n'est pas un texte
const texte = (valeur) => (typeof valeur === "string" ? valeur.trim() : "");

// "fr/sujets/paysage.json" (ou "paysage", ou "paysage.json") → "paysage" ; sinon ""
export function identifiantSujet(valeur) {
    return texte(valeur).split("/").pop().replace(/\.json$/i, "").trim();
}

// Les noms de couleur de la palette : « --palette-menthe: … » → "menthe".
// null si le fichier est introuvable (on ne vérifie alors rien).
function lirePalette() {
    try {
        const css = readFileSync(path.join(process.cwd(), FICHIER_PALETTE), "utf8");
        return new Set([...css.matchAll(/--palette-([a-z0-9-]+)\s*:/g)].map((r) => r[1]));
    } catch {
        console.warn(`[sujets] Palette introuvable (${FICHIER_PALETTE}) : les couleurs ne sont pas vérifiées.`);
        return null;
    }
}

// Ordre de la liste (= ordre des filtres) : par « ordre », puis par nom.
// Un sujet sans ordre est rangé après ceux qui en ont un.
function comparerSujets(a, b) {
    const ordreA = a.ordre ?? Infinity;
    const ordreB = b.ordre ?? Infinity;
    return (ordreA - ordreB) || a.nom.localeCompare(b.nom, LANGUE);
}

// Lit un fichier de sujet → { valeur, nom, couleur, ordre }, ou null s'il est inutilisable
function lireSujet(dossier, fichier, palette) {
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

    let couleur = texte(brut.couleur);
    if (!couleur) {
        avertir("couleur manquante → couleur neutre");
    } else if (palette && !palette.has(couleur)) {
        avertir(`couleur « ${couleur} » absente de la palette (${FICHIER_PALETTE}) → couleur neutre`);
        couleur = "";
    }

    // Pages CMS peut écrire un nombre, un texte, ou rien du tout
    const ordre = brut.ordre === null || brut.ordre === undefined || brut.ordre === ""
        ? null
        : Number(brut.ordre);

    return {
        valeur: identifiantSujet(fichier),
        nom,
        couleur: couleur || null,                          // null = couleur neutre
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
    // « Signature » du dossier : noms et dates de modification des fichiers (et de la palette)
    const date = (chemin) => (existsSync(chemin) ? statSync(chemin).mtimeMs : 0);
    const signature = JSON.stringify([
        fichiers.map((f) => [f, date(path.join(dossier, f))]),
        date(path.join(process.cwd(), FICHIER_PALETTE)),
    ]);

    if (signature !== memoire.signature) {
        const palette = lirePalette();
        const sujets = fichiers.map((f) => lireSujet(dossier, f, palette)).filter(Boolean);
        memoire = { signature, sujets: sujets.sort(comparerSujets) };
    }
    return memoire.sujets;
}

// Ce qui est publié (index des ressources, fichier de l'agenda) : sans l'ordre, déjà appliqué
export const sujetPublic = ({ valeur, nom, couleur }) => ({ valeur, nom, couleur });
