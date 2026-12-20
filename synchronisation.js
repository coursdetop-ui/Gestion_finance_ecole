/* =========================================================================
   SYNCHRONISATION ENTRE APPAREILS (Android ↔ ordinateur)
   -------------------------------------------------------------------------
   Principe : aucun serveur, aucun compte, aucune connexion à Internet.
   Chaque appareil produit un « paquet de synchronisation » (fichier JSON),
   transféré par le moyen habituel (câble USB, Bluetooth, WhatsApp, e-mail,
   Google Drive, clé USB…). L'appareil qui reçoit le paquet le FUSIONNE :

     • les données absentes localement sont ajoutées ;
     • les données modifiées plus récemment ailleurs sont mises à jour ;
     • les données plus récentes localement sont conservées ;
     • rien n'est jamais supprimé (les annulations et les retraits sont des
       états, pas des effacements).

   La fusion est donc réversible et peut être répétée dans les deux sens autant
   de fois que nécessaire : elle ne crée aucun doublon (fusion par identifiant).

   Ne sont volontairement PAS synchronisés :
     • les comptes utilisateurs (codes PIN hachés) et les réglages de
       l'application : ils restent propres à chaque appareil, par sécurité ;
     • les sauvegardes automatiques internes.
   Les compteurs de numérotation (reçus, dépenses) sont alignés sur la valeur
   la plus élevée des deux appareils : un numéro déjà utilisé n'est jamais
   réattribué.
   ========================================================================= */
const Synchronisation = (function () {
  const FORMAT = 'GFE-SN-SYNC';
  const VERSION_SYNC = 1;

  /** Magasins synchronisés (la clé de fusion est `id`, sauf `compteurs` → `cle`). */
  const STORES = ['annees', 'classes', 'eleves', 'paiements', 'recettes', 'depenses', 'journal', 'compteurs'];
  const CLE = { compteurs: 'cle' };

  /* ---------------- Identité de l'appareil ---------------- */

  function plateforme() {
    try {
      if (typeof window !== 'undefined' && window.Capacitor && typeof window.Capacitor.getPlatform === 'function') {
        const p = window.Capacitor.getPlatform();
        if (p === 'android') return 'android';
        if (p === 'ios') return 'ios';
      }
      if (typeof window !== 'undefined' && window.GFEBureau && window.GFEBureau.edition === 'windows') return 'windows';
    } catch (e) { /* ignore */ }
    return 'navigateur';
  }

  function nomParDefaut() {
    const p = plateforme();
    if (p === 'android') return 'Téléphone Android';
    if (p === 'windows') return 'Ordinateur Windows';
    return 'Navigateur';
  }

  /** Identité mémorisée dans les paramètres (id stable + nom modifiable). */
  async function identite() {
    let a = await DB.param('appareil');
    if (!a || !a.id) {
      a = { id: U.uid('app'), nom: nomParDefaut(), plateforme: plateforme(), creeLe: U.nowISO() };
      await DB.setParam('appareil', a);
    } else if (!a.plateforme) {
      a.plateforme = plateforme();
      await DB.setParam('appareil', a);
    }
    return a;
  }

  async function renommer(nom) {
    const a = await identite();
    a.nom = String(nom || '').trim().slice(0, 40) || nomParDefaut();
    await DB.setParam('appareil', a);
    return a;
  }

  /* ---------------- Dates de dernière modification ---------------- */

  /**
   * Date de dernière modification d'un enregistrement, quel que soit son type
   * (création, modification, annulation, exonération, retrait…).
   */
  function derniereModif(r) {
    if (!r || typeof r !== 'object') return '';
    const dates = [r.modifieLe, r.annuleLe, r.exonereLe, r.retireLe, r.desactiveLe, r.creeLe, r.date, r.ts]
      .filter(Boolean)
      .map(v => String(v));
    if (!dates.length) return '';
    return dates.sort()[dates.length - 1];
  }

  function contenu(r) {
    const c = { ...r };
    delete c.modifieLe;
    return JSON.stringify(c);
  }

  /* ---------------- Export ---------------- */

  /** Construit le paquet de synchronisation (objet JSON, non encore sérialisé). */
  async function construirePaquet() {
    const appareil = await identite();
    const donnees = {};
    for (const s of STORES) donnees[s] = await DB.tout(s);
    const paquet = {
      format: FORMAT,
      versionSynchronisation: VERSION_SYNC,
      schemaVersion: DB.VERSION,
      versionLogiciel: APP.version,
      dateExport: U.nowISO(),
      appareil: { id: appareil.id, nom: appareil.nom, plateforme: appareil.plateforme },
      etablissement: (App.etat.etablissement || {}).nom || '',
      anneeActive: App.anneeLibelle(),
      compteurs: Object.fromEntries(donnees.compteurs.map(c => [c.cle, c.valeur])),
      nombre: Object.fromEntries(STORES.map(s => [s, donnees[s].length])),
      donnees
    };
    paquet.empreinte = await empreinte(paquet);
    return paquet;
  }

  async function empreinte(paquet) {
    const copie = { ...paquet };
    delete copie.empreinte;
    return U.sha256(JSON.stringify(copie));
  }

  /** Export prêt à enregistrer (chaîne JSON). */
  async function exporter() {
    const paquet = await construirePaquet();
    const appareil = paquet.appareil;
    const nomFichier = `synchronisation_${U.slug(appareil.nom || 'appareil')}_${U.todayISO()}.json`;
    return { paquet, json: JSON.stringify(paquet), nomFichier };
  }

  /* ---------------- Analyse (aucune écriture) ---------------- */

  /**
   * Compare un paquet reçu aux données locales et prépare le plan de fusion.
   * @returns {{ok:boolean, erreur?:string, details:object, plan:object}}
   */
  async function analyser(paquet) {
    const refus = (erreur) => ({ ok: false, erreur, details: {}, plan: null });
    if (!paquet || typeof paquet !== 'object') return refus('Fichier illisible : ce n’est pas un paquet de synchronisation.');
    if (paquet.format !== FORMAT) {
      return refus('Ce fichier n’est pas un paquet de synchronisation. Utilisez « Exporter le paquet de synchronisation » sur l’autre appareil (les sauvegardes JSON complètes se restaurent dans la section « Restauration contrôlée »).');
    }
    if (Number(paquet.versionSynchronisation) > VERSION_SYNC) {
      return refus(`Paquet créé par une version plus récente de l’application (synchronisation v${paquet.versionSynchronisation}). Mettez à jour l’application sur cet appareil.`);
    }
    if (!paquet.donnees || typeof paquet.donnees !== 'object') return refus('Paquet incomplet : les données sont absentes.');
    if (paquet.schemaVersion && Number(paquet.schemaVersion) > DB.VERSION) {
      return refus(`Paquet créé avec une base plus récente (schéma v${paquet.schemaVersion}, cette application : v${DB.VERSION}).`);
    }
    if (paquet.empreinte) {
      const attendu = await empreinte(paquet);
      if (attendu !== paquet.empreinte) return refus('Empreinte d’intégrité incorrecte : le fichier a été modifié ou est incomplet.');
    }

    const appareilLocal = await identite();
    if (paquet.appareil && paquet.appareil.id === appareilLocal.id) {
      return refus(`Ce paquet a été exporté depuis CET appareil (« ${appareilLocal.nom} ») : il n’y a rien à synchroniser.`);
    }

    const plan = { parStore: {}, ajouts: [], maj: [], conserves: 0, conflits: [], parCle: new Map() };
    let totalDistant = 0;
    for (const store of STORES) {
      const cle = CLE[store] || 'id';
      const locaux = await DB.tout(store);
      const indexLocal = new Map(locaux.map(r => [String(r[cle]), r]));
      const distants = Array.isArray(paquet.donnees[store]) ? paquet.donnees[store] : [];
      totalDistant += distants.length;
      const stat = { distants: distants.length, ajouts: 0, maj: 0, conserves: 0, conflits: 0 };
      for (const d of distants) {
        if (!d || d[cle] === undefined || d[cle] === null) continue;
        const k = String(d[cle]);
        const l = indexLocal.get(k);
        if (!l) {
          plan.ajouts.push({ store, enregistrement: d });
          stat.ajouts++;
          continue;
        }
        if (store === 'compteurs') {
          const vl = Number(l.valeur) || 0, vd = Number(d.valeur) || 0;
          if (vd > vl) { plan.maj.push({ store, enregistrement: { ...l, valeur: vd } }); stat.maj++; }
          else stat.conserves++;
          continue;
        }
        const tl = derniereModif(l), td = derniereModif(d);
        if (contenu(l) === contenu(d)) { stat.conserves++; plan.conserves++; continue; }
        if (td > tl) {
          plan.maj.push({ store, enregistrement: { ...l, ...d } });
          stat.maj++;
        } else {
          stat.conserves++;
          plan.conserves++;
          if (tl > td || (td && td === tl)) {
            stat.conflits++;
            plan.conflits.push({
              store, cle: k, dateLocale: tl, dateDistante: td,
              libelle: libelleEnregistrement(store, l)
            });
          }
        }
      }
      plan.parStore[store] = stat;
    }

    const details = {
      appareil: paquet.appareil || { nom: 'Appareil inconnu' },
      dateExport: paquet.dateExport || '',
      versionLogiciel: paquet.versionLogiciel || '',
      etablissement: paquet.etablissement || '',
      anneeActive: paquet.anneeActive || '',
      totalDistant,
      totalLocal: STORES.reduce((s, k) => s + (paquet.donnees[k] || []).length * 0, 0),
      ajouts: plan.ajouts.length,
      maj: plan.maj.length,
      conserves: plan.conserves,
      conflits: plan.conflits.length,
      parStore: plan.parStore
    };
    return { ok: true, details, plan };
  }

  function libelleEnregistrement(store, r) {
    if (!r) return '';
    switch (store) {
      case 'eleves': return `${r.prenom || ''} ${r.nom || ''}`.trim();
      case 'classes': return r.nom || '';
      case 'paiements': return `${r.numeroRecu || ''}${r.montant ? ' — ' + U.fcfa(r.montant) : ''}`;
      case 'recettes': return `${r.numero || ''} ${r.source ? '— ' + r.source : ''}`.trim();
      case 'depenses': return `${r.numero || ''} ${r.fournisseur ? '— ' + r.fournisseur : ''}`.trim();
      case 'annees': return r.libelle || '';
      case 'compteurs': return r.cle || '';
      case 'journal': return r.action || '';
      default: return r.id || '';
    }
  }

  /* ---------------- Fusion (écriture) ---------------- */

  /** Applique un plan calculé par analyser(). Une copie de sécurité est créée avant. */
  async function fusionner(plan, details = {}) {
    if (!plan) throw new Error('Aucun plan de fusion à appliquer.');
    if (typeof Anim !== 'undefined') Anim.indicateurSync('rotation');
    if (typeof Auth !== 'undefined' && Auth.peut && !Auth.peut('ecriture')) {
      throw new Error('Votre rôle ne permet pas de modifier les données.');
    }
    // Copie de sécurité intégrale avant toute écriture
    try {
      const actuel = await DB.exporterTout();
      await DB.setParam('sauvegarde_secours', { le: U.nowISO(), donnees: actuel, motif: 'synchronisation' });
    } catch (e) { console.warn('[sync] copie de sécurité impossible :', e); }

    const parStore = {};
    for (const item of plan.ajouts.concat(plan.maj)) {
      (parStore[item.store] = parStore[item.store] || []).push(item.enregistrement);
    }
    for (const [store, liste] of Object.entries(parStore)) {
      await DB.ecrireLot(store, liste);
    }
    await DB.log('synchronisation', 'app', null, {
      appareil: (details.appareil && details.appareil.nom) || 'Appareil inconnu',
      ajoutes: plan.ajouts.length, misAJour: plan.maj.length, conserves: plan.conserves,
      conflits: plan.conflits.length, datePaquet: details.dateExport || null
    });
    await App.recharger();
    if (typeof Anim !== 'undefined') Anim.indicateurSync('ok', 'Fusion terminée');
    return {
      ajoutes: plan.ajouts.length,
      misAJour: plan.maj.length,
      conserves: plan.conserves,
      conflits: plan.conflits.length,
      parStore
    };
  }

  /** Analyse + fusion en une étape (utilisé par les tests et l'assistant). */
  async function synchroniser(paquet) {
    const a = await analyser(paquet);
    if (!a.ok) throw new Error(a.erreur);
    const r = await fusionner(a.plan, a.details);
    return { ...r, details: a.details };
  }

  /** Libellé français d'un magasin (affichage de l'aperçu de fusion). */
  function libelleStore(store) {
    return {
      annees: 'Années scolaires', classes: 'Classes', eleves: 'Élèves', paiements: 'Encaissements',
      recettes: 'Recettes', depenses: 'Dépenses', journal: 'Journal des modifications', compteurs: 'Numérotation'
    }[store] || store;
  }

  /* ---------------- Lecture d'un fichier reçu ---------------- */
  function lirePaquet(texte) {
    return JSON.parse(String(texte));
  }

  return {
    FORMAT, VERSION_SYNC, STORES,
    plateforme, identite, renommer, derniereModif,
    construirePaquet, exporter, analyser, fusionner, synchroniser, lirePaquet, libelleEnregistrement, libelleStore
  };
})();

/* Export global (accès depuis la console, les tests et l'interface) */
if (typeof window !== 'undefined') {
  window.Synchronisation = Synchronisation;
}
if (typeof module !== 'undefined' && module.exports) module.exports = Synchronisation;
