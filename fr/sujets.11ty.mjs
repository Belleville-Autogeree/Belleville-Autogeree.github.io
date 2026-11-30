/* ==========================================================
   LISTE DES SUJETS → /fr/sujets.json
   Fabriqué par Eleventy à chaque construction, à partir des
   fichiers de fr/sujets/ (gérés dans Pages CMS). L'agenda lit
   ce fichier pour connaître le nom et la couleur de chaque
   sujet (la page Ressources les trouve dans son index.json).

   Forme du fichier (sujets déjà triés) :
   { "sujets": [{ "valeur": "paysage", "nom": "Paysage", "couleur": "menthe" }, …] }
   « couleur » est un nom de la palette (fr/couleurs.css), ou null.
   ========================================================== */
import { lireSujets, sujetPublic } from "./ressources/_construction/sujets.mjs";

export const data = {
    permalink: "/fr/sujets.json",
    eleventyExcludeFromCollections: true,
};

export function render() {
    return JSON.stringify({ sujets: lireSujets().map(sujetPublic) });
}
