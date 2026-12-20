/* =========================================================================
   SYNCHRONISATION AUTOMATIQUE PAR INTERNET
   -------------------------------------------------------------------------
   Complète la synchronisation par fichier (js/synchronisation.js) : au lieu
   de transporter un fichier JSON d'un appareil à l'autre, les appareils
   déposent leur « paquet de synchronisation » sur un petit serveur de l'école
   (serveur-sync/) et récupèrent celui des autres, dès qu'ils ont Internet.

   Fonctionnement :
     1. l'application construit son paquet et le dépose (POST /api/v1/sync) ;
     2. le serveur renvoie les paquets des AUTRES appareils ;
     3. chaque paquet reçu est analysé puis fusionné avec le moteur local
        (Synchronisation.analyser / fusionner) — mêmes règles qu'en mode fichier :
        ajout, version la plus récente retenue, rien de supprimé, aucun doublon,
        compteurs alignés sur la valeur la plus élevée ;
     4. si la fusion a apporté des données, le paquet enrichi est déposé à
        nouveau pour que les autres appareils en profitent (au plus 3 passes).

   Ce module ne fonctionne QUE si le serveur est configuré (adresse + code
   école + clé secrète). Sans configuration, ou sans réseau, l'application
   continue de fonctionner exactement comme avant, hors ligne.
   ========================================================================= */
const SyncEnLigne = (function () {
  const PARAM = 'synchro_en_ligne';
  const TIMEOUT_MS = 20000;
  const PASSES_MAX = 3;
  const DEFAUT = {
    active: false, url: '', ecole: '', cle: '', intervalleMin: 10,
    derniereSync: null, dernierResultat: null, derniereErreur: null
  };

  let enCours = false;
  let minuteur = null;
  let ecouteReseau = false;

  /* ------------------------------ Configuration ------------------------------ */

  async function config() {
    const c = await DB.param(PARAM);
    return { ...DEFAUT, ...(c || {}) };
  }

  async function enregistrer(cfg) {
    const actuel = await config();
    const fusion = { ...actuel, ...cfg };
    fusion.url = normaliserUrl(fusion.url);
    fusion.ecole = String(fusion.ecole || '').trim().toUpperCase();
    fusion.cle = String(fusion.cle || '');
    fusion.intervalleMin = Math.min(120, Math.max(1, Number(fusion.intervalleMin) || 10));
    await DB.setParam(PARAM, fusion);
    await planifier();
    return fusion;
  }

  function normaliserUrl(url) {
    let u = String(url || '').trim();
    if (!u) return '';
    if (!/^https?:\/\//i.test(u)) u = 'https://' + u;
    return u.replace(/\/+$/, '');
  }

  const configure = (c) => !!(c && c.url && c.ecole && c.cle);
  const enHttps = (c) => /^https:\/\//i.test((c && c.url) || '');
  const enLocal = (c) => /^http:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?/i.test((c && c.url) || '');

  /* ---------------------------------- HTTP ---------------------------------- */

  async function requete(c, chemin, options = {}) {
    const controleur = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const minuteur = controleur ? setTimeout(() => controleur.abort(), TIMEOUT_MS) : null;
    const entetes = {
      'X-GFE-Ecole': c.ecole,
      'X-GFE-Cle': c.cle,
      ...(options.corps ? { 'Content-Type': 'application/json' } : {}),
      ...(options.entetes || {})
    };
    let reponse;
    try {
      reponse = await fetch(c.url + chemin, {
        method: options.methode || 'GET',
        headers: entetes,
        body: options.corps ? JSON.stringify(options.corps) : undefined,
        signal: controleur ? controleur.signal : undefined,
        mode: 'cors',
        cache: 'no-store'
      });
    } catch (e) {
      const abattu = e && (e.name === 'AbortError');
      const err = new Error(abattu
        ? 'Le serveur ne répond pas (délai de 20 s dépassé). Vérifiez l’adresse et la connexion Internet.'
        : 'Serveur injoignable. Vérifiez l’adresse du serveur et la connexion Internet.');
      err.code = abattu ? 'delai' : 'reseau';
      throw err;
    } finally {
      if (minuteur) clearTimeout(minuteur);
    }

    let donnees = null;
    try { donnees = await reponse.json(); } catch (e) { donnees = null; }

    if (!reponse.ok) {
      const message = (donnees && donnees.erreur) || messageHttp(reponse.status);
      const err = new Error(message);
      err.code = 'http';
      err.statut = reponse.status;
      throw err;
    }
    return donnees || {};
  }

  function messageHttp(statut) {
    switch (statut) {
      case 400: return 'Le serveur a refusé le paquet envoyé (format inattendu).';
      case 401: return 'Code école ou clé secrète incorrect.';
      case 404: return 'Espace école introuvable : vérifiez le code, ou créez l’espace.';
      case 409: return 'Conflit sur le serveur (espace déjà existant ou limite d’appareils atteinte).';
      case 413: return 'Données trop volumineuses pour le serveur.';
      case 429: return 'Trop de tentatives : patientez une minute avant de réessayer.';
      default: return statut >= 500
        ? 'Le serveur de synchronisation a rencontré une erreur. Réessayez plus tard.'
        : `Le serveur a répondu ${statut}.`;
    }
  }

  /* --------------------------------- Actions -------------------------------- */

  /** Crée l'espace de l'école sur le serveur (une seule fois). */
  async function creerEspace({ url, ecole, cle }) {
    const c = {
      url: normaliserUrl(url),
      ecole: String(ecole || '').trim().toUpperCase(),
      cle: String(cle || '')
    };
    if (!c.url || !c.ecole || !c.cle) throw new Error('Renseignez l’adresse du serveur, le code école et la clé secrète.');
    try {
      const r = await requete(c, '/api/v1/espaces', { methode: 'POST', corps: { ecole: c.ecole, cle: c.cle } });
      await DB.log('synchronisation_en_ligne', 'app', null, { action: 'creation_espace', ecole: c.ecole });
      return r;
    } catch (e) {
      if (e.statut === 409) {
        // L'espace existe déjà : on vérifie simplement que la clé est la bonne.
        await requete(c, '/api/v1/etat');
        return { ok: true, dejaCree: true };
      }
      throw e;
    }
  }

  /** Teste la connexion et l'authentification (aucun échange de données). */
  async function tester(configDonnee) {
    const c = { ...(await config()), ...(configDonnee || {}) };
    c.url = normaliserUrl(c.url);
    c.ecole = String(c.ecole || '').trim().toUpperCase();
    if (!configure(c)) throw new Error('Synchronisation en ligne non configurée : renseignez l’adresse, le code école et la clé.');
    const etatServeur = await requete(c, '/api/v1/etat');
    return { ...etatServeur, https: /^https:\/\//i.test(c.url) };
  }

  /**
   * Synchronise avec les autres appareils.
   * @returns {Promise<object>} { ok, motif?, ajoutes, misAJour, conflits, appareils, paquetsRecus }
   */
  async function synchroniser({ manuel = false } = {}) {
    const c = await config();
    if (!configure(c)) return { ok: false, motif: 'non-configure', message: 'Synchronisation en ligne non configurée.' };
    if (!c.active && !manuel) return { ok: false, motif: 'inactive' };
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      if (typeof Anim !== 'undefined') Anim.indicateurSync('erreur', 'Hors ligne : synchronisation reportée');
      return { ok: false, motif: 'hors-ligne', message: 'Aucune connexion Internet : synchronisation reportée.' };
    }
    if (typeof Auth !== 'undefined' && Auth.peut && !Auth.peut('ecriture')) {
      return { ok: false, motif: 'droits', message: 'Votre rôle ne permet pas de modifier les données.' };
    }
    if (enCours) return { ok: false, motif: 'en-cours', message: 'Une synchronisation est déjà en cours.' };
    enCours = true;
    // Indicateur animé dans l'en-tête (1.7.0) : rotation pendant l'opération,
    // ✓ ou ⚠️ à la fin. Jamais bloquant pour l'utilisateur.
    if (typeof Anim !== 'undefined') Anim.indicateurSync('rotation');

    const total = { ajoutes: 0, misAJour: 0, conflits: 0, conserves: 0, paquetsRecus: 0, passes: 0 };
    let etatServeur = null;
    try {
      for (let passe = 1; passe <= PASSES_MAX; passe++) {
        total.passes = passe;
        const paquet = await Synchronisation.construirePaquet();
        const r = await requete(c, '/api/v1/sync', { methode: 'POST', corps: { paquet } });
        etatServeur = r;
        const paquets = Array.isArray(r.paquets) ? r.paquets : [];
        total.paquetsRecus += paquets.length;

        let change = 0;
        for (const distant of paquets) {
          let analyse;
          try {
            analyse = await Synchronisation.analyser(distant);
          } catch (e) { continue; }
          if (!analyse.ok) continue;
          const d = analyse.details;
          if (d.ajouts + d.maj === 0) { total.conserves += d.conserves; continue; }
          const res = await Synchronisation.fusionner(analyse.plan, d);
          total.ajoutes += res.ajoutes;
          total.misAJour += res.misAJour;
          total.conflits += res.conflits;
          total.conserves += res.conserves;
          change += res.ajoutes + res.misAJour;
        }

        // Rien de neuf, ou dernier passage : on s'arrête.
        if (!change || passe === PASSES_MAX) break;
      }

      const maintenant = U.nowISO();
      if (typeof Anim !== 'undefined') Anim.indicateurSync('ok', 'Synchronisation terminée');
      const resultat = {
        le: maintenant, ajoutes: total.ajoutes, misAJour: total.misAJour,
        conflits: total.conflits, conserves: total.conserves,
        appareils: (etatServeur && etatServeur.appareils) || [], passes: total.passes
      };
      await enregistrer({ derniereSync: maintenant, dernierResultat: resultat, derniereErreur: null });
      await DB.log('synchronisation_en_ligne', 'app', null, {
        action: 'fusion', ajoutes: total.ajoutes, misAJour: total.misAJour,
        conflits: total.conflits, paquets: total.paquetsRecus, passe: total.passes
      });
      return { ok: true, ...total, appareils: resultat.appareils };
    } catch (e) {
      await enregistrer({ derniereErreur: { le: U.nowISO(), message: e.message } });
      try {
        await DB.log('synchronisation_en_ligne', 'app', null, { action: 'echec', message: e.message, statut: e.statut || null });
      } catch (e2) { /* ignore */ }
      if (typeof Anim !== 'undefined') Anim.indicateurSync('erreur', 'Synchronisation impossible');
      return { ok: false, motif: e.code || 'erreur', message: e.message, statut: e.statut || null };
    } finally {
      enCours = false;
    }
  }

  /** Supprime un appareil de l'espace (téléphone perdu, remplacement). */
  async function retirerAppareil(id) {
    const c = await config();
    if (!configure(c)) throw new Error('Synchronisation en ligne non configurée.');
    const r = await requete(c, '/api/v1/appareils/' + encodeURIComponent(id), { methode: 'DELETE' });
    await DB.log('synchronisation_en_ligne', 'app', null, { action: 'retrait_appareil', appareil: id });
    return r;
  }

  /* ------------------------------ Automatisation ---------------------------- */

  async function planifier() {
    arreter();
    const c = await config();
    const intervalle = Math.max(1, Number(c.intervalleMin) || 10) * 60000;
    if (!c.active || !configure(c)) return;
    ecouterReseau();
    // Premier passage discret 20 s après le démarrage (laisse le temps de saisir).
    setTimeout(() => { synchroniser().catch(() => { /* silencieux */ }); }, 20000);
    minuteur = setInterval(() => { synchroniser().catch(() => { /* silencieux */ }); }, intervalle);
  }

  function ecouterReseau() {
    if (ecouteReseau || typeof window === 'undefined') return;
    ecouteReseau = true;
    window.addEventListener('online', () => {
      synchroniser().then(r => {
        if (r.ok && (r.ajoutes || r.misAJour)) {
          UI.toast(`Connexion rétablie : ${r.ajoutes + r.misAJour} enregistrement(s) synchronisé(s).`, 'succes');
        }
      }).catch(() => { /* ignore */ });
    });
  }

  function demarrer() { return planifier(); }

  function arreter() {
    if (minuteur) { clearInterval(minuteur); minuteur = null; }
  }

  /* ---------------------------------- État ---------------------------------- */

  async function etat() {
    const c = await config();
    const prochaine = c.derniereSync && c.active
      ? new Date(new Date(c.derniereSync).getTime() + Math.max(1, Number(c.intervalleMin) || 10) * 60000).toISOString()
      : null;
    return {
      ...c,
      configure: configure(c),
      https: enHttps(c),
      local: enLocal(c),
      securise: enHttps(c) || enLocal(c),
      prochaine,
      enCours
    };
  }

  return {
    PARAM, DEFAUT,
    config, enregistrer, configurer: enregistrer, normaliserUrl, configure,
    estLocal: (url) => enLocal({ url }), estHttps: (url) => enHttps({ url }),
    creerEspace, tester, synchroniser, retirerAppareil,
    demarrer, arreter, planifier, etat
  };
})();

if (typeof window !== 'undefined') {
  window.SyncEnLigne = SyncEnLigne;
}
if (typeof module !== 'undefined' && module.exports) module.exports = SyncEnLigne;
