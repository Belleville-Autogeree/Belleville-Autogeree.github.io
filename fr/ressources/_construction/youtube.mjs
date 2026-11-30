/* ==========================================================
   VIDÉOS YOUTUBE – reconnaître un lien et fabriquer le lecteur
   (code de CONSTRUCTION : lu par Eleventy, jamais publié)

   Utilisé pour les ressources (lien d'un document, lien seul
   sur sa ligne dans le corps d'un texte) et pour l'agenda
   (champ « Vidéo », voir fr/calendar/images.11ty.mjs).

   Liens reconnus (avec ou sans www., m., music.) :
     https://www.youtube.com/watch?v=IDENTIFIANT
     https://youtu.be/IDENTIFIANT
     https://www.youtube.com/shorts/IDENTIFIANT
     https://www.youtube.com/embed/IDENTIFIANT (et /live/, /v/)
   Le moment de départ est gardé : ?t=90, ?t=1m30s, &start=90.
   Un autre lien (chaîne, playlist, autre site…) n'est pas une
   vidéo : il reste un simple lien.

   Le lecteur n'est PAS chargé à l'ouverture de la page : on
   affiche la miniature (téléchargée à la construction, servie
   par notre site) avec un bouton lecture. Au clic, fr/video.js
   la remplace par le lecteur youtube-nocookie.com (mode de
   confidentialité renforcée de YouTube). Sans JavaScript, le
   clic ouvre simplement la vidéo sur YouTube.
   ========================================================== */
import { T } from "./reglages.mjs";

const texte = (valeur) => (typeof valeur === "string" ? valeur.trim() : "");

// Échappe un texte pour l'écrire dans du HTML (un titre avec < ou " ne casse rien)
const echapper = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

// « 90 », « 90s », « 1m30s », « 1h2m3s » → nombre de secondes (0 si illisible)
function lireDebut(valeur) {
    const brut = texte(valeur);
    if (/^\d+$/.test(brut)) return Number(brut);
    const r = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/.exec(brut);
    if (!r || !brut) return 0;
    return Number(r[1] ?? 0) * 3600 + Number(r[2] ?? 0) * 60 + Number(r[3] ?? 0);
}

// Un lien YouTube ordinaire → { id, debut } ; tout autre texte → null (jamais d'erreur)
export function lireVideoYoutube(adresse) {
    let url;
    try {
        url = new URL(texte(adresse));
    } catch {
        return null;
    }
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;

    const hote = url.hostname.toLowerCase().replace(/^(www\.|m\.|music\.)/, "");
    let id = null;
    if (hote === "youtu.be") {
        id = url.pathname.split("/")[1];
    } else if (hote === "youtube.com" || hote === "youtube-nocookie.com") {
        if (url.pathname === "/watch") id = url.searchParams.get("v");
        else id = /^\/(?:shorts|embed|live|v)\/([^/]+)/.exec(url.pathname)?.[1];
    }
    // Un identifiant YouTube : 11 caractères (lettres, chiffres, - et _)
    if (!id || !/^[A-Za-z0-9_-]{11}$/.test(id)) return null;

    const debut = lireDebut(url.searchParams.get("t") ?? url.searchParams.get("start"));
    return { id, debut };
}

// Adresses utiles
export const adresseYoutube = ({ id, debut }) => `https://www.youtube.com/watch?v=${id}${debut ? `&t=${debut}s` : ""}`;
export const adresseMiniature = (id) => `https://i.ytimg.com/vi/${id}/hqdefault.jpg`; // existe pour toute vidéo

// Le HTML du lecteur (miniature + bouton lecture), pour les pages des ressources.
// La miniature est une adresse de YouTube : la construction la télécharge et la
// remplace par une copie réduite sur notre site (eleventy-img, voir eleventy.config.js).
// eleventy:optional : si le téléchargement échoue, elle est retirée (fond sombre à la place).
export function htmlVideo({ id, debut }, titre) {
    const nom = echapper(titre || T.video);
    return `<div class="video">`
        + `<a class="video-lien" href="${adresseYoutube({ id, debut })}" data-youtube="${id}" data-debut="${debut || 0}" data-titre="${nom}" target="_blank" rel="noopener">`
        + `<img class="video-miniature" src="${adresseMiniature(id)}" alt="" eleventy:optional>`
        + `<span class="video-bouton" aria-hidden="true"></span>`
        + `<span class="visuellement-masque">${echapper(T.lireVideo(titre || T.video))}</span>`
        + `</a></div>\n`;
}
