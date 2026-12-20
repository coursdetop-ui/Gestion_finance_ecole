/* =========================================================================
   GESTION FINANCE ÉCOLE SÉNÉGAL — Configuration centrale
   >>> SEUL ENDROIT OÙ MODIFIER LA VERSION ET LES INFORMATIONS LÉGALES <<<
   Tous les écrans (tableau de bord, À propos, pied de page, PDF, Excel)
   lisent ces valeurs : impossible d'avoir une version incohérente.
   ========================================================================= */
const APP = {
  nom: 'GESTION FINANCE ÉCOLE SÉNÉGAL',
  nomCourt: 'GFE Sénégal',
  version: '1.7.2',
  dateVersion: '26/10/2026',

  /**
   * Année du copyright : automatique (année civile en cours sur l'appareil),
   * sauf si `anneeCopyrightFixe` est renseignée (ex. 2026) pour figer la date
   * de première publication.
   */
  anneeCopyrightFixe: null,

  /**
   * Texte de copyright affiché dans le pied de page de l'application, la page
   * À propos, les PDF, les fichiers Excel et les impressions.
   * Le nom du logiciel et la version sont injectés automatiquement pour rester
   * synchronisés avec la configuration : un seul endroit à modifier.
   */
  get anneeCopyright() {
    return this.anneeCopyrightFixe || new Date().getFullYear();
  },
  get copyright() {
    return `© ${this.anneeCopyright} ${this.developpeur} — ${this.nom} — Version ${this.version}`;
  },

  developpeur: 'Amadou Top',
  support: 'coursdetop@gmail.com',
  devise: 'FCFA',
  schemaVersion: 3,          // version du schéma de la base locale (migrations)
  formatSauvegarde: 'GFE-SN-BACKUP',
  versionSauvegarde: 3,
  lockMinDelay: 1,

  // Historique des versions — affiché dans « Notes de mise à jour »
  historique: [
    {
      version: '1.7.2',
      date: '26/10/2026',
      type: 'Correctif',
      changements: [
        'Rapports : toutes les dépenses s’affichent désormais. Une pièce enregistrée sans année scolaire, datée au format JJ/MM/AAAA (ou sans date, ou horodatée) n’est plus écartée des rapports : le total reste identique, seule la fuite d’affichage est corrigée.',
        'Le contrôle des dates accepte tous les formats courants (JJ/MM/AAAA, JJ-MM-AAAA, AAAA/MM/JJ, ISO horodaté) et ne rejette jamais une date illisible : la pièce est présentée, jamais supprimée en silence.',
        'Le statut des pièces est lu sans tenir compte des accents ni des majuscules : une pièce « Annulée » reste exclue des totaux et comptée dans les pièces annulées, une pièce « validée » n’est plus écartée par erreur.',
        'Une pièce rattachée à une autre année scolaire est annoncée dans le rapport (nombre et montant) au lieu de disparaître.',
        'Le rapport n’imprime plus de bloc « contrôle de cohérence » : l’outil de contrôle des données reste disponible dans l’écran Rapports, avec la correction assistée et le journal des modifications.',
        'Bas des tableaux allégé : ne restent que la ligne des totaux et les emplacements de signature. Les phrases de synthèse, le copyright, la mention du développeur et la date de génération ne figurent plus dans les documents ; le copyright reste affiché dans l’application.',
        'Les pièces écartées d’un rapport (hors période, autre année) sont toujours signalées, car aucune donnée ne doit être masquée en silence.',
        'Aucune modification de données : dépenses, recettes, totaux et sauvegardes restent inchangés.'
      ]
    },
    {
      version: '1.7.1',
      date: '26/10/2026',
      type: 'Correctif',
      changements: [
        'Rapport détaillé des dépenses : chaque pièce est désormais suivie du détail de ses lignes d’articles (désignation, quantité × prix unitaire, total de la ligne). Aucune ligne de dépense ne peut plus être omise du rapport.',
        'Période par défaut des rapports à période libre : l’année scolaire en cours (et non le mois courant), pour qu’une dépense ou une recette d’un autre mois ne disparaisse plus du rapport sans que l’utilisateur l’ait demandé.',
        'Les pièces enregistrées hors de la période choisie sont annoncées dans la synthèse du rapport (nombre et montant), avec la marche à suivre : rien n’est masqué en silence.',
        'Mise en forme : les lignes d’articles apparaissent en retrait, en italique et en gris, dans l’aperçu, le PDF et l’impression A4.',
        'Contrôle de cohérence du rapport : les lignes d’articles sont écartées du calcul, le total du pied reste la somme des pièces (aucune fausse alerte).',
        'Aucune modification de données : les dépenses, leurs lignes et les totaux restent identiques.'
      ]
    },
    {
      version: '1.7.0',
      date: '26/10/2026',
      type: 'Mise à jour',
      changements: [
        'Animations modernes et sobres : transitions de page courtes (fondu 200 ms, glissement horizontal selon le menu), apparition progressive des cartes et des formulaires.',
        'Tableau de bord : arrière-plan animé très discret (vagues lentes et particules géométriques, opacité faible), désactivable dans les paramètres.',
        'Compteurs animés sur toutes les statistiques (total encaissé, dépenses, solde, élèves ayant payé, restant à payer, taux d’encaissement), barres qui montent, courbe qui se dessine, cercle de progression animé de 0 % au taux réel.',
        'Encaissement : coche animée, montant qui s’incrémente, message « Encaissement enregistré », confettis de 1 à 2 secondes et son de validation très discret ; le solde et les totaux du tableau de bord sont actualisés automatiquement.',
        'Reçu : apparition en fondu, mention « Reçu généré » et actions Imprimer / PDF / Partager directement depuis la confirmation.',
        'Dépense : animation de sortie de caisse avec le montant décrémenté et mention « Dépense enregistrée ».',
        'Objectifs d’encaissement : animation à 50 %, badge à 75 %, trophée et confettis à 100 % — célébrés une seule fois par année scolaire.',
        'Sauvegarde et synchronisation : indicateur animé dans l’en-tête (rotation pendant l’opération, ✓ en cas de succès, ⚠️ en cas d’échec) sans jamais bloquer l’utilisateur.',
        'Notifications animées (✓ succès, ℹ️ information, ⚠️ avertissement, ❌ erreur) avec glissement à l’apparition et disparition en fondu.',
        'Navigation par classe CI → CP → CE1 → CE2 → CM1 → CM2 : transition rapide indiquant le sens du changement.',
        'Paramètres → Préférences : quatre réglages (Animations, Confettis, Sons, Réduire les animations) + bouton de test ; la préférence système « réduire les animations » est toujours respectée.',
        'Performances : animations CSS/GPU, un seul canvas peu sollicité (24 images/s, suspendu quand l’onglet est masqué), aucun fichier audio ni bibliothèque supplémentaire — hors ligne conservé, batterie préservée.',
        'Aucune migration de données : schéma local et format de sauvegarde inchangés (v3).'
      ]
    },
    {
      version: '1.6.3',
      date: '26/10/2026',
      type: 'Mise à jour',
      changements: [
        'Correction des calculs : le montant enregistré d’une recette fait foi dans les rapports ; quantité × prix unitaire ne sert plus qu’au contrôle et au secours (plus de montant personnalisé écrasé en silence).',
        'Les encaissements sont désormais rattachés à l’élève : un changement de classe ne fait plus disparaître la recette d’une classe ni doubler une autre.',
        'Répartition par mode de paiement de nouveau cohérente avec le total encaissé (règlement mixte compris).',
        'Les élèves retirés ne sont plus comptés dans l’effectif des classes, et les soldes de fin de rapport sont recalculés sur les seules opérations valides.',
        'Nouveau bouton 🔄 « Actualiser » et rechargement automatique à l’ouverture de l’écran Rapports : tout rapport reflète immédiatement les modifications faites ailleurs (autre écran, autre onglet).',
        'Contrôle de cohérence imprimé dans chaque rapport (PDF, Excel, impression) : vérification arithmétique du rapport (somme des lignes = pied, solde de fin, pourcentages) et liste des anomalies de données détectées.',
        'Écran Rapports : carte « Contrôle des données » classant les anomalies par gravité (erreur de calcul, à vérifier, information), avec lien vers l’écran concerné et correction assistée 🔧 (montant de dépense recalculé, montant de recette aligné, classe d’encaissement alignée).',
        'Chaque correction automatique est journalisée (valeurs avant/après, auteur, horodatage) et reste annulable par l’historique des modifications.',
        'Écritures en base sécurisées : le chargement attend la validation de la transaction, un rafraîchissement ne peut plus afficher une valeur périmée.',
        'Aucune migration de données : schéma local et format de sauvegarde inchangés (v3).'
      ]
    },
    {
      version: '1.6.2',
      date: '26/10/2026',
      type: 'Mise à jour',
      changements: [
        'Changement de classe d’un élève : la classe se choisit désormais dans une liste déroulante des classes existantes (plus aucune faute de frappe possible).',
        'Le déplacement est annoncé avant validation (ancienne → nouvelle classe), historisé sur l’élève et dans le journal des modifications, et les encaissements déjà effectués sont conservés à l’identique.',
        'La case « adapter le montant attendu au tarif de la nouvelle classe » évite d’écraser un montant personnalisé sans accord ; le numéro d’ordre est proposé à la suite dans la classe d’accueil.',
        'Un bouton 🔀 « Changer de classe » est ajouté dans la fiche de classe et dans la liste des inscriptions.',
        'Tableau de bord interactif : période sélectionnable (année scolaire, ce mois, aujourd’hui, période libre avec dates), cartes de synthèse cliquables vers le journal, les recettes, les dépenses et les restes à percevoir.',
        'Le graphique mensuel est cliquable : un mois choisi affiche son détail (recettes, dépenses, reste du mois, répartition par catégorie et par nature).',
        'Les dernières opérations peuvent être filtrées (toutes / recettes / dépenses) et leur nombre ajusté (7, 15 ou 30) ; chaque classe renvoie vers sa fiche.',
        'Import Excel des dépenses effectuées : fichier .xlsx, .xls ou .csv, colonnes reconnues automatiquement (date, fournisseur, nature, motif, mode, facture, désignation, quantité, prix unitaire, montant), contrôle ligne par ligne avec aperçu avant enregistrement, détection des doublons et modèle Excel prêt à remplir.',
        'Aucune migration de données : schéma local et format de sauvegarde inchangés (v3).'
      ]
    },
    {
      version: '1.6.1',
      date: '13/11/2026',
      type: 'Correctif',
      changements: [
        'Rapports : la ligne « Solde de début de période » est supprimée de tous les rapports (journalier, hebdomadaire, mensuel, annuel, année scolaire, caisse, récapitulatif, clôture).',
        'Le récapitulatif recettes / dépenses enchaîne désormais directement sur le résultat de la période puis le solde de fin de période.',
        'Les soldes de fin restent affichés (solde de fin de journée, de période, de caisse, de clôture) : rien d’autre ne change dans les calculs.',
        'Un rapport sans opération affiche un tiret au lieu du montant d’ouverture dans la colonne des soldes.',
        'Aucune migration de données : schéma local et format de sauvegarde inchangés (v3).'
      ]
    },
    {
      version: '1.6.0',
      date: '12/11/2026',
      type: 'Mise à jour',
      changements: [
        'Nouvelle « Synchronisation automatique par Internet » : les appareils de l’école échangent leurs données tout seuls, dès qu’ils ont du réseau — plus besoin d’exporter puis d’importer un fichier.',
        'Serveur de synchronisation fourni avec l’application (dossier serveur-sync) : léger, sans dépendance, protégé par un code école et une clé secrète, hébergeable gratuitement ou sur le serveur de l’école.',
        'Fréquence réglable (1, 5, 10, 15, 30 ou 60 minutes), synchronisation immédiate dès que la connexion revient, bouton « Synchroniser maintenant » et état détaillé (dernière synchronisation, prochaine, dernier échange).',
        'Mêmes règles de fusion qu’en mode fichier : rien n’est effacé, aucun doublon, la modification la plus récente l’emporte, les compteurs de reçus et de dépenses sont alignés sur la valeur la plus élevée.',
        'Les comptes utilisateurs (codes PIN) et les réglages ne transitent jamais ; la clé secrète n’est jamais stockée en clair sur le serveur ; les échanges se font en HTTPS.',
        'Bouton « Créer l’espace école » et « Tester la connexion », liste des appareils de l’espace, mise en pause possible : l’application continue de fonctionner hors ligne sans le serveur.',
        'La synchronisation par fichier (export/import) reste disponible : elle fonctionne sans Internet et sert de secours si le serveur est indisponible.',
        'Aucune migration de données : schéma local et format de sauvegarde inchangés (v3).'
      ]
    },
    {
      version: '1.5.0',
      date: '11/11/2026',
      type: 'Mise à jour',
      changements: [
        'Inscriptions : nouveau filtre « ⏳ Reste à percevoir (non soldés) » pour isoler d’un seul coup les élèves qui doivent encore payer.',
        'Nouveau tri « Reste à percevoir (décroissant / croissant) » : les plus gros montants restant à recouvrer apparaissent en tête.',
        'Totaux des lignes affichées en bas du tableau (attendu, encaissé, reste) et bandeau de synthèse : « X élèves · Y F restent à percevoir ».',
        'Synchronisation entre appareils (Android ↔ ordinateur) sans Internet : export d’un paquet de synchronisation, puis fusion sur l’autre appareil.',
        'Fusion intelligente : ajoute les données absentes, met à jour celles modifiées ailleurs, conserve les plus récentes localement, ne supprime rien et ne crée aucun doublon.',
        'Aperçu de la fusion avant validation (ajouts, mises à jour, données déjà à jour, conflits, détail par catégorie) et copie de sécurité automatique.',
        'Les comptes utilisateurs et les réglages ne sont pas synchronisés ; les numéros de reçus et de dépenses déjà utilisés ne sont jamais réattribués.',
        'Nom d’appareil personnalisable (« Bureau du directeur », « Téléphone direction ») et journal des modifications renseigné à chaque export et chaque fusion.',
        'Rapports : le tableau mensuel ne conserve que les colonnes Mois, Recettes, Dépenses et Reste — « Résultat » et « Solde cumulé » sont retirés (PDF, Excel et impression).',
        'Aucune migration de données : schéma local et format de sauvegarde inchangés (v3).'
      ]
    },
    {
      version: '1.4.0',
      date: '04/11/2026',
      type: 'Mise à jour',
      changements: [
        'Inscriptions : nouvelle case « 🙈 Masquer les élèves encaissés » — seuls les élèves qui doivent encore payer restent affichés.',
        'Le masquage s’applique aussi aux élèves exonérés (rien à percevoir) et fonctionne avec la recherche, le filtre de classe et le filtre de situation.',
        'Le choix est mémorisé sur l’appareil : l’écran s’ouvre directement sur la liste des élèves non soldés, et le nombre d’élèves masqués est rappelé.',
        'La fiche d’une classe propose la même case à cocher ; la fiche imprimée (PDF) et l’export Excel contiennent toujours la classe entière.',
        'Import de la liste des élèves depuis un fichier Excel (.xlsx, .xls) ou CSV — bouton « 📥 Importer des élèves » dans Inscriptions et dans Classes et élèves.',
        'Import contrôlé : un aperçu affiche le nombre d’élèves à importer, les doublons ignorés, les lignes en erreur (avec leur numéro de ligne) et les classes à créer. Rien n’est enregistré avant validation.',
        'Colonnes reconnues dans n’importe quel ordre et sans tenir compte des accents : Classe, Numéro d’ordre, Prénom, Nom, Montant attendu, Observation, Exonéré ; une colonne unique « Nom et prénom » est acceptée.',
        'Import intelligent : classe d’accueil choisissable, création automatique des classes absentes, numéro d’ordre attribué à la suite, montant par défaut = tarif de la classe, élèves exonérés pris en charge.',
        'Modèle Excel enrichi (colonne « Exonéré » et feuille « Mode d’emploi ») et journal d’audit renseigné pour chaque importation.',
        'Nouvelle édition bureau pour Windows 10 et 11 : installateur .exe (application hors ligne, mêmes écrans, mêmes documents, mêmes données locales).',
        'Aucune migration de données : schéma local et format de sauvegarde inchangés (v3).'
      ]
    },
    {
      version: '1.3.0',
      date: '27/10/2026',
      type: 'Mise à jour',
      changements: [
        'Encaissements : le bouton « Encaisser » disparaît dès qu’un élève a entièrement réglé sa contribution (remplacé par la pastille « ✔ Soldé ») — plus aucun risque de double encaissement.',
        'Les élèves encore redevables (paiement partiel) conservent le bouton, avec le reste à payer rappelé dans la fiche.',
        'Sauvegarde automatique : une copie complète des données est enregistrée toutes les 5 minutes sur l’appareil, sans Internet.',
        'Trois copies tournent en permanence (environ 15 minutes d’historique) ; une copie n’est écrite que si les données ont changé.',
        'Nouvelle carte « Sauvegardes automatiques » dans l’écran Sauvegarde : état, prochaine échéance, téléchargement et restauration d’une copie en un clic.',
        'Réglage possible dans Paramètres → Préférences : activation/désactivation et fréquence (1, 5, 10, 15, 30 ou 60 minutes).',
        'Aucune migration de données : schéma local et format de sauvegarde inchangés (v3).'
      ]
    },
    {
      version: '1.2.0',
      date: '27/10/2026',
      type: 'Mise à jour',
      changements: [
        'En-tête officiel des documents : le drapeau du Sénégal (à gauche) et l’emblème du Ministère de l’Éducation nationale (à droite) encadrent chaque document généré.',
        'Les informations sont centrées entre les deux images, avec le nom de l’établissement en gros caractères et en gras (taille automatiquement ajustée aux noms longs).',
        'Appliqué aux reçus d’encaissement, aux bons de dépense / factures, aux 12 rapports PDF et aux impressions A4.',
        'Les deux images sont embarquées dans l’application (dossier img/) et incorporées aux fichiers PDF et aux pages d’impression : elles restent visibles hors ligne et dans l’APK.',
        'Exports Excel : en-tête administratif complété (République du Sénégal, Ministère, nom de l’école en majuscules, code, inspection, commune).',
        'Aucune migration de données : schéma local et format de sauvegarde inchangés (v3).'
      ]
    },
    {
      version: '1.1.0',
      date: '26/10/2026',
      type: 'Mise à jour majeure',
      changements: [
        'Correction du défaut qui empêchait de voir et d’imprimer les documents dans l’application Android : les PDF, classeurs Excel et rapports sont désormais réellement enregistrés.',
        'Nouveau greffon Android « Documents » : ouverture dans la visionneuse, impression par le service d’impression du téléphone (imprimante ou « Enregistrer en PDF »), partage (WhatsApp, e-mail, Drive) et enregistrement dans le dossier Téléchargements.',
        'Chaque PDF généré (reçu, bon de dépense, rapport) ouvre un panneau d’actions : Ouvrir, Imprimer, Téléchargements, Partager.',
        'Impression des rapports A4 sans fenêtre surgissante : rendu hors écran puis dialogue d’impression du système (navigateur : iframe d’impression).',
        'Pièces justificatives affichées dans l’application (plus de fenêtre surgissante bloquée) avec enregistrement du fichier.',
        'Les sauvegardes JSON sont enregistrées dans le dossier Téléchargements du téléphone.',
        'Le code source est complet : le projet se recompile à l’identique (dépendances Capacitor installées, greffon natif inclus).'
      ]
    },
    {
      version: '1.0.1',
      date: '26/10/2026',
      type: 'Correctif',
      changements: [
        'Correctif du copyright : le texte affiché est désormais « © [année] Amadou Top — GESTION FINANCE ÉCOLE SÉNÉGAL — Version 1.0.1 ».',
        'L’année du copyright est calculée automatiquement à partir de l’année civile de l’appareil (modifiable via APP.anneeCopyrightFixe).',
        'Le nom affiché dans le copyright utilise le nom officiel du logiciel (APP.nom) au lieu de l’ancienne mention « GESTION ESSAI CM2 ».',
        'Correction appliquée partout : pied de page de l’application, page À propos, reçus et factures PDF, rapports PDF/Excel, impressions A4.',
        'Documents PDF : les tirets longs, apostrophes typographiques et ligatures ne sont plus perdus à l’impression (équivalents lisibles appliqués aux polices standard).',
        'Tableau de bord : l’évolution mensuelle couvre désormais toute l’année scolaire (mois à venir affichés à zéro).',
        'Interface mobile : en-tête ajusté pour que le nom de l’application ne soit plus tronqué par les pastilles.',
        'Mise à jour sans perte de données : schéma local et format de sauvegarde inchangés (v3).'
      ]
    },
    {
      version: '1.0.0',
      date: '26/10/2026',
      type: 'Version initiale',
      changements: [
        'Tableau de bord complet (soldes, recettes, dépenses, répartitions, évolution mensuelle).',
        'Gestion de l’établissement, des années scolaires et des six classes CI → CM2.',
        'Inscriptions et encaissements par élève avec reçus numérotés et paiements partiels.',
        'Recettes diverses avec calcul automatique quantité × prix unitaire.',
        'Dépenses multi-lignes (factures) avec bon de dépense PDF.',
        'Journal de caisse chronologique avec solde progressif et filtres.',
        '12 rapports financiers exportables en PDF et Excel (format A4).',
        'Sauvegarde / restauration JSON avec contrôle d’intégrité et migration.',
        'Gestion des rôles (administrateur, gestionnaire, lecteur) par code PIN local.',
        'Fonctionnement 100 % hors ligne (IndexedDB + Service Worker) et PWA installable.',
        'Projet Android Capacitor prêt à compiler en APK.'
      ]
    }
  ]
};

// Classes par défaut exigées par le cahier des charges
const CLASSES_DEFAUT = ['CI', 'CP', 'CE1', 'CE2', 'CM1', 'CM2'];

const CATEGORIES_RECETTES = [
  'Inscriptions et contributions scolaires',
  'Contributions du CGE',
  'Subventions',
  'Dons',
  'Cotisations',
  'Vente de documents',
  'Autres recettes'
];

const NATURES_DEPENSES = [
  'Fournitures scolaires',
  'Entretien et réparations',
  'Eau et électricité',
  'Transport',
  'Fonctionnement administratif',
  'Activités pédagogiques',
  'Santé et hygiène',
  'Équipement',
  'Salaires et vacations',
  'Autres dépenses'
];

const MODES_PAIEMENT = ['Espèces', 'Wave', 'Orange Money', 'Virement', 'Autre'];

const ROLES = {
  admin: 'Administrateur',
  gestionnaire: 'Gestionnaire financier',
  lecteur: 'Lecteur / Contrôleur'
};

// Droits par rôle. 'ecriture' = créer/modifier ; 'admin' = paramètres + annulations
const DROITS = {
  admin: { ecriture: true, annulation: true, parametres: true, sauvegarde: true, utilisateurs: true, export: true },
  gestionnaire: { ecriture: true, annulation: true, parametres: false, sauvegarde: true, utilisateurs: false, export: true },
  lecteur: { ecriture: false, annulation: false, parametres: false, sauvegarde: true, utilisateurs: false, export: true }
};

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { APP, CLASSES_DEFAUT, CATEGORIES_RECETTES, NATURES_DEPENSES, MODES_PAIEMENT, ROLES, DROITS };
}

/* Export global (accès depuis la console, les tests et les documents) */
if (typeof window !== 'undefined') {
  window.APP = APP;
  window.CLASSES_DEFAUT = CLASSES_DEFAUT;
  window.CATEGORIES_RECETTES = CATEGORIES_RECETTES;
  window.NATURES_DEPENSES = NATURES_DEPENSES;
  window.MODES_PAIEMENT = MODES_PAIEMENT;
  window.ROLES = ROLES;
  window.DROITS = DROITS;
}
