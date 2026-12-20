/* =========================================================================
   COUCHE DE PERSISTANCE — IndexedDB (aucune dépendance réseau)
   Stores : parametres, annees, classes, eleves, paiements, recettes,
            depenses, journal (audit), utilisateurs, compteurs
   Les données financières ne sont jamais supprimées lors d'une mise à jour :
   on ne fait qu'ajouter des stores/colonnes et migrer (DB.ouvrir()).
   ========================================================================= */
const DB = (function () {
  const NOM = 'gfe_senegal';
  const VERSION = 3;
  let _db = null;

  const STORES = {
    parametres: { keyPath: 'cle' },              // { cle:'etablissement', ... } / { cle:'app', ... }
    annees: { keyPath: 'id' },
    classes: { keyPath: 'id' },
    eleves: { keyPath: 'id' },
    paiements: { keyPath: 'id' },
    recettes: { keyPath: 'id' },
    depenses: { keyPath: 'id' },
    journal: { keyPath: 'id' },
    utilisateurs: { keyPath: 'id' },
    compteurs: { keyPath: 'cle' }
  };

  function ouvrir() {
    if (_db) return Promise.resolve(_db);
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(NOM, VERSION);
      req.onupgradeneeded = (e) => {
        const db = req.result;
        const ancienne = e.oldVersion || 0;
        Object.entries(STORES).forEach(([nom, def]) => {
          let st;
          if (!db.objectStoreNames.contains(nom)) st = db.createObjectStore(nom, { keyPath: def.keyPath });
          else st = req.transaction.objectStore(nom);
          // Index (ajoutés sans perte de données)
          if (nom === 'recettes' || nom === 'depenses' || nom === 'paiements') {
            if (!st.indexNames.contains('anneeId')) st.createIndex('anneeId', 'anneeId');
            if (!st.indexNames.contains('date')) st.createIndex('date', 'date');
          }
          if (nom === 'eleves' || nom === 'classes') {
            if (!st.indexNames.contains('anneeId')) st.createIndex('anneeId', 'anneeId');
          }
        });
        console.info(`[DB] Migration schéma : v${ancienne} → v${VERSION} (données conservées)`);
      };
      req.onsuccess = () => { _db = req.result; resolve(_db); };
      req.onerror = () => reject(req.error);
    });
  }

  function tx(stores, mode = 'readonly') {
    return ouvrir().then(db => db.transaction(stores, mode));
  }

  function demande(req) {
    return new Promise((res, rej) => {
      req.onsuccess = () => res(req.result);
      req.onerror = () => rej(req.error);
    });
  }

  /* ---------- CRUD génériques ---------- */
  async function tout(store) {
    const db = await ouvrir();
    return demande(db.transaction(store, 'readonly').objectStore(store).getAll());
  }
  async function lire(store, id) {
    const db = await ouvrir();
    return demande(db.transaction(store, 'readonly').objectStore(store).get(id));
  }
  /** Attend la validation (commit) d'une transaction : sans cela, une lecture
   *  immédiatement après une écriture pouvait renvoyer l'ancienne valeur. */
  function valider(t) {
    return new Promise((res, rej) => {
      t.oncomplete = () => res();
      t.onabort = () => rej(t.error || new Error('Transaction annulée.'));
      t.onerror = () => rej(t.error);
    });
  }
  async function ecrire(store, obj) {
    const db = await ouvrir();
    const t = db.transaction(store, 'readwrite');
    t.objectStore(store).put(obj);
    await valider(t);
    return obj;
  }
  async function ecrireLot(store, objs) {
    const db = await ouvrir();
    const t = db.transaction(store, 'readwrite');
    const st = t.objectStore(store);
    objs.forEach(o => st.put(o));
    return valider(t);
  }
  async function supprimer(store, id) {
    const db = await ouvrir();
    const t = db.transaction(store, 'readwrite');
    t.objectStore(store).delete(id);
    await valider(t);
  }
  async function vider(store) {
    const db = await ouvrir();
    const t = db.transaction(store, 'readwrite');
    t.objectStore(store).clear();
    await valider(t);
  }

  /* ---------- Paramètres (singletons) ---------- */
  async function param(cle, defaut = null) {
    const r = await lire('parametres', cle);
    return r ? r.valeur : defaut;
  }
  async function setParam(cle, valeur) {
    await ecrire('parametres', { cle, valeur });
    return valeur;
  }

  /* ---------- Compteurs de numérotation ---------- */
  async function prochainNumero(prefixe, suffixeAnnee = '') {
    const cle = `num_${prefixe}${suffixeAnnee}`;
    const db = await ouvrir();
    const t = db.transaction('compteurs', 'readwrite');
    const st = t.objectStore('compteurs');
    const cur = await demande(st.get(cle));
    const n = (cur ? cur.valeur : 0) + 1;
    st.put({ cle, valeur: n });
    await new Promise((res, rej) => { t.oncomplete = res; t.onerror = () => rej(t.error); });
    return `${prefixe}${suffixeAnnee}-${U.seq(n, 4)}`;
  }

  /* ---------- Journal d'audit (traçabilité) ---------- */
  async function log(action, entite, entiteId, details = {}, utilisateur = null) {
    const entree = {
      id: U.uid('log'),
      ts: new Date().toISOString(),
      utilisateur: utilisateur || (window.Auth && Auth.nomCourant ? Auth.nomCourant() : 'Système'),
      action, entite, entiteId,
      details
    };
    await ecrire('journal', entree);
    return entree;
  }

  /* ---------- Sauvegarde / restauration ---------- */
  async function exporterTout() {
    const data = {};
    for (const s of Object.keys(STORES)) data[s] = await tout(s);
    return data;
  }
  async function importerTout(data, { remplacer = true } = {}) {
    const db = await ouvrir();
    const stores = Object.keys(STORES);
    const t = db.transaction(stores, 'readwrite');
    for (const s of stores) {
      const st = t.objectStore(s);
      if (remplacer) st.clear();
      (data[s] || []).forEach(o => st.put(o));
    }
    return new Promise((res, rej) => { t.oncomplete = res; t.onerror = () => rej(t.error); });
  }

  return {
    ouvrir, tout, lire, ecrire, ecrireLot, supprimer, vider,
    param, setParam, prochainNumero, log, exporterTout, importerTout, STORES, VERSION
  };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = DB;

/* Export global (accès depuis la console, les tests et les documents) */
if (typeof window !== 'undefined') {
  window.DB = DB;
}
