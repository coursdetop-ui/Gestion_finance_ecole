/* =========================================================================
   SAUVEGARDE AUTOMATIQUE
   -------------------------------------------------------------------------
   Une copie complète des données (établissement, années, classes, élèves,
   paiements, recettes, dépenses, paramètres, utilisateurs, journal) est
   enregistrée automatiquement **toutes les 5 minutes** dans la base locale.
   Trois copies tournent en permanence (rotation) : la plus ancienne est
   remplacée par la nouvelle, ce qui donne environ 15 minutes d'historique.

   Points importants :
   • aucune donnée n'est envoyée sur Internet (tout reste sur l'appareil) ;
   • une copie n'est écrite que si les données ont réellement changé ;
   • l'intervalle est réglable (5 min par défaut) et peut être désactivé
     dans Paramètres → Préférences ;
   • une copie peut être téléchargée (fichier JSON) ou restaurée depuis
     l'écran Sauvegarde et restauration.
   ========================================================================= */
const SauvegardeAuto = (function () {
  const INTERVALLE_DEFAUT = 5;   // minutes
  const INTERVALLE_MIN = 1;
  const INTERVALLE_MAX = 120;
  const MAX_COPIES = 3;          // rotation : 3 × 5 min ≈ 15 min d'historique
  const CLE_META = 'sauvegarde_auto_meta';
  const PREFIXE_COPIE = 'sauvegarde_auto_';
  // Paramètres internes exclus des copies (sinon les copies s'emboîtent)
  const PARAMS_EXCLUS = /^sauvegarde_(auto|secours)/;

  let minuteur = null;
  let enCours = false;
  let suspendu = false;
  let dernierEssai = null;

  const cleCopie = (index) => `${PREFIXE_COPIE}${index}`;

  /* ---------------- Réglages ---------------- */

  function normaliserIntervalle(valeur) {
    const n = Number(valeur);
    if (!Number.isFinite(n) || n <= 0) return INTERVALLE_DEFAUT;
    return Math.min(INTERVALLE_MAX, Math.max(INTERVALLE_MIN, Math.round(n)));
  }

  function reglages() {
    const p = (window.App && App.etat && App.etat.parametres) || {};
    return {
      active: p.sauvegardeAuto !== false,                       // activée par défaut
      intervalle: normaliserIntervalle(p.sauvegardeAutoMinutes || INTERVALLE_DEFAUT)
    };
  }

  async function definirReglages({ active, intervalle } = {}) {
    const p = (window.App && App.etat && App.etat.parametres) || {};
    if (active !== undefined) p.sauvegardeAuto = !!active;
    if (intervalle !== undefined) p.sauvegardeAutoMinutes = normaliserIntervalle(intervalle);
    if (window.App && App.etat) App.etat.parametres = p;
    await DB.setParam('app', p);
    replanifier();
    return reglages();
  }

  /* ---------------- Empreinte des données ---------------- */

  /** Signature courte : évite d'écrire une copie identique à la précédente. */
  function empreinte(texte) {
    let h1 = 0x811c9dc5, h2 = 0x01000193;
    for (let i = 0; i < texte.length; i++) {
      const c = texte.charCodeAt(i);
      h1 = Math.imul(h1 ^ c, 16777619) >>> 0;
      h2 = Math.imul(h2 + c, 2246822519) >>> 0;
    }
    return `${texte.length.toString(36)}-${h1.toString(36)}-${h2.toString(36)}`;
  }

  /** Retire des données les copies de sauvegarde déjà stockées. */
  function nettoyer(donnees) {
    const d = { ...donnees };
    if (Array.isArray(d.parametres)) {
      d.parametres = d.parametres.filter(p => !PARAMS_EXCLUS.test(String(p.cle || '')));
    }
    return d;
  }

  /* ---------------- Métadonnées et copies ---------------- */

  async function meta() {
    const m = await DB.param(CLE_META);
    return m || { derniere: null, nombre: 0, index: 0, empreinte: null, taille: 0, version: APP.version };
  }

  /** Liste des copies disponibles, de la plus récente à la plus ancienne. */
  async function copies() {
    const liste = [];
    for (let i = 1; i <= MAX_COPIES; i++) {
      const c = await DB.param(cleCopie(i));
      if (c && c.le) {
        liste.push({
          index: i,
          le: c.le,
          taille: c.taille || JSON.stringify(c.donnees || {}).length,
          version: c.version || '',
          etablissement: c.etablissement || '',
          annee: c.annee || '',
          copies: { eleves: (c.donnees && c.donnees.eleves || []).length, recettes: (c.donnees && c.donnees.recettes || []).length, depenses: (c.donnees && c.donnees.depenses || []).length }
        });
      }
    }
    return liste.sort((a, b) => String(b.le).localeCompare(String(a.le)));
  }

  /* ---------------- Copie ---------------- */

  /**
   * Enregistre une copie si les données ont changé (ou si `force` est vrai).
   * Renvoie la copie créée, ou null si rien n'a été fait.
   */
  async function copier({ force = false, source = 'auto' } = {}) {
    if (enCours) return null;
    if (suspendu && !force) return null;
    enCours = true;
    dernierEssai = U.nowISO();
    try {
      const r = reglages();
      if (!r.active && !force) return null;

      const donnees = nettoyer(await DB.exporterTout());
      const texte = JSON.stringify(donnees);
      const empreinteActuelle = empreinte(texte);
      const m = await meta();
      if (!force && m.empreinte === empreinteActuelle) return null;

      const index = (Number(m.index) % MAX_COPIES) + 1;
      const copie = {
        le: U.nowISO(),
        version: APP.version,
        schema: DB.VERSION,
        source,
        taille: texte.length,
        etablissement: (donnees.parametres || []).filter(p => p.cle === 'etablissement').map(p => (p.valeur || {}).nom)[0] || '',
        annee: (window.App && App.anneeLibelle && App.anneeLibelle()) || '',
        empreinte: empreinteActuelle,
        donnees
      };
      await DB.setParam(cleCopie(index), copie);
      const nouvelleMeta = {
        derniere: copie.le,
        nombre: Number(m.nombre || 0) + 1,
        index,
        empreinte: empreinteActuelle,
        taille: texte.length,
        version: APP.version,
        prochaine: new Date(Date.now() + r.intervalle * 60000).toISOString()
      };
      await DB.setParam(CLE_META, nouvelleMeta);
      // Indicateur animé discret : rotation puis ✓ (1.7.0)
      if (typeof Anim !== 'undefined') {
        Anim.indicateurSync('rotation');
        Anim.indicateurSync('ok', 'Sauvegarde automatique enregistrée');
      }
      return copie;
    } catch (e) {
      console.warn('[SauvegardeAuto] copie impossible :', e && e.message ? e.message : e);
      if (typeof Anim !== 'undefined') Anim.indicateurSync('erreur', 'Sauvegarde automatique impossible');
      return null;
    } finally {
      enCours = false;
    }
  }

  /* ---------------- Minuterie ---------------- */

  function arreter() {
    if (minuteur) { clearInterval(minuteur); minuteur = null; }
    if (typeof document !== 'undefined' && document.removeEventListener) {
      document.removeEventListener('visibilitychange', auReveil);
    }
  }

  /** Au retour sur l'application, on rattrape le retard éventuel. */
  async function auReveil() {
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
    const r = reglages();
    if (!r.active) return;
    const m = await meta();
    if (!m.derniere || Date.now() - Date.parse(m.derniere) >= r.intervalle * 60000) await copier();
  }

  function demarrer({ immediat = true } = {}) {
    arreter();
    const r = reglages();
    if (!r.active) return null;
    // Première copie peu après le démarrage (laisse l'application s'initialiser)
    if (immediat) setTimeout(() => { copier().catch(() => { }); }, 20000);
    minuteur = setInterval(() => { copier().catch(() => { }); }, r.intervalle * 60000);
    if (typeof document !== 'undefined' && document.addEventListener) {
      document.addEventListener('visibilitychange', auReveil);
    }
    return r;
  }

  function replanifier() {
    return demarrer({ immediat: false });
  }

  /** Suspend les copies (pendant une restauration, par exemple). */
  function suspendre() { suspendu = true; }
  function reprendre() { suspendu = false; }

  /* ---------------- Restauration / téléchargement ---------------- */

  async function restaurer(index) {
    const c = await DB.param(cleCopie(index));
    if (!c || !c.donnees) throw new Error('Copie automatique introuvable.');
    suspendre();
    try {
      // Une copie de sécurité est prise avant remplacement (écran Sauvegarde)
      await DB.setParam('sauvegarde_secours', { le: U.nowISO(), donnees: await DB.exporterTout() });
      const migrees = await ModSauvegarde.migrer(c.donnees);
      await DB.importerTout(migrees, { remplacer: true });
      await DB.log('restauration', 'app', null, { source: 'sauvegarde_auto', le: c.le });
      if (window.App && App.recharger) await App.recharger();
      return c;
    } finally {
      reprendre();
    }
  }

  async function telecharger(index) {
    const c = await DB.param(cleCopie(index));
    if (!c || !c.donnees) throw new Error('Copie automatique introuvable.');
    const paquet = {
      format: APP.formatSauvegarde,
      versionSauvegarde: APP.versionSauvegarde,
      schemaVersion: DB.VERSION,
      versionLogiciel: APP.version,
      dateExport: c.le,
      origine: 'sauvegarde_automatique',
      etablissement: c.etablissement,
      anneeActive: c.annee,
      donnees: c.donnees
    };
    const contenu = JSON.stringify(paquet, null, 1);
    paquet.empreinte = await U.sha256(JSON.stringify(paquet));
    const nom = `sauvegarde_auto_${U.slug(c.etablissement || 'ecole')}_${String(c.le).slice(0, 16).replace(/[:T]/g, '-')}.json`;
    await Livraison.telecharger(JSON.stringify(paquet, null, 1), nom, 'application/json');
    return nom;
  }

  /** Description lisible de l'état courant (affichée dans les écrans). */
  async function etat() {
    const r = reglages();
    const m = await meta();
    return {
      active: r.active,
      intervalle: r.intervalle,
      derniere: m.derniere,
      nombre: m.nombre || 0,
      taille: m.taille || 0,
      prochaine: m.prochaine || null,
      suspendu,
      enCours,
      dernierEssai,
      copies: await copies()
    };
  }

  return {
    INTERVALLE_DEFAUT, MAX_COPIES, CLE_META, PREFIXE_COPIE,
    reglages, definirReglages, normaliserIntervalle,
    copier, copies, meta, etat, restaurer, telecharger,
    demarrer, arreter, replanifier, suspendre, reprendre,
    _empreinte: empreinte
  };
})();

if (typeof window !== 'undefined') window.SauvegardeAuto = SauvegardeAuto;
