/* ==========================================================
   AGENDA – script
   Étape 1 : grille vide (heures + traits)
   Étape 2 : chargement des données et placement des cartes
   Étapes 3 et 4 : navigation (semaines, jours, adresse) et 5 / 3 / 1 jours selon la largeur.
   Le samedi et le dimanche ne sont jamais affichés.
   Sujets : la couleur d'une carte est celle de son PREMIER sujet
   (liste gérée dans Pages CMS, lue dans /fr/sujets.json) ; sans
   sujet, couleur neutre. Le type est écrit en petite étiquette.
   ========================================================== */
"use strict";

/* ----------------------------------------------------------
   RÉGLAGES (défaut) – modifie ici
   ---------------------------------------------------------- */
const LANGUE = "fr-FR";          // "en-GB" pour la version anglaise
const FUSEAU = "Europe/Paris";   // les heures du fichier sont des heures de Paris
const HEURE_DEBUT = 9;           // première heure de la grille
const HEURE_FIN = 21;            // dernière heure (bas de la grille)
const MINUTES_PAR_TRANCHE = 15;  // finesse de la grille (doit diviser 60)
const DUREE_COMPACTE = 45;       // en minutes : en dessous, carte compacte (titre + horaire)

// Importance d'un événement (champ « importance » de Pages CMS ; absent = normal).
// Elle se voit à la FORME de la carte, calculée d'après sa taille réelle :
// les dents gardent la même taille sur une carte haute ou compacte.
//   pas          : largeur d'une dent (en pixels)
//   profondeur   : hauteur d'une dent (en pixels)
//   debord       : de combien la forme dépasse de la carte, de chaque côté
//                  (= profondeur : dents vers l'extérieur ; 0 : dents vers l'intérieur, dans la marge)
//   irregularite : 0 = dents toutes pareilles ; 1 = très inégales et en désordre (façon bulle de BD)
const IMPORTANCES = ["normal", "important", "tres-important"];
const FORMES = {
    // normal : pas de forme spéciale (rectangle aux coins arrondis, comme avant)
    important: { pas: 16, profondeur: 9, debord: 9, irregularite: 0 },             // zigzag régulier, qui dépasse un peu
    "tres-important": { pas: 26, profondeur: 22, debord: 22, irregularite: 0.9 },  // grandes pointes en désordre
};
const PART_MAX_DENTS = 0.15; // dents vers l'intérieur : au plus 15 % de la hauteur de la carte (lisible en version compacte)
const TYPES_CONNUS = [
    "reunion", "atelier", "manif", "formation",
    "conference", "table-ronde", "discussion", "intervention",
    "moment-festif",
]; // = valeurs du champ type dans .pages.yml (leur nom affiché est dans TEXTES)

// Nombre de jours affichés : le plus grand de cette liste pour lequel chaque
// colonne garde au moins LARGEUR_MIN_COLONNE pixels (sinon les cartes deviennent illisibles).
const LARGEUR_MIN_COLONNE = 150;     // en pixels
const JOURS_PAR_SEMAINE = 5;         // du lundi au vendredi (week-end jamais affiché)
const NB_JOURS_POSSIBLES = [5, 3, 1];

// Fichiers de données, dans le même dossier que la page (fr/calendar/).
// Pour utiliser le fichier de test, ajoute ?test à l'adresse : /fr/calendar/agenda.html?test
const FICHIER_DONNEES = "agenda.json";
const FICHIER_TEST = "agenda-test.json";
const MODE_TEST = new URLSearchParams(location.search).has("test");

// Liste des sujets (nom et couleur), fabriquée par Eleventy à chaque publication.
// S'il manque, l'agenda s'affiche quand même, avec des cartes de couleur neutre.
const FICHIER_SUJETS = "../sujets.json";

// Versions réduites des images des événements, et vidéos YouTube reconnues (avec leur miniature),
// fabriquées par Eleventy à chaque publication (voir images.11ty.mjs). S'il manque, les images
// s'affichent telles qu'elles ont été envoyées, et les vidéos comme de simples liens.
const FICHIER_IMAGES = "images.json";
// Largeur de l'image dans la fenêtre : 340 px sur ordinateur, presque tout l'écran sur téléphone
const TAILLES_IMAGE_POPUP = "(min-width: 420px) 340px, calc(92vw - 40px)";

// Arrivée depuis le cercle de l'accueil : agenda.html?special#2026-12-05
// → la popup de l'événement spécial s'ouvre toute seule
const PARAMETRE_SPECIAL = "special";

/* ----------------------------------------------------------
   TEXTES DE L'INTERFACE – tout est regroupé ici.
   Pour l'anglais : ajouter une entrée "en-GB" et changer LANGUE.
   ---------------------------------------------------------- */
const TEXTES = {
    "fr-FR": {
        heure: (h) => `${h}h`,                 // libellé de la colonne des heures : « 9h »
        demiHeure: "30",                       // libellé d'une demi-heure
        horaire: (minutes) => {                // 630 → « 10h30 », 600 → « 10h »
            const h = Math.floor(minutes / 60);
            const m = minutes % 60;
            return m ? `${h}h${String(m).padStart(2, "0")}` : `${h}h`;
        },
        plage: (debut, fin) => `${debut} – ${fin}`, // « 10h – 11h30 »
        quoi: "Quoi ?",
        qui: "Qui ?",
        ou: "Où ?",
        sujets: "Sujets",                      // ligne de la popup : « Occupation école · Réflexion »
        voirVideo: "Voir la vidéo",            // lien vers une vidéo qui n'est pas sur YouTube
        nouvelOnglet: "(s'ouvre dans un nouvel onglet)",
        rienDePrevu: "Rien de prévu ce jour-là",
        erreurChargement: "Impossible de charger l'agenda pour le moment. Réessaie dans quelques minutes.",
        modeTest: "Données de test",

        // Popup
        fermer: "Fermer",
        // « lundi 9 novembre, 10h – 11h30 »
        dateEtHoraire: (jour, plage) => `${jour}, ${plage}`,
        // Événement spécial sur plusieurs jours : « du samedi 5 décembre, 18h, au dimanche 6 décembre, 2h »
        dateSurPlusieursJours: (jourDebut, heureDebut, jourFin, heureFin) =>
            `du ${jourDebut}, ${heureDebut}, au ${jourFin}, ${heureFin}`,
        // Nom affiché de chaque type (étiquette de la carte et popup)
        types: {
            reunion: "Réunion",
            atelier: "Atelier",
            manif: "Manif",
            formation: "Formation",
            conference: "Conférence",
            "table-ronde": "Table ronde",
            discussion: "Discussion",
            intervention: "Intervention",
            "moment-festif": "Moment festif",
        },
        // Importance, écrite en toutes lettres dans la popup (et lue sur la carte par les
        // lecteurs d'écran) : elle ne dépend pas seulement de la forme. Normal : rien n'est écrit.
        importances: {
            important: "Important",
            "tres-important": "Très important",
        },

        // Page et barres du haut
        titrePage: "Agenda",
        ressources: "Ressources",
        accueil: "Accueil",
        semainePrecedente: "Semaine précédente",
        semaineSuivante: "Semaine suivante",
        aujourdhui: "Aujourd'hui",
        choixDuJour: "Choisir un jour",
        aDesEvenements: "(au moins un événement)",
        // Version courte, pour les petits écrans : « 9 – 13 nov. »
        libelleSemaineCourt: (debut, fin) => {
            const jourMois = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short" });
            if (debut.getMonth() !== fin.getMonth()) return `${jourMois.format(debut)} – ${jourMois.format(fin)}`;
            return `${debut.getDate()} – ${jourMois.format(fin)}`;
        },
        // « Semaine du 9 au 13 novembre 2026 » (debut et fin sont des objets Date)
        libelleSemaine: (debut, fin) => {
            const jourMois = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long" });
            const complet = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long", year: "numeric" });
            if (debut.getFullYear() !== fin.getFullYear()) {
                return `Semaine du ${complet.format(debut)} au ${complet.format(fin)}`; // 28 déc. 2026 → 3 janv. 2027
            }
            if (debut.getMonth() !== fin.getMonth()) {
                return `Semaine du ${jourMois.format(debut)} au ${complet.format(fin)}`; // 30 nov. → 6 déc.
            }
            return `Semaine du ${debut.getDate()} au ${complet.format(fin)}`;
        },
    },
};
const T = TEXTES[LANGUE];

/* ----------------------------------------------------------
   FORMATS DE DATE (Intl.DateTimeFormat, suit LANGUE)
   ---------------------------------------------------------- */
const formatJourCourt = new Intl.DateTimeFormat(LANGUE, { weekday: "short" });               // « lun. »
const formatJourComplet = new Intl.DateTimeFormat(LANGUE, { weekday: "long", day: "numeric", month: "long", year: "numeric" });
const formatJourPopup = new Intl.DateTimeFormat(LANGUE, { weekday: "long", day: "numeric", month: "long" }); // « lundi 9 novembre »

const formatMoisCourt = new Intl.DateTimeFormat(LANGUE, { month: "short" });                 // « nov. »

// « lun. » → « Lun » (pour la barre des jours)
function nomCourtJour(date) {
    const nom = formatJourCourt.format(date).replace(".", "");
    return nom.charAt(0).toUpperCase() + nom.slice(1);
}

// « nov. » → « nov », « juil. » → « juil » (au moins les 3 premières lettres du mois)
function moisCourt(date) {
    return formatMoisCourt.format(date).replace(".", "");
}

/* ----------------------------------------------------------
   OUTILS DE DATE
   Un jour est désigné par une « clé » texte "AAAA-MM-JJ"
   (ex. "2026-11-09") : facile à comparer, à trier, et à mettre
   dans l'adresse à l'étape 3. Une heure est un nombre de
   minutes depuis minuit (ex. 10h30 → 630).
   ---------------------------------------------------------- */

const deuxChiffres = (n) => String(n).padStart(2, "0");

// Clé "AAAA-MM-JJ" → objet Date (à minuit), pour l'affichage avec Intl
function dateDepuisCle(cle) {
    const [annee, mois, jour] = cle.split("-").map(Number);
    return new Date(annee, mois - 1, jour);
}

// Ajoute (ou retire) des jours à une clé : ajouterJours("2026-11-30", 1) → "2026-12-01".
// Les calculs se font en UTC pour ne pas être gênés par les changements d'heure.
function ajouterJours(cle, nombre) {
    const [annee, mois, jour] = cle.split("-").map(Number);
    const d = new Date(Date.UTC(annee, mois - 1, jour + nombre));
    return `${d.getUTCFullYear()}-${deuxChiffres(d.getUTCMonth() + 1)}-${deuxChiffres(d.getUTCDate())}`;
}

// Rang du jour dans la semaine : lundi = 0 … vendredi = 4, samedi = 5, dimanche = 6
function rangDansSemaine(cle) {
    const [annee, mois, jour] = cle.split("-").map(Number);
    return (new Date(Date.UTC(annee, mois - 1, jour)).getUTCDay() + 6) % 7;
}

// Un samedi ou un dimanche devient le lundi suivant (le week-end n'est jamais affiché)
function jourOuvre(cle) {
    const rang = rangDansSemaine(cle);
    return rang < JOURS_PAR_SEMAINE ? cle : ajouterJours(cle, 7 - rang);
}

// Les 5 clés de la semaine (lundi → vendredi) qui contient ce jour
function semaineDe(cle) {
    const lundi = ajouterJours(cle, -rangDansSemaine(cle));
    return Array.from({ length: JOURS_PAR_SEMAINE }, (_, i) => ajouterJours(lundi, i));
}

// Le jour et l'heure qu'il est actuellement À PARIS,
// même si le visiteur est dans un autre fuseau horaire.
function maintenantParis() {
    const format = new Intl.DateTimeFormat("en-CA", {
        timeZone: FUSEAU,
        year: "numeric", month: "2-digit", day: "2-digit",
        hour: "2-digit", minute: "2-digit", hourCycle: "h23",
    });
    // formatToParts découpe la date en morceaux : { year: "2026", month: "11", ... }
    const p = {};
    for (const morceau of format.formatToParts(new Date())) p[morceau.type] = morceau.value;
    return {
        cle: `${p.year}-${p.month}-${p.day}`,
        minutes: Number(p.hour) * 60 + Number(p.minute),
    };
}

// Lit "AAAA-MM-JJTHH:mm" → { cle: "AAAA-MM-JJ", minutes } ; null si illisible
function lireDate(texte) {
    const r = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(texte);
    if (!r) return null;
    const [, annee, mois, jour, heure, minute] = r.map(Number);

    // Vérifie que la date existe vraiment (refuse par exemple le 31 novembre)
    const test = new Date(Date.UTC(annee, mois - 1, jour));
    const dateExiste = test.getUTCFullYear() === annee
        && test.getUTCMonth() === mois - 1
        && test.getUTCDate() === jour;
    if (!dateExiste || heure > 23 || minute > 59) return null;

    return {
        cle: `${annee}-${deuxChiffres(mois)}-${deuxChiffres(jour)}`,
        minutes: heure * 60 + minute,
    };
}

/* ----------------------------------------------------------
   PRÉPARATION DES DONNÉES
   Transforme le contenu brut du fichier en une liste propre,
   triée, sans les événements invalides.
   ---------------------------------------------------------- */

// Renvoie un texte nettoyé, ou "" si la valeur n'est pas un texte
const texte = (valeur) => (typeof valeur === "string" ? valeur.trim() : "");

// Pages CMS écrit le chemin du fichier du sujet : "fr/sujets/paysage.json" → "paysage".
// (Un identifiant seul, « paysage », est aussi accepté.)
const identifiantSujet = (valeur) => texte(valeur).split("/").pop().replace(/\.json$/i, "").trim();

// Contenu de sujets.json → Map identifiant → { nom, couleur, fonce }.
// couleur = code "#rrggbb" (saisi dans Pages CMS), ou null (couleur neutre) ;
// fonce = vrai si un texte clair est plus lisible sur cette couleur (calculé à la construction).
function lireSujets(donnees) {
    const resultat = new Map();
    if (!Array.isArray(donnees?.sujets)) {
        console.warn("[agenda] Le fichier des sujets ne contient pas de liste « sujets ».", donnees);
        return resultat;
    }
    for (const sujet of donnees.sujets) {
        const valeur = texte(sujet?.valeur);
        const nom = texte(sujet?.nom);
        const couleur = texte(sujet?.couleur);
        if (!valeur || !nom) continue;
        const couleurValide = /^#[0-9a-f]{6}$/i.test(couleur);
        resultat.set(valeur, {
            nom,
            couleur: couleurValide ? couleur : null,
            fonce: couleurValide && sujet.fonce === true,
        });
    }
    return resultat;
}

// Les sujets d'un événement (liste ou texte seul) → identifiants connus, sans doublon.
// Un sujet inconnu (supprimé depuis…) est ignoré.
function lireSujetsEvenement(valeur, avertir) {
    const resultat = [];
    for (const brut of (Array.isArray(valeur) ? valeur : [valeur]).map(texte).filter(Boolean)) {
        const id = identifiantSujet(brut);
        if (!sujets.has(id)) {
            // (pas d'avertissement si la liste des sujets n'a pas pu être chargée : tout serait « inconnu »)
            if (sujets.size) avertir(`sujet inconnu ignoré (« ${brut} »)`);
        } else if (!resultat.includes(id)) {
            resultat.push(id);
        }
    }
    return resultat;
}

// Couleur d'une carte ou d'une popup : celle du premier sujet.
// → { couleur: "#rrggbb" ou null (le CSS met alors la couleur neutre), fonce: vrai/faux }
function couleurDe(ev) {
    const premier = ev.sujets.length ? sujets.get(ev.sujets[0]) : null;
    return { couleur: premier?.couleur ?? null, fonce: premier?.fonce ?? false };
}

// Applique la couleur d'un événement à une carte ou à la popup :
// variable CSS --couleur-carte, et classe est-fonce (texte clair) si la couleur est foncée
function appliquerCouleur(element, ev) {
    const { couleur, fonce } = couleurDe(ev);
    if (couleur) element.style.setProperty("--couleur-carte", couleur);
    else element.style.removeProperty("--couleur-carte");
    element.classList.toggle("est-fonce", fonce);
}

// Nom affiché du type : « Réunion », ou le texte brut d'un type inconnu, ou ""
const nomType = (ev) => (ev.type ? T.types[ev.type] : ev.typeBrut);

// Importance : "normal", "important" ou "tres-important". Absente ou inconnue = "normal".
// « Très important », « très-important »… sont acceptés (accents, majuscules et espaces ignorés).
function lireImportance(valeur, avertir) {
    const brut = texte(valeur);
    const nettoye = brut.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, "-");
    if (!nettoye) return "normal";
    if (IMPORTANCES.includes(nettoye)) return nettoye;
    avertir(`importance inconnue (« ${brut} ») → normal`);
    return "normal";
}

// Un événement prêt à afficher (carte, popup), à partir de sa fiche brute.
// debut et fin : { cle: "AAAA-MM-JJ", minutes } (déjà vérifiés). i : sa place dans le fichier.
function creerEvenement(brut, i, debut, fin, avertir) {
    const type = texte(brut.type).toLowerCase();
    return {
        id: i,                  // numéro unique (sa place dans le fichier)
        titre: texte(brut.titre),
        sujets: lireSujetsEvenement(brut.sujets, avertir), // ["occupation-ecole", …] ; le 1er donne la couleur
        type: TYPES_CONNUS.includes(type) ? type : null,
        typeBrut: texte(brut.type), // pour afficher quand même un type inconnu
        importance: lireImportance(brut.importance, avertir),
        special: brut.special === true || brut.special === "true", // case « Événement spécial »
        quoi: texte(brut.quoi),
        qui: texte(brut.qui),
        ou: texte(brut.ou),
        description: texte(brut.description),
        image: texte(brut.image),   // chemin écrit par Pages CMS, ex. "/generalitems/images/agenda/affiche.jpg"
        video: texte(brut.video),   // lien YouTube (ou autre lien vers une vidéo), facultatif
        jour: debut.cle,
        jourFin: fin.cle,       // différent de jour seulement pour un événement spécial sur plusieurs jours
        debut: debut.minutes,   // vraies heures (pour les textes)
        fin: fin.minutes,
    };
}

function preparerEvenements(donnees) {
    if (!donnees || !Array.isArray(donnees.evenements)) {
        console.warn("[agenda] Le fichier ne contient pas de liste « evenements ».", donnees);
        return [];
    }

    const debutPlage = HEURE_DEBUT * 60;
    const finPlage = HEURE_FIN * 60;
    const valides = [];

    donnees.evenements.forEach((brut, i) => {
        const nom = `Événement n°${i + 1}` + (texte(brut?.titre) ? ` (« ${texte(brut.titre)} »)` : "");
        const ignorer = (raison) => console.warn(`[agenda] ${nom} ignoré : ${raison}.`, brut);
        const avertir = (message) => console.warn(`[agenda] ${nom} : ${message}.`);

        if (!brut || typeof brut !== "object") return ignorer("ce n'est pas un objet");
        if (!texte(brut.titre)) return ignorer("titre manquant");
        if (!texte(brut.debut)) return ignorer("début manquant");
        if (!texte(brut.fin)) return ignorer("fin manquante");

        const debut = lireDate(texte(brut.debut));
        const fin = lireDate(texte(brut.fin));
        if (!debut) return ignorer(`date de début illisible (« ${brut.debut} »)`);
        if (!fin) return ignorer(`date de fin illisible (« ${brut.fin} »)`);

        const finAvantDebut = fin.cle < debut.cle || (fin.cle === debut.cle && fin.minutes <= debut.minutes);
        if (finAvantDebut) return ignorer("la fin est avant ou égale au début");
        if (fin.cle !== debut.cle) return ignorer("il passe minuit (pas encore géré)");
        if (fin.minutes <= debutPlage || debut.minutes >= finPlage) {
            return ignorer(`il est entièrement hors de la plage ${HEURE_DEBUT}h–${HEURE_FIN}h`);
        }
        if (rangDansSemaine(debut.cle) >= JOURS_PAR_SEMAINE) return ignorer("il tombe un week-end (jamais affiché)");

        valides.push({
            ...creerEvenement(brut, i, debut, fin, avertir),
            debutAffiche: Math.max(debut.minutes, debutPlage), // coupées aux bords de la grille
            finAffiche: Math.min(fin.minutes, finPlage),
        });
    });

    // Tri par jour puis par heure de début : l'ordre du fichier n'a pas d'importance
    valides.sort((a, b) => a.jour.localeCompare(b.jour) || a.debut - b.debut || a.fin - b.fin);
    return valides;
}

/* ----------------------------------------------------------
   PLACEMENT DES CARTES DANS UNE COLONNE
   ---------------------------------------------------------- */
const TRANCHES_PAR_HEURE = 60 / MINUTES_PAR_TRANCHE;                      // 4
const NB_TRANCHES = (HEURE_FIN - HEURE_DEBUT) * TRANCHES_PAR_HEURE;       // 48

// Minutes → numéro de ligne CSS Grid (la ligne 1 est le haut de la grille, à HEURE_DEBUT)
const ligneDepuisMinutes = (minutes) => (minutes - HEURE_DEBUT * 60) / MINUTES_PAR_TRANCHE + 1;

// Calcule la place de chaque événement d'un jour (déjà triés par début).
// Renvoie [{ ev, ligneDebut, ligneFin, colonne, nbColonnes }]
function calculerPlacements(evenementsDuJour) {
    // 1. Position verticale, arrondie aux tranches de 15 min (au moins une tranche)
    const placements = evenementsDuJour.map((ev) => {
        const ligneDebut = Math.floor(ligneDepuisMinutes(ev.debutAffiche));
        const ligneFin = Math.max(Math.ceil(ligneDepuisMinutes(ev.finAffiche)), ligneDebut + 1);
        return { ev, ligneDebut, ligneFin, colonne: 0, nbColonnes: 1 };
    });

    // 2. Chevauchements. On forme des « groupes » d'événements qui se touchent
    //    (directement ou en chaîne). Dans un groupe, chaque événement prend la
    //    première sous-colonne libre ; tout le groupe partage la largeur en
    //    autant de parts qu'il y a de sous-colonnes.
    let groupe = [];
    let finGroupe = 0;
    const fermerGroupe = () => {
        const finsDesColonnes = []; // pour chaque sous-colonne : ligne où elle se libère
        for (const p of groupe) {
            let c = finsDesColonnes.findIndex((fin) => fin <= p.ligneDebut);
            if (c === -1) c = finsDesColonnes.length; // aucune libre : nouvelle sous-colonne
            finsDesColonnes[c] = p.ligneFin;
            p.colonne = c;
        }
        for (const p of groupe) p.nbColonnes = finsDesColonnes.length;
        groupe = [];
    };

    for (const p of placements) {
        if (groupe.length && p.ligneDebut >= finGroupe) fermerGroupe(); // ne touche pas le groupe en cours
        if (!groupe.length) finGroupe = p.ligneFin;
        groupe.push(p);
        finGroupe = Math.max(finGroupe, p.ligneFin);
    }
    if (groupe.length) fermerGroupe();

    return placements;
}

/* ----------------------------------------------------------
   IMPORTANCE : FORME EN ZIGZAG DES CARTES
   La couleur d'une carte est peinte sur une couche à part (son
   ::before, voir agenda.css). Pour un événement important, cette
   couche est découpée en zigzag (clip-path: polygon), d'après la
   taille réelle de la carte : le polygone est écrit dans la
   variable CSS --forme, et recalculé si la carte change de taille.
   ---------------------------------------------------------- */

// Un nombre (la « graine ») tiré d'un texte : toujours le même pour le même texte
function graineDe(texteSource) {
    let h = 2166136261;
    for (let i = 0; i < texteSource.length; i++) {
        h = Math.imul(h ^ texteSource.charCodeAt(i), 16777619);
    }
    return h >>> 0;
}

// Tirages « au hasard » entre 0 et 1, mais toujours les mêmes pour une même graine :
// une carte garde exactement la même forme à chaque affichage (méthode « mulberry32 »).
function hasardFixe(graine) {
    let a = graine;
    return () => {
        a = (a + 0x6D2B79F5) >>> 0;
        let t = Math.imul(a ^ (a >>> 15), a | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

// Contour en zigzag d'une forme de largeur × hauteur (en pixels).
// - Les CREUX des dents sont sur un rectangle placé à « profondeur » du bord
//   (si la forme est irrégulière, certains sont un peu repoussés vers l'extérieur,
//   jamais vers l'intérieur : le texte n'est jamais mordu).
// - Les POINTES vont vers l'extérieur, jusqu'au bord (plus ou moins haut si irrégulier).
// - Chaque coin est une pointe en diagonale.
// Sur chaque côté, le nombre de dents s'adapte pour qu'elles fassent environ « pas ».
// Renvoie la liste des points « x y » du polygone, dans le sens des aiguilles d'une montre.
function polygoneZigzag(largeur, hauteur, { pas, profondeur, irregularite }, hasard) {
    const p = profondeur;
    const points = [];
    const ajouter = (x, y) => points.push(`${x.toFixed(1)}px ${y.toFixed(1)}px`);
    const hauteurPointe = () => p * (1 - irregularite * hasard());

    // Les 4 côtés du rectangle des creux. (x, y) : coin de départ ; (dx, dy) : direction
    // le long du côté ; (nx, ny) : vers l'extérieur de la forme.
    const cotes = [
        { x: p, y: p, dx: 1, dy: 0, nx: 0, ny: -1, longueur: largeur - 2 * p },                  // haut
        { x: largeur - p, y: p, dx: 0, dy: 1, nx: 1, ny: 0, longueur: hauteur - 2 * p },         // droite
        { x: largeur - p, y: hauteur - p, dx: -1, dy: 0, nx: 0, ny: 1, longueur: largeur - 2 * p }, // bas
        { x: p, y: hauteur - p, dx: 0, dy: -1, nx: -1, ny: 0, longueur: hauteur - 2 * p },       // gauche
    ];

    for (const c of cotes) {
        // La pointe du coin, en diagonale vers l'extérieur
        const hCoin = hauteurPointe();
        ajouter(c.x + (c.nx - c.dx) * hCoin, c.y + (c.ny - c.dy) * hCoin);

        // Puis, le long du côté : creux, pointe, creux, pointe… (le dernier creux est
        // suivi de la pointe du coin suivant)
        const nbDents = Math.max(1, Math.round(c.longueur / pas));
        const largeurDent = c.longueur / nbDents;
        for (let i = 0; i < nbDents; i++) {
            const creux = (i + 0.5) * largeurDent;
            const sortie = irregularite * 0.3 * p * hasard(); // creux repoussé vers l'extérieur (0 si régulier)
            ajouter(c.x + c.dx * creux + c.nx * sortie, c.y + c.dy * creux + c.ny * sortie);
            if (i < nbDents - 1) {
                // pointe entre deux creux, un peu décalée si la forme est irrégulière
                const decalage = (hasard() - 0.5) * irregularite * 0.5 * largeurDent;
                const position = (i + 1) * largeurDent + decalage;
                const h = hauteurPointe();
                ajouter(c.x + c.dx * position + c.nx * h, c.y + c.dy * position + c.ny * h);
            }
        }
    }
    return points;
}

// Calcule et applique la forme d'une carte importante, d'après sa taille actuelle
function dessinerForme(carte) {
    const reglage = FORMES[carte.dataset.importance];
    const largeur = carte.offsetWidth;
    const hauteur = carte.offsetHeight;
    if (!reglage || !largeur || !hauteur) return; // carte normale, ou pas affichée

    // Dents vers l'intérieur : jamais plus de PART_MAX_DENTS de la carte (cartes compactes)
    const profondeur = reglage.debord
        ? reglage.profondeur
        : Math.min(reglage.profondeur, hauteur * PART_MAX_DENTS, largeur * PART_MAX_DENTS);

    // La couche colorée dépasse de « debord » de chaque côté : le polygone se calcule sur sa taille
    const points = polygoneZigzag(
        largeur + 2 * reglage.debord,
        hauteur + 2 * reglage.debord,
        { ...reglage, profondeur },
        hasardFixe(Number(carte.dataset.graine)),
    );
    carte.style.setProperty("--forme", `polygon(${points.join(", ")})`);
}

// Surveille la taille des cartes importantes : la forme est recalculée si elle change
// (fenêtre redimensionnée…). Le calcul a lieu avant l'affichage : pas de clignotement.
const observateurFormes = new ResizeObserver((entrees) => {
    for (const entree of entrees) dessinerForme(entree.target);
});

/* ----------------------------------------------------------
   CONSTRUCTION DES ÉLÉMENTS
   ---------------------------------------------------------- */

// Petit raccourci : crée un élément avec une classe et (éventuellement) un texte
function creer(balise, classe, contenu) {
    const el = document.createElement(balise);
    if (classe) el.className = classe;
    if (contenu !== undefined) el.textContent = contenu;
    return el;
}

// Colonne de gauche : « 9h », « 30 », « 10h », « 30 »…
function creerColonneHeures() {
    const colonne = creer("div", "agenda-colonne-heures");
    colonne.setAttribute("aria-hidden", "true"); // décoratif : les cartes donnent les horaires en clair

    for (let h = HEURE_DEBUT; h < HEURE_FIN; h++) {
        const ligneHeure = (h - HEURE_DEBUT) * TRANCHES_PAR_HEURE + 1;

        const heure = creer("span", "agenda-heure", T.heure(h));
        heure.style.gridRow = ligneHeure;
        colonne.append(heure);

        // demi-heure, seulement si elle tombe pile sur une tranche
        if (TRANCHES_PAR_HEURE % 2 === 0) {
            const demi = creer("span", "agenda-demi-heure", T.demiHeure);
            demi.style.gridRow = ligneHeure + TRANCHES_PAR_HEURE / 2;
            colonne.append(demi);
        }
    }
    return colonne;
}

// Une ligne « Quoi ? / valeur » de la carte (rien si la valeur est vide)
function creerLigneCarte(etiquette, valeur, modificateur) {
    if (!valeur) return null;
    const ligne = creer("span", `carte-ligne carte-ligne--${modificateur}`);
    ligne.append(creer("span", "carte-etiquette", etiquette), creer("span", "carte-valeur", valeur));
    return ligne;
}

// La carte d'un événement : un bouton qui ouvre la popup.
// Dans un <button> on n'a droit qu'à des <span> : on les passe en display: block en CSS.
// Deux couches : la forme colorée (::before, en CSS) et le texte (.carte-contenu),
// pour que la forme d'un événement très important puisse déborder sans le texte.
function creerCarte({ ev, ligneDebut, ligneFin, colonne, nbColonnes }) {
    const carte = creer("button", `agenda-carte importance-${ev.importance}`);
    carte.type = "button";
    carte.dataset.id = ev.id; // pour rendre le focus à la bonne carte quand la popup se ferme
    carte.addEventListener("click", () => ouvrirPopup(ev, carte));

    // Couleur du premier sujet (sans sujet : le CSS met la couleur neutre)
    appliquerCouleur(carte, ev);

    // Forme en zigzag (important, très important) : calculée dès que la carte a sa taille
    const forme = FORMES[ev.importance];
    if (forme) {
        carte.dataset.importance = ev.importance;
        carte.dataset.graine = graineDe(`${ev.titre}|${ev.jour}|${ev.debut}`); // même forme à chaque affichage
        if (forme.debord) carte.style.setProperty("--debord", `${forme.debord}px`);
        observateurFormes.observe(carte);
    }

    const contenu = creer("span", "carte-contenu"); // le texte, qui ne déborde jamais de la carte
    carte.append(contenu);

    // Position : lignes de la grille (vertical) et sous-colonne (horizontal)
    carte.style.gridRow = `${ligneDebut} / ${ligneFin}`;
    carte.style.setProperty("--colonne", colonne);
    carte.style.setProperty("--nb-colonnes", nbColonnes);

    // Coupée par le haut ou le bas de la grille : coins carrés de ce côté
    if (ev.debut < ev.debutAffiche) carte.classList.add("est-coupee-haut");
    if (ev.fin > ev.finAffiche) carte.classList.add("est-coupee-bas");

    const horaire = T.plage(T.horaire(ev.debut), T.horaire(ev.fin));
    const compacte = ev.finAffiche - ev.debutAffiche < DUREE_COMPACTE;

    // Étiquette du type, au-dessus du titre (pas de place dans la version compacte :
    // le type reste lisible dans la popup)
    if (!compacte && nomType(ev)) contenu.append(creer("span", "carte-type", nomType(ev)));
    contenu.append(creer("span", "carte-titre", ev.titre));

    // L'importance, lue par les lecteurs d'écran (à l'écran, c'est la forme qui la montre)
    if (T.importances[ev.importance]) {
        contenu.append(creer("span", "visuellement-masque", T.importances[ev.importance]));
    }

    if (compacte) {
        // Version compacte : titre + horaire
        carte.classList.add("est-compacte");
        contenu.append(creer("span", "carte-horaire", horaire));
    } else {
        // Version complète : type + titre + Quoi / Où (Qui et le reste sont dans la popup).
        // L'horaire est lu par les lecteurs d'écran mais pas affiché (la grille le montre).
        contenu.append(creer("span", "visuellement-masque", horaire));
        const lignes = [
            creerLigneCarte(T.quoi, ev.quoi, "quoi"),
            creerLigneCarte(T.ou, ev.ou, "ou"),
        ];
        contenu.append(...lignes.filter(Boolean));
    }
    return carte;
}

// Colonne d'un jour, avec ses cartes
function creerColonneJour(cle, position) {
    const colonne = creer("div", "agenda-colonne-jour");
    colonne.style.gridColumn = position + 2;
    colonne.dataset.jour = cle; // sert à retrouver la colonne d'aujourd'hui

    const evenementsDuJour = evenements.filter((ev) => ev.jour === cle);
    if (evenementsDuJour.length) {
        calculerPlacements(evenementsDuJour).forEach((p) => colonne.append(creerCarte(p)));
    } else if (etatChargement === "charge") {
        // (pas pendant le chargement, pour ne pas afficher ce message à tort)
        colonne.append(creer("p", "agenda-vide", T.rienDePrevu));
    }
    return colonne;
}

// Trait de l'heure actuelle, dans la colonne d'aujourd'hui si elle est affichée
function placerTraitMaintenant() {
    document.querySelectorAll(".agenda-maintenant").forEach((trait) => trait.remove());

    const { cle, minutes } = maintenantParis();
    const colonne = document.querySelector(`.agenda-colonne-jour[data-jour="${cle}"]`);
    if (!colonne || minutes < HEURE_DEBUT * 60 || minutes > HEURE_FIN * 60) return null;

    const trait = creer("div", "agenda-maintenant");
    trait.setAttribute("aria-hidden", "true");
    // nombre de tranches écoulées depuis le haut de la grille (peut être décimal)
    trait.style.setProperty("--position", (minutes - HEURE_DEBUT * 60) / MINUTES_PAR_TRANCHE);
    colonne.append(trait);
    return trait;
}

/* ----------------------------------------------------------
   ÉTAT DE LA PAGE
   ---------------------------------------------------------- */
let evenements = [];                // liste préparée par preparerEvenements()
let sujets = new Map();             // identifiant → { nom, couleur }, lu dans sujets.json
let imagesReduites = {};            // image envoyée → { src, srcset, largeur, hauteur }, lu dans images.json
let videosReconnues = {};           // lien vidéo → { id, debut, adresse, miniature }, lu dans images.json
let etatChargement = "en-cours";    // "en-cours", "charge" ou "erreur"
let jourSelectionne = jourOuvre(maintenantParis().cle); // jour choisi (aussi dans l'adresse : #2026-11-09)
let nbJours = 1;                    // 5, 3 ou 1 selon la largeur de l'écran
let defilementInitialFait = false;  // sur mobile, on descend une fois vers l'heure actuelle

/* ----------------------------------------------------------
   JOURS AFFICHÉS ET LARGEUR DE L'ÉCRAN
   ---------------------------------------------------------- */

// Vrai quand toute la semaine est visible : la barre des jours sert alors
// d'en-tête aux colonnes et n'est pas cliquable.
const semaineEntiere = () => nbJours >= JOURS_PAR_SEMAINE;

// Combien de jours tiennent côte à côte sans que les colonnes deviennent trop étroites.
// On mesure la barre des jours sans sa marge gauche, et sans tenir compte de sa marge
// droite : celle-ci change selon le mode (place du cercle ou non). Ainsi le calcul
// donne le même résultat dans les deux modes et ne fait pas « ping-pong ».
function calculerNbJours() {
    const barre = document.getElementById("barre-jours");
    const largeurUtile = barre.clientWidth - parseFloat(getComputedStyle(barre).paddingLeft);
    const largeurHeures = document.querySelector(".agenda-colonne-heures")?.offsetWidth || 72;
    const place = largeurUtile - largeurHeures;
    return NB_JOURS_POSSIBLES.find((n) => place / n >= LARGEUR_MIN_COLONNE) ?? 1;
}

// Les jours à afficher, selon nbJours :
// 5 → toute la semaine ; 3 → une fenêtre de 3 jours qui contient le jour choisi,
// sans sortir de la semaine (vendredi → mercredi, jeudi, vendredi) ; 1 → le jour choisi.
function joursAffiches() {
    const semaine = semaineDe(jourSelectionne);
    if (semaineEntiere()) return semaine;
    if (nbJours === 1) return [jourSelectionne];

    const rang = semaine.indexOf(jourSelectionne);
    const premier = Math.min(Math.max(rang - 1, 0), JOURS_PAR_SEMAINE - nbJours); // jour choisi au milieu si possible
    return semaine.slice(premier, premier + nbJours);
}

/* ----------------------------------------------------------
   ADRESSE (#2026-11-09)
   Changer de jour = changer l'adresse. Le navigateur crée une
   entrée d'historique (le bouton retour marche), puis l'événement
   « hashchange » redessine la page.
   ---------------------------------------------------------- */

// Lit le jour dans l'adresse ; s'il manque ou est invalide, on prend aujourd'hui.
// Un samedi ou un dimanche est remplacé par le lundi suivant.
function lireAdresse() {
    const cle = decodeURIComponent(location.hash.slice(1));
    const valide = /^\d{4}-\d{2}-\d{2}$/.test(cle) && lireDate(`${cle}T00:00`) !== null;
    jourSelectionne = jourOuvre(valide ? cle : maintenantParis().cle);
    if (jourSelectionne !== cle) {
        // replaceState : on corrige l'adresse sans créer d'entrée d'historique
        history.replaceState(null, "", `${location.pathname}${location.search}#${jourSelectionne}`);
    }
}

function allerAuJour(cle) {
    if (cle === jourSelectionne) return;
    location.hash = cle; // → hashchange → lireAdresse() + afficher()
}

/* ----------------------------------------------------------
   BARRES DU HAUT
   ---------------------------------------------------------- */

// Textes fixes de la page (tous rangés dans TEXTES)
function remplirTextesFixes() {
    document.getElementById("titre-page").textContent = T.titrePage;
    document.getElementById("texte-ressources").textContent = T.ressources;
    document.getElementById("texte-accueil").textContent = T.accueil;
    document.getElementById("bouton-aujourdhui").textContent = T.aujourdhui;
    const fermer = document.getElementById("popup-fermer");
    fermer.setAttribute("aria-label", T.fermer);
    fermer.title = T.fermer;
    for (const [id, texte] of [["semaine-precedente", T.semainePrecedente], ["semaine-suivante", T.semaineSuivante]]) {
        const bouton = document.getElementById(id);
        bouton.setAttribute("aria-label", texte);
        bouton.title = texte;
    }
}

// Barre 1 : le libellé de la semaine (version longue + version courte pour mobile)
function afficherBarreSemaine() {
    const semaine = semaineDe(jourSelectionne);
    const lundi = dateDepuisCle(semaine[0]);
    const vendredi = dateDepuisCle(semaine[semaine.length - 1]);
    const libelle = document.getElementById("libelle-semaine");
    libelle.replaceChildren(
        creer("span", "libelle-long", T.libelleSemaine(lundi, vendredi)),
        creer("span", "libelle-court", T.libelleSemaineCourt(lundi, vendredi)),
    );
}

// Contenu d'une case de la barre des jours : « Lun » puis « 9 nov »
function remplirCaseJour(element, cle) {
    const date = dateDepuisCle(cle);
    element.dataset.jour = cle;
    element.append(
        creer("span", "jour-nom", nomCourtJour(date)),
        creer("span", "jour-date", `${date.getDate()} ${moisCourt(date)}`),
    );
    if (cle === maintenantParis().cle) {
        element.classList.add("est-aujourdhui");
        element.setAttribute("aria-current", "date");
    }
}

// Barre 2 : les jours.
// - Semaine entière visible (PC) : simples en-têtes alignés sur les colonnes, non cliquables.
// - Sinon (mobile, écran moyen) : boutons pour choisir le jour.
function afficherBarreJours() {
    const barre = document.getElementById("barre-jours");
    const avaitLeFocus = barre.contains(document.activeElement); // pour le rendre après (clavier)
    const semaine = semaineDe(jourSelectionne);

    // Le mode est aussi écrit sur <body> : le CSS adapte la mise en page
    document.body.dataset.mode = semaineEntiere() ? "semaine" : "jour";

    if (semaineEntiere()) {
        barre.removeAttribute("role");
        barre.removeAttribute("aria-label");
        const coin = creer("div", "barre-jours-coin"); // au-dessus de la colonne des heures
        coin.setAttribute("aria-hidden", "true");
        barre.replaceChildren(coin, ...semaine.map((cle) => {
            const entete = creer("div", "case-jour");
            remplirCaseJour(entete, cle);
            return entete;
        }));
        return;
    }

    barre.setAttribute("role", "group");
    barre.setAttribute("aria-label", T.choixDuJour);
    const affiches = joursAffiches();
    const joursAvecEvenements = new Set(evenements.map((ev) => ev.jour));

    barre.replaceChildren(...semaine.map((cle) => {
        const bouton = creer("button", "case-jour bouton-jour");
        bouton.type = "button";
        bouton.title = formatJourComplet.format(dateDepuisCle(cle));
        remplirCaseJour(bouton, cle);

        if (affiches.includes(cle)) bouton.classList.add("est-affiche");
        if (cle === jourSelectionne) bouton.classList.add("est-selectionne");
        bouton.setAttribute("aria-pressed", String(cle === jourSelectionne));
        if (joursAvecEvenements.has(cle)) {
            bouton.classList.add("a-evenements");
            bouton.append(creer("span", "visuellement-masque", T.aDesEvenements));
        }

        bouton.addEventListener("click", () => allerAuJour(cle));
        return bouton;
    }));

    if (avaitLeFocus) barre.querySelector(`[data-jour="${jourSelectionne}"]`)?.focus();
}

/* ----------------------------------------------------------
   AFFICHAGE DE LA GRILLE
   ---------------------------------------------------------- */
function afficherGrille() {
    const grille = document.getElementById("agenda-grille");
    const jours = joursAffiches();

    // Les valeurs de la grille sont transmises au CSS sous forme de variables
    grille.style.setProperty("--nb-jours", jours.length);
    grille.style.setProperty("--nb-tranches", NB_TRANCHES);
    grille.style.setProperty("--tranches-par-heure", TRANCHES_PAR_HEURE);

    // Les anciennes cartes vont disparaître : on arrête de surveiller leur taille
    observateurFormes.disconnect();

    // Les noms des jours sont dans la barre des jours : la grille n'a que les colonnes
    grille.replaceChildren(creerColonneHeures(), ...jours.map((cle, i) => creerColonneJour(cle, i)));
    const trait = placerTraitMaintenant();

    // Sur mobile (1 jour), si c'est aujourd'hui : on ouvre la page autour de l'heure actuelle (une seule fois)
    if (!defilementInitialFait && etatChargement !== "en-cours") {
        defilementInitialFait = true;
        if (nbJours === 1 && trait) trait.scrollIntoView({ block: "center" });
    }
}

// Redessine tout (barres + grille)
function afficher() {
    afficherBarreSemaine();
    afficherBarreJours();
    afficherGrille();
}

/* ----------------------------------------------------------
   POPUP (élément <dialog> natif)
   showModal() l'ouvre par-dessus la page ; la touche Échap la
   ferme toute seule. On ajoute : le bouton ×, le clic en dehors,
   et le retour du focus sur la carte.
   ---------------------------------------------------------- */
let idPopupOuverte = null;  // id de l'événement affiché, pour rendre le focus à sa carte
let declencheurPopup = null; // l'élément qui a ouvert la popup (carte, demi-cercle) : il retrouve le focus

// Une ligne « Quoi ? / valeur » de la popup (rien si la valeur est vide)
function ajouterLignePopup(liste, etiquette, valeur, modificateur) {
    if (!valeur) return;
    const ligne = creer("div", `popup-ligne popup-ligne--${modificateur}`);
    ligne.append(creer("dt", "", etiquette), creer("dd", "", valeur));
    liste.append(ligne);
}

// Affiche un élément seulement s'il a un contenu
function remplirOuCacher(id, contenu) {
    const element = document.getElementById(id);
    element.textContent = contenu;
    element.hidden = !contenu;
}

// L'image de la popup : la version réduite si elle existe (légère), sinon l'image envoyée.
// L'adresse de l'image envoyée est gardée (data-original) : si la version réduite ne
// se charge pas, on se rabat dessus (voir preparerPopup).
function afficherImagePopup(ev) {
    const image = document.getElementById("popup-image");
    image.removeAttribute("srcset");
    image.removeAttribute("width");
    image.removeAttribute("height");
    delete image.dataset.secours;

    if (!ev.image) {
        image.removeAttribute("src");
        image.hidden = true;
        return;
    }

    const reduite = imagesReduites[ev.image];
    if (reduite) {
        image.srcset = reduite.srcset;
        image.sizes = TAILLES_IMAGE_POPUP;
        image.width = reduite.largeur;   // réserve la place avant le chargement (la fenêtre ne saute pas)
        image.height = reduite.hauteur;
        image.src = reduite.src;
    } else {
        image.src = ev.image;
    }
    image.dataset.original = ev.image;
    image.alt = ev.titre;
    image.hidden = false;
}

// La vidéo de la popup (champ « Vidéo ») :
// - lien YouTube reconnu → miniature + bouton lecture ; le lecteur ne se charge qu'au clic (video.js) ;
// - autre lien web → un simple lien « Voir la vidéo » ;
// - rien, ou texte qui n'est pas une adresse → rien.
function afficherVideoPopup(ev) {
    const conteneur = document.getElementById("popup-video");
    conteneur.replaceChildren(); // (arrête aussi une vidéo en cours)
    const reconnue = ev.video ? videosReconnues[ev.video] : null;

    if (reconnue) {
        conteneur.append(Video.creer({ ...reconnue, titre: ev.titre }));
    } else if (/^https?:\/\/\S+$/i.test(ev.video)) {
        const lien = creer("a", "popup-lien-video");
        lien.href = ev.video;
        lien.target = "_blank";
        lien.rel = "noopener noreferrer";
        lien.append(`${T.voirVideo} ↗`, creer("span", "visuellement-masque", ` ${T.nouvelOnglet}`));
        conteneur.append(lien);
    }
    conteneur.hidden = !conteneur.children.length;
}

// La date de la popup : « lundi 9 novembre, 10h – 11h30 »,
// ou, sur plusieurs jours, « du samedi 5 décembre, 18h, au dimanche 6 décembre, 2h »
function textePopupDate(ev) {
    const jour = formatJourPopup.format(dateDepuisCle(ev.jour));
    if (ev.jourFin && ev.jourFin !== ev.jour) {
        const jourFin = formatJourPopup.format(dateDepuisCle(ev.jourFin));
        return T.dateSurPlusieursJours(jour, T.horaire(ev.debut), jourFin, T.horaire(ev.fin));
    }
    return T.dateEtHoraire(jour, T.plage(T.horaire(ev.debut), T.horaire(ev.fin)));
}

// Ouvre la popup d'un événement. declencheur : l'élément cliqué (il retrouve le focus à la fermeture).
function ouvrirPopup(ev, declencheur = null) {
    const popup = document.getElementById("popup");
    // Même couleur que la carte (sans sujet : le CSS met la couleur neutre)
    appliquerCouleur(popup, ev);

    remplirOuCacher("popup-type", nomType(ev));
    remplirOuCacher("popup-special", ev.special ? EvenementSpecial.T.annonce : ""); // « Événement spécial »
    remplirOuCacher("popup-importance", T.importances[ev.importance] ?? ""); // normal : rien
    remplirOuCacher("popup-titre", ev.titre);
    remplirOuCacher("popup-date", textePopupDate(ev));

    afficherImagePopup(ev);
    afficherVideoPopup(ev);

    const infos = document.getElementById("popup-infos");
    infos.replaceChildren();
    ajouterLignePopup(infos, T.sujets, ev.sujets.map((s) => sujets.get(s).nom).join(" · "), "sujets");
    ajouterLignePopup(infos, T.quoi, ev.quoi, "quoi");
    ajouterLignePopup(infos, T.qui, ev.qui, "qui");
    ajouterLignePopup(infos, T.ou, ev.ou, "ou");
    infos.hidden = !infos.children.length;

    remplirOuCacher("popup-description", ev.description);

    idPopupOuverte = ev.id;
    declencheurPopup = declencheur;
    popup.showModal();
    popup.scrollTop = 0; // toujours ouverte en haut
}

function preparerPopup() {
    const popup = document.getElementById("popup");

    document.getElementById("popup-fermer").addEventListener("click", () => popup.close());

    // Clic en dehors : le fond grisé fait partie du <dialog> lui-même,
    // alors que le contenu est dans .popup-contenu. Si on clique sur le <dialog>
    // et pas sur un de ses enfants, c'est qu'on a cliqué à côté.
    popup.addEventListener("click", (e) => {
        if (e.target === popup) popup.close();
    });

    // Image qui ne se charge pas : d'abord, on essaie l'image envoyée (si c'était la version
    // réduite) ; si elle manque aussi, on la cache plutôt qu'afficher une icône cassée.
    document.getElementById("popup-image").addEventListener("error", (e) => {
        const image = e.target;
        if (image.hasAttribute("srcset") && !image.dataset.secours && image.dataset.original) {
            image.dataset.secours = "oui";
            image.removeAttribute("srcset");
            image.removeAttribute("width");
            image.removeAttribute("height");
            image.src = image.dataset.original;
            return;
        }
        image.hidden = true;
    });

    // À la fermeture (bouton, Échap ou clic dehors) : le focus revient sur ce qui a ouvert
    // la popup ; si la grille a été redessinée entre-temps, sur la carte du même événement
    popup.addEventListener("close", () => {
        // Une vidéo en cours de lecture s'arrête avec la fenêtre (son lecteur est retiré)
        document.getElementById("popup-video").replaceChildren();
        if (declencheurPopup?.isConnected) declencheurPopup.focus();
        else document.querySelector(`.agenda-carte[data-id="${idPopupOuverte}"]`)?.focus();
    });
}

/* ----------------------------------------------------------
   ÉVÉNEMENT SPÉCIAL : demi-cercle en bas au centre de la page
   Le choix (en cours ou à venir ; s'il y en a plusieurs, le
   dernier de la liste) est fait par special.js, partagé avec
   l'accueil. L'événement reste aussi dans la grille, à son
   horaire. Au clic sur le demi-cercle : sa popup.
   ---------------------------------------------------------- */
let donneesAgenda = null;    // contenu brut de agenda.json (pour choisir l'événement spécial)
let evenementSpecial = null; // l'événement montré par le demi-cercle, ou null

function afficherSpecial() {
    const choisi = donneesAgenda ? EvenementSpecial.choisir(donneesAgenda) : null;
    evenementSpecial = null;
    if (choisi) {
        // Même préparation que pour la grille, mais sans ses limites (week-end, 9h–21h, un seul jour).
        // (Les avertissements éventuels sont déjà écrits par preparerEvenements.)
        evenementSpecial = creerEvenement(choisi.brut, choisi.index, lireDate(choisi.debut), lireDate(choisi.fin), () => {});
        // Même couleur que sa carte : celle de son premier sujet (sans sujet : le bleu intense)
        EvenementSpecial.appliquerCouleur(document.getElementById("special"), couleurDe(evenementSpecial));
        EvenementSpecial.remplir(document.getElementById("special"), choisi);
    }
    document.getElementById("special").hidden = !evenementSpecial;
    // Une fois visible : le titre doit tenir sur l'arc (sinon il rapetisse)
    if (evenementSpecial) EvenementSpecial.ajusterTitre(document.getElementById("special"));
    // Le CSS laisse alors de la place sous la grille, pour que le demi-cercle ne cache rien
    document.body.classList.toggle("a-special", Boolean(evenementSpecial));
}

// Arrivée depuis l'accueil (?special) : la popup de l'événement spécial s'ouvre.
// Le paramètre est retiré de l'adresse : recharger la page ne la rouvre pas.
function ouvrirSpecialDemande() {
    const parametres = new URLSearchParams(location.search);
    if (!parametres.has(PARAMETRE_SPECIAL)) return;
    parametres.delete(PARAMETRE_SPECIAL);
    const recherche = parametres.toString();
    history.replaceState(null, "", `${location.pathname}${recherche ? `?${recherche}` : ""}${location.hash}`);
    if (evenementSpecial) ouvrirPopup(evenementSpecial, document.getElementById("special"));
}

function preparerSpecial() {
    const bouton = document.getElementById("special");
    // Le contour des picots (calculé une fois : il tourne grâce aux variables CSS)
    bouton.querySelector(".special-picots").style.setProperty("--forme-picots", EvenementSpecial.formePicots());
    bouton.addEventListener("click", () => {
        if (evenementSpecial) ouvrirPopup(evenementSpecial, bouton);
    });
    // Quand les polices sont chargées, la longueur du titre change : on réajuste sa taille
    document.fonts.ready.then(() => {
        if (!bouton.hidden) EvenementSpecial.ajusterTitre(bouton);
    });
    // La taille du titre suit celle de « Ressources », qui change avec la largeur de la fenêtre
    EvenementSpecial.suivreLaFenetre(bouton);
}

function afficherMessage(contenu) {
    const message = document.getElementById("agenda-message");
    message.textContent = contenu;
    message.hidden = false;
}

/* ----------------------------------------------------------
   CHARGEMENT DES DONNÉES
   ---------------------------------------------------------- */
// Lit un fichier JSON du site, toujours dans sa dernière version :
// ?v=… change à chaque fois, le serveur de GitHub Pages ne peut pas
// renvoyer une vieille copie. cache: "no-store" fait pareil côté navigateur.
async function chargerJson(fichier) {
    const reponse = await fetch(`${fichier}?v=${Date.now()}`, { cache: "no-store" });
    if (!reponse.ok) throw new Error(`réponse HTTP ${reponse.status} pour ${fichier}`);
    return reponse.json();
}

// La liste des sujets. En cas d'échec, l'agenda s'affiche quand même :
// liste vide, donc cartes de couleur neutre (pas de message à l'écran).
async function chargerSujets() {
    try {
        return lireSujets(await chargerJson(FICHIER_SUJETS));
    } catch (erreur) {
        console.warn("[agenda] Liste des sujets indisponible : les cartes gardent la couleur neutre.", erreur);
        return new Map();
    }
}

// Une image réduite { src, srcset, largeur, hauteur } valide (une adresse du site, des dimensions) → nettoyée ; sinon null
function lireReduite(r) {
    const adresseDuSite = typeof r?.src === "string" && /^\/(?!\/)/.test(r.src);
    if (!adresseDuSite || typeof r.srcset !== "string" || !(r.largeur > 0) || !(r.hauteur > 0)) return null;
    return { src: r.src, srcset: r.srcset, largeur: Number(r.largeur), hauteur: Number(r.hauteur) };
}

// Les images réduites et les vidéos reconnues. Chaque entrée est vérifiée ; en cas d'échec,
// listes vides : les images s'affichent telles qu'envoyées, les vidéos comme de simples liens.
async function chargerImages() {
    const resultat = { images: {}, videos: {} };
    try {
        const donnees = await chargerJson(FICHIER_IMAGES);
        for (const [original, r] of Object.entries(donnees?.images ?? {})) {
            const reduite = lireReduite(r);
            if (reduite) resultat.images[original] = reduite;
        }
        for (const [lien, v] of Object.entries(donnees?.videos ?? {})) {
            const valide = /^[A-Za-z0-9_-]{11}$/.test(v?.id ?? "") && /^https:\/\/www\.youtube\.com\//.test(v?.adresse ?? "");
            if (valide) {
                resultat.videos[lien] = { id: v.id, debut: Number(v.debut) || 0, adresse: v.adresse, miniature: lireReduite(v.miniature) };
            }
        }
    } catch (erreur) {
        console.warn("[agenda] Images réduites et vidéos indisponibles : images telles qu'envoyées, vidéos en simples liens.", erreur);
    }
    return resultat;
}

async function chargerEvenements() {
    const fichier = MODE_TEST ? FICHIER_TEST : FICHIER_DONNEES;
    const sujetsEnCours = chargerSujets(); // les fichiers sont demandés en même temps
    const imagesEnCours = chargerImages();
    try {
        const donnees = await chargerJson(fichier);
        sujets = await sujetsEnCours;    // il faut les sujets avant de préparer les événements
        ({ images: imagesReduites, videos: videosReconnues } = await imagesEnCours);
        evenements = preparerEvenements(donnees);
        donneesAgenda = donnees;         // gardé pour choisir l'événement spécial (et le revérifier)
        etatChargement = "charge";
    } catch (erreur) {
        console.error("[agenda] Chargement impossible :", erreur);
        etatChargement = "erreur";
        afficherMessage(T.erreurChargement);
    }
    afficher();
    afficherSpecial();
    ouvrirSpecialDemande();
}

/* ----------------------------------------------------------
   DÉMARRAGE
   ---------------------------------------------------------- */
if (MODE_TEST) {
    const badge = creer("p", "agenda-badge-test", `${T.modeTest} (${FICHIER_TEST})`);
    document.querySelector(".agenda").prepend(badge);
}

remplirTextesFixes();
preparerPopup();
preparerSpecial();
lireAdresse();                               // jour choisi = celui de l'adresse, sinon aujourd'hui
afficher();                                   // grille vide tout de suite
nbJours = calculerNbJours();                  // maintenant que la page existe, on peut la mesurer
afficher();
chargerEvenements();                          // puis les cartes, dès que le fichier arrive

// Boutons de la barre de semaine
document.getElementById("semaine-precedente").addEventListener("click", () => allerAuJour(ajouterJours(jourSelectionne, -7)));
document.getElementById("semaine-suivante").addEventListener("click", () => allerAuJour(ajouterJours(jourSelectionne, 7)));
document.getElementById("bouton-aujourdhui").addEventListener("click", () => allerAuJour(jourOuvre(maintenantParis().cle)));

// Bouton retour / avance du navigateur, ou lien partagé ouvert dans l'onglet
window.addEventListener("hashchange", () => {
    lireAdresse();
    afficher();
});

// Fenêtre redimensionnée : on recalcule 7, 3 ou 1 jour, et on redessine seulement si ça change
new ResizeObserver(() => {
    const n = calculerNbJours();
    if (n !== nbJours) {
        nbJours = n;
        afficher();
    }
}).observe(document.getElementById("barre-jours"));

// Chaque minute : le trait de l'heure avance, et le demi-cercle disparaît si l'événement spécial est fini
setInterval(() => {
    placerTraitMaintenant();
    afficherSpecial();
}, 60 * 1000);
