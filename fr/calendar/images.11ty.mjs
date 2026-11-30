/* ==========================================================
   IMAGES DE L'AGENDA, RÉDUITES → /fr/calendar/images.json
   (code de CONSTRUCTION : lu par Eleventy, jamais publié)

   Les images des événements (champ « Image » de Pages CMS)
   sont publiées telles qu'elles ont été envoyées : certaines
   pèsent plusieurs Mo. À chaque construction du site, Eleventy
   en fabrique des versions réduites (WebP, tailles IMAGES.agenda
   dans reglages.mjs) et écrit ce fichier, qui fait le lien entre
   l'image d'origine et sa version réduite :
     { "/generalitems/images/agenda/affiche.png":
         { "src": "/fr/calendar/img/….webp", "srcset": "…", "largeur": 760, "hauteur": 1013 }, … }
   agenda.js s'en sert pour la fenêtre d'un événement. Une image
   absente de ce fichier est affichée telle quelle, comme avant.

   Règles (une image ne casse jamais la construction) :
   - aucune image n'est refusée, même lourde ;
   - image introuvable ou illisible → signalée dans le journal
     (onglet Actions de GitHub), affichée telle quelle si possible.
   Les données de l'agenda (agenda.json) ne sont pas modifiées.
   ========================================================== */
import path from "node:path";
import { existsSync, readFileSync, statSync } from "node:fs";
import Image from "@11ty/eleventy-img";
import { DOSSIER_SITE, IMAGES } from "../ressources/_construction/reglages.mjs";

// Les fichiers de l'agenda dont on réduit les images (le vrai, et celui des tests : ?test)
const FICHIERS_AGENDA = ["fr/calendar/agenda.json", "fr/calendar/agenda-test.json"];

export const data = {
    permalink: "/fr/calendar/images.json",
    eleventyExcludeFromCollections: true,
};

// Renvoie un texte nettoyé, ou "" si la valeur n'est pas un texte
const texte = (valeur) => (typeof valeur === "string" ? valeur.trim() : "");

// Toutes les images citées dans les fichiers de l'agenda, sans doublon
// (un fichier illisible est simplement sauté : l'agenda le signalera lui-même)
function imagesCitees() {
    const chemins = new Set();
    for (const fichier of FICHIERS_AGENDA) {
        try {
            const donnees = JSON.parse(readFileSync(path.join(process.cwd(), fichier), "utf8"));
            for (const evenement of donnees?.evenements ?? []) {
                if (texte(evenement?.image)) chemins.add(texte(evenement.image));
            }
        } catch {
            // fichier absent ou mal formé : pas d'image à réduire pour lui
        }
    }
    return chemins;
}

// Chemin écrit par Pages CMS ("/generalitems/images/agenda/x.png") → fichier du dépôt,
// ou null s'il n'existe pas (ou s'il essaie de sortir du dépôt)
function fichierDuDepot(chemin) {
    const racine = process.cwd();
    let fichier;
    try {
        fichier = path.join(racine, decodeURIComponent(chemin));
    } catch {
        fichier = path.join(racine, chemin); // un « % » isolé dans le nom : on le prend tel quel
    }
    if (!fichier.startsWith(racine + path.sep)) return null;
    return existsSync(fichier) && statSync(fichier).isFile() ? fichier : null;
}

export async function render() {
    const reduites = {};
    for (const chemin of imagesCitees()) {
        const fichier = fichierDuDepot(chemin);
        if (!fichier) {
            console.warn(`[agenda] Image introuvable (${chemin}) : pas de version réduite.`);
            continue;
        }
        try {
            const versions = (await Image(fichier, {
                widths: IMAGES.agenda,          // jamais agrandie au-delà de sa taille d'origine
                formats: ["webp"],
                outputDir: path.join(DOSSIER_SITE, IMAGES.dossierAgenda),
                urlPath: IMAGES.dossierAgenda,
            })).webp;
            const plusGrande = versions[versions.length - 1];
            reduites[chemin] = {
                src: versions[0].url,
                srcset: versions.map((v) => `${v.url} ${v.width}w`).join(", "),
                largeur: plusGrande.width,      // pour réserver la place avant le chargement
                hauteur: plusGrande.height,
            };
        } catch (erreur) {
            console.warn(`[agenda] Image illisible (${chemin}) : ${erreur.message} → affichée telle quelle.`);
        }
    }
    return JSON.stringify(reduites);
}
