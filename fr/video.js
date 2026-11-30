/* ==========================================================
   VIDÉOS YOUTUBE – code partagé (pages des ressources, agenda)

   Une vidéo s'affiche d'abord comme une MINIATURE avec un
   bouton lecture (rien n'est demandé à YouTube). Au clic, la
   miniature est remplacée par le lecteur de youtube-nocookie.com
   (mode de confidentialité renforcée de YouTube), qui démarre.

   Le HTML d'une vidéo (fabriqué à la construction pour les
   ressources, par Video.creer() pour l'agenda) :
     <div class="video">
       <a class="video-lien" href="(la vidéo sur YouTube)"
          data-youtube="IDENTIFIANT" data-debut="0" data-titre="…">
         <img class="video-miniature" …> (si elle a pu être téléchargée)
         <span class="video-bouton"></span>
       </a>
     </div>
   Sans JavaScript (ou Ctrl + clic), le lien ouvre YouTube.
   ========================================================== */
"use strict";

const Video = (() => {
    /* ----------------------------------------------------------
       RÉGLAGES ET TEXTES
       ---------------------------------------------------------- */
    const LECTEUR = "https://www.youtube-nocookie.com/embed/"; // mode de confidentialité renforcée
    const TEXTES = {
        "fr-FR": {
            video: "Vidéo YouTube",
            lireVideo: (titre) => `Lire la vidéo : ${titre} (YouTube)`, // lu par les lecteurs d'écran
            lecteur: (titre) => `Vidéo YouTube : ${titre}`,             // nom du lecteur
        },
    };
    const T = TEXTES["fr-FR"];

    const ID_VALIDE = /^[A-Za-z0-9_-]{11}$/;

    // Adresse du lecteur : démarre tout de suite, au bon moment, sans vidéos d'autres chaînes à la fin
    function adresseLecteur(id, debut) {
        const parametres = new URLSearchParams({ autoplay: "1", rel: "0" });
        if (debut > 0) parametres.set("start", String(debut));
        return `${LECTEUR}${id}?${parametres}`;
    }

    // Remplace la miniature par le lecteur
    function lancer(lien) {
        const id = lien.dataset.youtube;
        if (!ID_VALIDE.test(id ?? "")) return false;
        const lecteur = document.createElement("iframe");
        lecteur.className = "video-lecteur";
        lecteur.src = adresseLecteur(id, Number(lien.dataset.debut) || 0);
        lecteur.title = T.lecteur(lien.dataset.titre || T.video);
        lecteur.allow = "autoplay; encrypted-media; picture-in-picture; fullscreen";
        lecteur.allowFullscreen = true;
        lecteur.referrerPolicy = "strict-origin-when-cross-origin";
        lien.replaceWith(lecteur);
        lecteur.focus();
        return true;
    }

    // Un seul écouteur pour toute la page (même pour les vidéos ajoutées plus tard, dans l'agenda)
    document.addEventListener("click", (e) => {
        const lien = e.target.closest?.(".video-lien[data-youtube]");
        if (!lien) return;
        // Ctrl + clic, clic du milieu… : on laisse le navigateur ouvrir YouTube dans un onglet
        if (e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
        if (lancer(lien)) e.preventDefault();
    });

    /* ----------------------------------------------------------
       FABRIQUER UNE VIDÉO (pour l'agenda)
       { id, debut, adresse, titre, miniature: { src, srcset, largeur, hauteur } ou null }
       ---------------------------------------------------------- */
    function creer({ id, debut = 0, adresse, titre, miniature }) {
        const bloc = document.createElement("div");
        bloc.className = "video";

        const lien = document.createElement("a");
        lien.className = "video-lien";
        lien.href = adresse;
        lien.target = "_blank";
        lien.rel = "noopener";
        lien.dataset.youtube = id;
        lien.dataset.debut = String(debut || 0);
        lien.dataset.titre = titre || T.video;

        if (miniature) {
            const image = document.createElement("img");
            image.className = "video-miniature";
            image.src = miniature.src;
            if (miniature.srcset) image.srcset = miniature.srcset;
            image.sizes = "(min-width: 420px) 340px, calc(92vw - 40px)";
            image.alt = "";
            image.loading = "lazy";
            // Miniature qui ne se charge pas : on la retire (le fond sombre reste, avec le bouton)
            image.addEventListener("error", () => image.remove(), { once: true });
            lien.append(image);
        }

        const bouton = document.createElement("span");
        bouton.className = "video-bouton";
        bouton.setAttribute("aria-hidden", "true");
        const nom = document.createElement("span");
        nom.className = "visuellement-masque";
        nom.textContent = T.lireVideo(titre || T.video);
        lien.append(bouton, nom);

        bloc.append(lien);
        return bloc;
    }

    return { creer };
})();
