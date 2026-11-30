/* ==========================================================
   IMAGES ET VIDÉOS DE L'AGENDA → /fr/calendar/images.json
   (code de CONSTRUCTION : lu par Eleventy, jamais publié)

   1. IMAGES (champ « Image » de Pages CMS). Elles sont publiées
      telles qu'elles ont été envoyées : certaines pèsent plusieurs
      Mo. À chaque construction, Eleventy en fabrique des versions
      réduites (WebP, tailles IMAGES.agenda dans reglages.mjs).
   2. VIDÉOS (champ « Vidéo »). Un lien YouTube est reconnu (voir
      ressources/_construction/youtube.mjs) et sa miniature est
      téléchargée et réduite ici : la page de l'agenda ne demande
      rien à YouTube avant le clic sur « lecture ».

   Le fichier fait le lien entre ce qui est écrit dans agenda.json
   et ce qui a été fabriqué :
     { "images": { "/generalitems/images/agenda/affiche.png":
                     { "src": "/fr/calendar/img/….webp", "srcset": "…", "largeur": 760, "hauteur": 1013 } },
       "videos": { "https://youtu.be/…":
                     { "id": "…", "debut": 0, "adresse": "https://www.youtube.com/watch?v=…",
                       "miniature": { "src", "srcset", "largeur", "hauteur" } ou null } } }
   agenda.js s'en sert pour la fenêtre d'un événement. Une image
   absente est affichée telle quelle ; un lien vidéo absent (pas
   YouTube) est affiché comme un simple lien.

   Règles (rien ne casse jamais la construction) :
   - aucune image n'est refusée, même lourde ;
   - image introuvable ou illisible, miniature impossible à
     télécharger → signalée dans le journal (onglet Actions).
   Les données de l'agenda (agenda.json) ne sont pas modifiées.
   ========================================================== */
import path from "node:path";
import { existsSync, readFileSync, statSync } from "node:fs";
import Image from "@11ty/eleventy-img";
import { DOSSIER_SITE, IMAGES } from "../ressources/_construction/reglages.mjs";
import { lireVideoYoutube, adresseYoutube, adresseMiniature } from "../ressources/_construction/youtube.mjs";

// Les fichiers de l'agenda dont on réduit les images (le vrai, et celui des tests : ?test)
const FICHIERS_AGENDA = ["fr/calendar/agenda.json", "fr/calendar/agenda-test.json"];

export const data = {
    permalink: "/fr/calendar/images.json",
    eleventyExcludeFromCollections: true,
};

// Renvoie un texte nettoyé, ou "" si la valeur n'est pas un texte
const texte = (valeur) => (typeof valeur === "string" ? valeur.trim() : "");

// Toutes les valeurs d'un champ (« image », « video ») dans les fichiers de l'agenda, sans doublon
// (un fichier illisible est simplement sauté : l'agenda le signalera lui-même)
function valeursCitees(champ) {
    const valeurs = new Set();
    for (const fichier of FICHIERS_AGENDA) {
        try {
            const donnees = JSON.parse(readFileSync(path.join(process.cwd(), fichier), "utf8"));
            for (const evenement of donnees?.evenements ?? []) {
                if (texte(evenement?.[champ])) valeurs.add(texte(evenement[champ]));
            }
        } catch {
            // fichier absent ou mal formé : rien à fabriquer pour lui
        }
    }
    return valeurs;
}

// Réduit une image (fichier du dépôt, ou adresse sur Internet) → { src, srcset, largeur, hauteur }
async function reduire(source) {
    const versions = (await Image(source, {
        widths: IMAGES.agenda,          // jamais agrandie au-delà de sa taille d'origine
        formats: ["webp"],
        outputDir: path.join(DOSSIER_SITE, IMAGES.dossierAgenda),
        urlPath: IMAGES.dossierAgenda,
    })).webp;
    const plusGrande = versions[versions.length - 1];
    return {
        src: versions[0].url,
        srcset: versions.map((v) => `${v.url} ${v.width}w`).join(", "),
        largeur: plusGrande.width,      // pour réserver la place avant le chargement
        hauteur: plusGrande.height,
    };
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
    // 1. Les images des événements
    const images = {};
    for (const chemin of valeursCitees("image")) {
        const fichier = fichierDuDepot(chemin);
        if (!fichier) {
            console.warn(`[agenda] Image introuvable (${chemin}) : pas de version réduite.`);
            continue;
        }
        try {
            images[chemin] = await reduire(fichier);
        } catch (erreur) {
            console.warn(`[agenda] Image illisible (${chemin}) : ${erreur.message} → affichée telle quelle.`);
        }
    }

    // 2. Les vidéos : seuls les liens YouTube sont gardés (les autres restent de simples liens)
    const videos = {};
    for (const adresse of valeursCitees("video")) {
        const video = lireVideoYoutube(adresse);
        if (!video) {
            console.warn(`[agenda] Lien vidéo qui n'est pas une vidéo YouTube (${adresse}) → affiché comme un simple lien.`);
            continue;
        }
        let miniature = null;
        try {
            miniature = await reduire(adresseMiniature(video.id)); // téléchargée chez YouTube, ici, une fois
        } catch (erreur) {
            console.warn(`[agenda] Miniature de la vidéo ${video.id} indisponible (${erreur.message}) → fond sombre.`);
        }
        videos[adresse] = { id: video.id, debut: video.debut, adresse: adresseYoutube(video), miniature };
    }

    return JSON.stringify({ images, videos });
}
