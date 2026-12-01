/* ==========================================================
   ÉVÉNEMENT SPÉCIAL – code partagé par l'accueil et l'agenda
   (chargé AVANT home.js et agenda.js).

   Un événement est « spécial » quand la case « Événement
   spécial » est cochée dans Pages CMS (champ special: true).
   Il est mis en avant par un cercle sur l'accueil et un
   demi-cercle en bas de l'agenda, tant qu'il n'est pas fini.

   Règles :
   - seuls les événements spéciaux EN COURS ou À VENIR comptent
     (heure de Paris) : un événement fini disparaît tout seul ;
   - s'il y en a plusieurs, c'est le DERNIER de la liste de
     Pages CMS qui l'emporte (le dernier ajouté) ;
   - il peut tomber un week-end, après 21h, ou durer plusieurs
     jours : il est quand même mis en avant (même s'il n'a pas
     de place dans la grille de l'agenda) ;
   - un événement spécial mal rempli (pas de titre, dates
     illisibles, fin avant le début) est ignoré, avec un
     message dans la console.

   Ce fichier fournit l'objet EvenementSpecial :
   - choisir(donnees)    → l'événement à montrer, ou null ;
   - texteDate(choisi)   → « Samedi 5 décembre, 18h », « Du 5 au 7 décembre »… ;
   - jourAOuvrir(choisi) → le jour à afficher dans l'agenda ("AAAA-MM-JJ") ;
   - formePicots()       → le contour des picots (pour la variable CSS --forme-picots) ;
   - couleurDe(brut, sujets) et appliquerCouleur(element, …) → le disque prend la
     couleur du premier sujet de l'événement (bleu intense s'il n'en a pas), et le
     titre la couleur qui s'y lit le mieux (jaune, ou bordeaux sur une couleur claire) ;
   - remplir(cercle, choisi), ajusterTitre(cercle) et suivreLaFenetre(cercle) → le titre
     écrit le long du disque, à la taille du texte des autres disques de la page.
   ========================================================== */
"use strict";

const EvenementSpecial = (() => {
    /* ----------------------------------------------------------
       RÉGLAGES (défaut) – modifie ici
       ---------------------------------------------------------- */
    const LANGUE = "fr-FR";
    const FUSEAU = "Europe/Paris";   // les heures de l'agenda sont des heures de Paris
    // Nombre de pointes autour du disque. Avec des pointes longues de 20 % du rayon
    // (--proportion-picots, dans special.css), 56 pointes donnent des triangles
    // isocèles environ 1,8 fois plus hauts que larges. Plus de pointes = plus fines.
    const NB_PICOTS = 56;

    // Titre écrit le long du bord : s'il est trop long pour sa place (data-part-max dans le HTML :
    // la part du tracé qu'il peut occuper), sa taille diminue, jamais en dessous de cette part
    // de sa taille normale ; au-delà, il est coupé avec « … ».
    const TAILLE_MIN_TITRE = 0.55;

    /* ----------------------------------------------------------
       TEXTES – tout est regroupé ici
       ---------------------------------------------------------- */
    const TEXTES = {
        "fr-FR": {
            annonce: "Événement spécial",                              // dans la popup de l'agenda
            // Lu par les lecteurs d'écran sur le cercle (la date n'est pas affichée, mais elle est lue)
            annonceComplete: (titre, date) => `Événement spécial : ${titre}, ${date}`,
            heure: (h, m) => (m ? `${h}h${String(m).padStart(2, "0")}` : `${h}h`), // 18h, 18h30
            leJour: (jour, heure) => `${jour}, ${heure}`,                 // « Samedi 5 décembre, 18h »
            plusieursJours: (debut, fin) => `Du ${debut} au ${fin}`,       // « Du 5 au 7 décembre »
            enCoursJusqua: (heure) => `En ce moment, jusqu'à ${heure}`,    // finit le jour même
            enCoursJusquau: (jour) => `En ce moment, jusqu'au ${jour}`,    // finit un autre jour
        },
    };
    const T = TEXTES[LANGUE];

    /* ----------------------------------------------------------
       DATES
       Toutes les dates sont des textes "AAAA-MM-JJTHH:mm" à l'heure
       de Paris : dans ce format, l'ordre alphabétique est l'ordre
       chronologique, on peut donc les comparer avec < et >.
       ---------------------------------------------------------- */
    const texte = (valeur) => (typeof valeur === "string" ? valeur.trim() : "");

    // "AAAA-MM-JJTHH:mm" d'une date qui existe vraiment → le même texte ; sinon null
    function lireDateHeure(valeur) {
        const r = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(texte(valeur));
        if (!r) return null;
        const [annee, mois, jour, heure, minute] = r.slice(1).map(Number);
        const test = new Date(Date.UTC(annee, mois - 1, jour));
        const existe = test.getUTCFullYear() === annee && test.getUTCMonth() === mois - 1 && test.getUTCDate() === jour;
        return existe && heure <= 23 && minute <= 59 ? r[0] : null;
    }

    // L'heure qu'il est À PARIS, au même format (même si le visiteur est ailleurs)
    function maintenantParis() {
        const format = new Intl.DateTimeFormat("en-CA", {
            timeZone: FUSEAU, year: "numeric", month: "2-digit", day: "2-digit",
            hour: "2-digit", minute: "2-digit", hourCycle: "h23",
        });
        const p = {};
        for (const morceau of format.formatToParts(new Date())) p[morceau.type] = morceau.value;
        return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
    }

    // "2026-12-05T18:30" → objet Date du jour (lu en UTC, affiché en UTC : jamais la veille)
    const jourDe = (dateHeure) => new Date(`${dateHeure.slice(0, 10)}T00:00:00Z`);
    const heureDe = (dateHeure) => T.heure(Number(dateHeure.slice(11, 13)), Number(dateHeure.slice(14, 16)));

    // « samedi 5 décembre », « 5 décembre » ; « 1 décembre » devient « 1er décembre »
    const premierDuMois = (s) => s.replace(/(^|\s)1(\s|$)/, "$11er$2");
    const formatJourLong = new Intl.DateTimeFormat(LANGUE, { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
    const formatJourMois = new Intl.DateTimeFormat(LANGUE, { day: "numeric", month: "long", timeZone: "UTC" });
    const jourLong = (dateHeure) => premierDuMois(formatJourLong.format(jourDe(dateHeure)));
    const jourMois = (dateHeure) => premierDuMois(formatJourMois.format(jourDe(dateHeure)));
    const majuscule = (s) => s.charAt(0).toUpperCase() + s.slice(1);

    // Durée en minutes entre deux "AAAA-MM-JJTHH:mm" (calcul en UTC : pas gêné par les changements d'heure)
    const enMinutes = (dateHeure) => Date.parse(`${dateHeure}:00Z`) / 60000;
    const DUREE_SOIREE = 24 * 60; // moins de 24 h : une soirée qui passe minuit, pas « plusieurs jours »

    /* ----------------------------------------------------------
       CHOIX DE L'ÉVÉNEMENT À METTRE EN AVANT
       ---------------------------------------------------------- */
    const estSpecial = (brut) => brut?.special === true || brut?.special === "true";

    // donnees = contenu de agenda.json. Renvoie null, ou
    // { index, brut, titre, debut, fin, enCours } (debut et fin : "AAAA-MM-JJTHH:mm")
    function choisir(donnees) {
        if (!Array.isArray(donnees?.evenements)) return null;
        const maintenant = maintenantParis();
        let choisi = null;

        donnees.evenements.forEach((brut, index) => {
            if (!estSpecial(brut)) return;
            const titre = texte(brut.titre);
            const ignorer = (raison) => console.warn(`[spécial] Événement n°${index + 1}${titre ? ` (« ${titre} »)` : ""} ignoré : ${raison}.`, brut);

            const debut = lireDateHeure(brut.debut);
            const fin = lireDateHeure(brut.fin);
            if (!titre) return ignorer("titre manquant");
            if (!debut || !fin) return ignorer("date de début ou de fin illisible");
            if (fin <= debut) return ignorer("la fin est avant ou égale au début");
            if (fin <= maintenant) return; // déjà fini : il n'est plus mis en avant

            // Plus bas dans la liste = ajouté plus tard : il remplace le précédent
            choisi = { index, brut, titre, debut, fin, enCours: debut <= maintenant };
        });
        return choisi;
    }

    // La date affichée dans le cercle :
    //   à venir, sur une journée ou une soirée  → « Samedi 5 décembre, 18h »
    //   à venir, sur plusieurs jours            → « Du 5 au 7 décembre »
    //   en cours                                → « En ce moment, jusqu'à 2h » / « …jusqu'au lundi 7 décembre »
    function texteDate({ debut, fin, enCours }) {
        // Une soirée qui passe minuit (moins de 24 h) se lit comme un seul jour
        const surUnJour = enMinutes(fin) - enMinutes(debut) < DUREE_SOIREE;
        if (enCours) {
            return surUnJour ? T.enCoursJusqua(heureDe(fin)) : T.enCoursJusquau(jourLong(fin));
        }
        if (surUnJour) return T.leJour(majuscule(jourLong(debut)), heureDe(debut));

        // Plusieurs jours : « Du 5 au 7 décembre », ou « Du 30 novembre au 2 décembre »
        const memeMois = debut.slice(0, 7) === fin.slice(0, 7);
        const premier = memeMois ? premierDuMois(String(Number(debut.slice(8, 10)))) : jourMois(debut);
        return T.plusieursJours(premier, jourMois(fin));
    }

    /* ----------------------------------------------------------
       CONTOUR DES PICOTS
       Une étoile de NB_PICOTS pointes collées les unes aux autres :
       les creux sont sur le bord du disque, les pointes dépassent
       de --longueur-picots. Chaque point est calculé par le navigateur
       à partir de variables CSS (voir special.css) :
         --special-cx, --special-cy : centre du disque
         --rayon-special            : rayon (il grandit au survol sur l'accueil)
         --longueur-picots          : longueur des pointes, proportionnelle au rayon :
                                      en grandissant, elles gardent leur forme
         --rotation-picots          : angle (il tourne : les picots tournent)
       Seul le CONTOUR tourne : le grain, lui, reste immobile,
       comme sur les autres disques.
       ---------------------------------------------------------- */
    function formePicots() {
        const pas = 360 / (2 * NB_PICOTS); // angle entre un creux et la pointe suivante
        const points = [];
        for (let i = 0; i < 2 * NB_PICOTS; i++) {
            const rayon = i % 2 === 0
                ? "var(--rayon-special)"                                  // creux, sur le bord du disque
                : "(var(--rayon-special) + var(--longueur-picots))";      // pointe
            const angle = `var(--rotation-picots) + ${(i * pas).toFixed(2)}deg`;
            points.push(`calc(var(--special-cx) + cos(${angle}) * ${rayon}) calc(var(--special-cy) + sin(${angle}) * ${rayon})`);
        }
        return `polygon(${points.join(", ")})`;
    }

    // Le jour à ouvrir dans l'agenda : celui du début, ou aujourd'hui s'il a déjà commencé
    // (un événement de plusieurs jours en cours) → "AAAA-MM-JJ"
    const jourAOuvrir = ({ debut, enCours }) => (enCours ? maintenantParis() : debut).slice(0, 10);

    /* ----------------------------------------------------------
       COULEUR DU DISQUE
       Celle du premier sujet de l'événement (comme sa carte dans
       l'agenda). Sans sujet, ou si la liste des sujets n'a pas pu
       être lue : le bleu intense par défaut (couleurs.css).
       ---------------------------------------------------------- */

    // brut : l'événement (agenda.json) ; donneesSujets : le contenu de /fr/sujets.json.
    // → { couleur: "#rrggbb" ou null }
    function couleurDe(brut, donneesSujets) {
        const connus = new Map((Array.isArray(donneesSujets?.sujets) ? donneesSujets.sujets : [])
            .map((s) => [texte(s?.valeur), s]));
        const liste = Array.isArray(brut?.sujets) ? brut.sujets : [brut?.sujets];
        for (const valeur of liste) {
            // Pages CMS écrit "fr/sujets/paysage.json" → "paysage" ; un sujet inconnu est sauté
            const sujet = connus.get(texte(valeur).split("/").pop().replace(/\.json$/i, "").trim());
            if (!sujet) continue;
            return { couleur: HEXA.test(texte(sujet.couleur)) ? texte(sujet.couleur) : null };
        }
        return { couleur: null };
    }

    // Applique cette couleur au cercle (élément .special). Le titre est jaune ; sur une couleur
    // claire où le bordeaux se lit mieux, il passe en bordeaux (classe sur-couleur-claire, special.css).
    function appliquerCouleur(element, { couleur }) {
        if (couleur) element.style.setProperty("--couleur-special", couleur);
        else element.style.removeProperty("--couleur-special");      // bleu intense par défaut
        element.classList.toggle("sur-couleur-claire", Boolean(couleur) && bordeauxPlusLisible(element, couleur));
    }

    /* ----------------------------------------------------------
       COULEUR DU TITRE : JAUNE OU BORDEAUX
       Les deux couleurs possibles sont dans couleurs.css
       (--couleur-texte-special, --couleur-texte-special-sur-clair).
       On garde celle qui contraste le plus avec le disque, d'après
       le calcul de contraste des règles d'accessibilité du web
       (WCAG) : de 1 (aucun contraste) à 21 (noir sur blanc).
       ---------------------------------------------------------- */
    const HEXA = /^#[0-9a-f]{6}$/i;

    // "#rrggbb" → luminosité perçue, de 0 (noir) à 1 (blanc)
    function luminance(hexa) {
        const [r, g, b] = [1, 3, 5].map((debut) => {
            const c = parseInt(hexa.slice(debut, debut + 2), 16) / 255;
            return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
        });
        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    }

    function contraste(hexa1, hexa2) {
        const [claire, foncee] = [luminance(hexa1), luminance(hexa2)].sort((a, b) => b - a);
        return (claire + 0.05) / (foncee + 0.05);
    }

    function bordeauxPlusLisible(element, couleurDisque) {
        const style = getComputedStyle(element);
        const jaune = style.getPropertyValue("--couleur-texte-special").trim();
        const bordeaux = style.getPropertyValue("--couleur-texte-special-sur-clair").trim();
        if (!HEXA.test(jaune) || !HEXA.test(bordeaux)) return false; // couleurs.css mal écrit : on garde le jaune
        return contraste(couleurDisque, bordeaux) > contraste(couleurDisque, jaune);
    }

    /* ----------------------------------------------------------
       TITRE ÉCRIT LE LONG DU DISQUE
       Dans le HTML de chaque page, le cercle contient :
         .special-annonce      : le texte complet, lu par les lecteurs d'écran
         svg.special-courbe    : un tracé (path) et le titre (text > textPath)
       ---------------------------------------------------------- */

    // Remplit le cercle avec l'événement choisi (à appeler AVANT de le rendre visible)
    function remplir(cercle, choisi) {
        cercle.querySelector(".special-annonce").textContent = T.annonceComplete(choisi.titre, texteDate(choisi));
        cercle.querySelector(".special-courbe textPath").dataset.titre = choisi.titre;
    }

    // Combien de pixels à l'écran vaut une unité du dessin d'un svg (son viewBox) ; 0 s'il n'est pas affiché
    function pixelsParUnite(svg) {
        const boite = svg.getBoundingClientRect();
        const dessin = svg.viewBox.baseVal;
        if (!dessin?.width || !dessin?.height) return 0;
        return Math.min(boite.width / dessin.width, boite.height / dessin.height);
    }

    // La taille normale du titre : la même À L'ÉCRAN que le texte d'un autre disque de la page,
    // désigné dans le HTML par l'attribut data-taille-comme du svg (ex. ".lien-1 text" = « Ressources »).
    // Les deux dessins n'ont pas la même échelle : on passe par la taille en pixels.
    // → taille en unités du dessin du cercle, ou null (on garde alors la taille écrite dans le CSS)
    function tailleDeReference(svgCercle) {
        const selecteur = svgCercle.dataset.tailleComme;
        const reference = selecteur ? document.querySelector(selecteur) : null;
        if (!reference?.ownerSVGElement) return null;
        const echelleReference = pixelsParUnite(reference.ownerSVGElement);
        const echelleCercle = pixelsParUnite(svgCercle);
        if (!echelleReference || !echelleCercle) return null;
        return parseFloat(getComputedStyle(reference).fontSize) * echelleReference / echelleCercle;
    }

    // Écrit le titre et ajuste sa taille pour qu'il tienne sur le tracé.
    // À appeler une fois le cercle VISIBLE (sinon le texte n'a pas de longueur),
    // quand les polices sont chargées (la longueur du texte change avec la police),
    // et quand la fenêtre change de taille (voir suivreLaFenetre).
    function ajusterTitre(cercle) {
        const svgCercle = cercle.querySelector(".special-courbe");
        const texteSvg = svgCercle.querySelector("text");
        const chemin = svgCercle.querySelector("path");
        const textPath = texteSvg.querySelector("textPath");
        const titre = textPath.dataset.titre ?? "";

        textPath.textContent = titre;
        texteSvg.style.removeProperty("font-size");
        const tailleNormale = tailleDeReference(svgCercle);
        if (tailleNormale) texteSvg.style.fontSize = `${tailleNormale}px`;
        const longueurMax = chemin.getTotalLength() * Number(texteSvg.dataset.partMax || 0.75);
        const longueur = texteSvg.getComputedTextLength();
        if (!longueur || longueur <= longueurMax) return; // pas affiché, ou il tient déjà

        // Trop long : on le rapetisse petit à petit (5 % à chaque fois) jusqu'à ce qu'il tienne,
        // sans descendre sous la taille minimum. (La longueur d'un texte ne suit pas exactement
        // sa taille : un seul calcul « au prorata » peut laisser dépasser une fraction de pixel.)
        let taille = parseFloat(getComputedStyle(texteSvg).fontSize);
        const tailleMin = taille * TAILLE_MIN_TITRE;
        while (texteSvg.getComputedTextLength() > longueurMax && taille > tailleMin) {
            taille = Math.max(taille * 0.95, tailleMin);
            texteSvg.style.fontSize = `${taille}px`;
        }

        // S'il ne tient toujours pas à la taille minimum : coupé, avec « … »
        let coupe = titre;
        while (texteSvg.getComputedTextLength() > longueurMax && coupe.length > 1) {
            coupe = coupe.slice(0, -1).trimEnd();
            textPath.textContent = `${coupe}…`;
        }
    }

    // À appeler une fois par page : quand la fenêtre change de taille (téléphone tourné,
    // fenêtre agrandie…), les disques aussi, et le titre est réajusté (une fois par image affichée).
    function suivreLaFenetre(cercle) {
        let prevu = false;
        window.addEventListener("resize", () => {
            if (prevu) return;
            prevu = true;
            requestAnimationFrame(() => {
                prevu = false;
                if (!cercle.hidden) ajusterTitre(cercle);
            });
        });
    }

    return { choisir, texteDate, formePicots, jourAOuvrir, couleurDe, appliquerCouleur, remplir, ajusterTitre, suivreLaFenetre, T };
})();
