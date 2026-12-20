/* =========================================================================
   NOYAU APPLICATIF — amorçage, données de référence, routeur, navigation
   ========================================================================= */
const App = (function () {
  const etat = {
    etablissement: {},
    parametres: {},
    annees: [],
    annee: null,
    classes: [],
    eleves: [],
    paiements: [],
    recettes: [],
    depenses: [],
    utilisateurs: [],
    pret: false
  };

  const ROUTES = {
    'tableau-de-bord': () => ModTableauDeBord,
    'etablissement': () => ModEtablissement,
    'classes': () => ModClasses,
    'inscriptions': () => ModInscriptions,
    'recettes': () => ModRecettes,
    'depenses': () => ModDepenses,
    'journal': () => ModJournal,
    'rapports': () => ModRapports,
    'sauvegarde': () => ModSauvegarde,
    'parametres': () => ModParametres,
    'notes-mise-a-jour': () => ModNotes,
    'a-propos': () => ModAPropos
  };

  /* ============================ AMORÇAGE ============================ */
  function anneeScolaireParDefaut(d = new Date()) {
    const a = d.getFullYear();
    return d.getMonth() + 1 >= 9 ? `${a}-${a + 1}` : `${a - 1}-${a}`;
  }

  async function amorcer() {
    await DB.ouvrir();
    let etab = await DB.param('etablissement');
    if (!etab) {
      // ---------- Première ouverture : données de référence ----------
      const anneeLibelle = anneeScolaireParDefaut();
      etab = {
        nom: 'École élémentaire',
        code: '',
        inspection: '',
        commune: '',
        departement: '',
        region: '',
        anneeScolaire: anneeLibelle,
        directeur: '',
        gestionnaire: '',
        adresse: '',
        telephone: '',
        logo: '',
        devise: 'FCFA',
        preambuleRecu: 'Reçu valable pour tout paiement effectué au titre des contributions scolaires.',
        piedDocuments: 'Document généré par GESTION FINANCE ÉCOLE SÉNÉGAL'
      };
      await DB.setParam('etablissement', etab);

      const annee = {
        id: U.uid('ann'), libelle: anneeLibelle, active: true,
        soldeInitial: 0, dateDebut: `${anneeLibelle.slice(0, 4)}-10-01`, dateFin: `${anneeLibelle.slice(5)}-07-31`,
        creeLe: U.nowISO(), cloturee: false
      };
      await DB.ecrire('annees', annee);
      for (const nom of CLASSES_DEFAUT) {
        await DB.ecrire('classes', {
          id: U.uid('cls'), nom, anneeId: annee.id, anneeLibelle,
          montantUnitaire: 0, active: true, creeLe: U.nowISO()
        });
      }
      await DB.setParam('app', {
        version: APP.version, initialise: true, installLe: U.nowISO(),
        verrouillageMinutes: 0, rappelSauvegardeJours: 7, derniereSauvegarde: null,
        exigerPinSensible: false, masquerMontants: false
      });
      // Comptes par défaut (PIN à changer dès la première utilisation)
      await Auth.creerUtilisateur({ nom: 'Administrateur', role: 'admin', pin: '1234' });
      await Auth.creerUtilisateur({ nom: 'Gestionnaire', role: 'gestionnaire', pin: '2222' });
      await Auth.creerUtilisateur({ nom: 'Contrôleur', role: 'lecteur', pin: '1111' });
      await DB.log('initialisation', 'app', null, { version: APP.version });
    }
    await charger();
  }

  /** Charge (ou recharge) toutes les données en mémoire depuis IndexedDB. */
  async function charger() {
    etat.etablissement = (await DB.param('etablissement')) || {};
    etat.parametres = (await DB.param('app')) || {};
    etat.annees = (await DB.tout('annees')).sort((a, b) => b.libelle.localeCompare(a.libelle));
    etat.annee = etat.annees.find(a => a.active) || etat.annees[0] || null;
    const toutesClasses = await DB.tout('classes');
    // Une opération sans identifiant d'année (import ancien, sauvegarde restaurée,
    // synchronisation d'une version antérieure) ne doit JAMAIS être invisible :
    // elle est rattachée à l'année active pour l'affichage et les rapports.
    const deLAnnee = (x) => !etat.annee || !x.anneeId || x.anneeId === etat.annee.id;
    etat.classes = toutesClasses.filter(deLAnnee)
      .sort((a, b) => CLASSES_DEFAUT.indexOf(a.nom) - CLASSES_DEFAUT.indexOf(b.nom) || a.nom.localeCompare(b.nom));
    etat.eleves = (await DB.tout('eleves')).filter(deLAnnee);
    etat.paiements = (await DB.tout('paiements')).filter(deLAnnee);
    etat.recettes = (await DB.tout('recettes')).filter(deLAnnee);
    const toutesDepenses = await DB.tout('depenses');
    etat.depenses = toutesDepenses.filter(deLAnnee);
    // Pièces rattachées à une AUTRE année scolaire : conservées à part pour
    // pouvoir les annoncer dans les rapports (jamais de disparition muette).
    etat.depensesAutresAnnees = toutesDepenses.filter(x => etat.annee && x.anneeId && x.anneeId !== etat.annee.id);
    etat.utilisateurs = await Auth.utilisateurs();
    etat.pret = true;
    rafraichirEntete();
    return etat;
  }
  const recharger = charger;

  /**
   * Enregistre une préférence utilisateur dans le paramètre « app »
   * (store parametres) et la répercute sur l'état en mémoire.
   * Utilisé notamment par le filtre « masquer les élèves soldés ».
   */
  async function enregistrerPreference(cle, valeur) {
    const p = Object.assign({}, (await DB.param('app')) || {});
    p[cle] = valeur;
    await DB.setParam('app', p);
    etat.parametres = p;
    return p;
  }

  function soldeInitial() {
    if (!etat.annee) return 0;
    const v = etat.annee.soldeInitial;
    if (v !== undefined && v !== null && v !== '') return Number(v) || 0;
    return Number(etat.etablissement.soldeInitial) || 0;
  }
  function anneeLibelle() { return etat.annee ? etat.annee.libelle : (etat.etablissement.anneeScolaire || ''); }
  function classe(id) { return etat.classes.find(c => c.id === id) || null; }
  function classeNom(id) { const c = classe(id); return c ? c.nom : '—'; }
  function totaux() {
    const rec = Calc.totalRecettes(etat.recettes);
    const dep = Calc.totalDepenses(etat.depenses);
    const si = soldeInitial();
    return { soldeInitial: si, recettes: rec, depenses: dep, solde: si + rec - dep };
  }

  /**
   * Garde-fou optionnel pour les opérations sensibles (annulations).
   * Demande le code PIN si le paramètre « exigerPinSensible » est actif.
   */
  async function gardeSensible() {
    if (!etat.parametres.exigerPinSensible) return true;
    const pin = await UI.saisir({ titre: 'Confirmation par code PIN', label: 'Saisissez votre code PIN pour confirmer cette opération sensible', type: 'password', texteOk: 'Confirmer' });
    if (pin === null) return false;
    const ok = await Auth.verifierPinCourant(String(pin).trim());
    if (!ok) UI.toast('Code PIN incorrect : opération annulée.', 'erreur');
    return ok;
  }

  /* ============================ EN-TÊTE ============================ */
  function rafraichirEntete() {
    const e = etat.etablissement;
    const nomEcole = e.nom || 'GESTION FINANCE ÉCOLE SÉNÉGAL';
    UI.$('#sous-app').textContent = `${nomEcole} · Année ${anneeLibelle()}`;
    UI.$('#titre-app').textContent = APP.nom;
    UI.$('#annee-courante').textContent = anneeLibelle() || '—';
    const utilisateur = Auth.courant();
    UI.$('#nom-utilisateur').textContent = utilisateur
      ? (utilisateur.nom === ROLES[utilisateur.role] ? ROLES[utilisateur.role] : `${utilisateur.nom} (${ROLES[utilisateur.role] || ''})`)
      : '—';
    UI.$('#copyright-pied').textContent = APP.copyright;
    UI.$('#dev-pied').textContent = APP.developpeur;
    UI.$('#support-pied').textContent = APP.support;
    document.title = `${APP.nom} — ${nomEcole} (${anneeLibelle()})`;
    UI.$('#logo-ecole').textContent = e.logo ? '' : '🏫';
    if (e.logo) UI.$('#logo-ecole').innerHTML = `<img src="${e.logo}" alt="" style="width:100%;height:100%;object-fit:contain;border-radius:8px">`;
    // Bandeau hors ligne
    const pastille = UI.$('#btn-verrouiller');
    pastille.textContent = navigator.onLine ? '🔒' : '🔒';
    UI.$$('.pastille').forEach(() => { });
  }

  /* ============================ ROUTEUR ============================ */
  function routeCourante() {
    const h = location.hash.replace(/^#\/?/, '').split('?')[0];
    return ROUTES[h] ? h : 'tableau-de-bord';
  }

  let _routePrecedente = '';
  async function rendre() {
    if (!Auth.estConnecte()) { Auth.afficherEcranConnexion(); return; }
    const nom = routeCourante();
    const module = ROUTES[nom]();
    UI.$$('.nav-lien, .barre-mobile a').forEach(a => a.classList.toggle('actif', a.dataset.route === nom));
    UI.$('#nav-laterale').classList.remove('ouvert');
    const vue = UI.$('#vue');
    // Transition courte entre les pages (1.7.0) : glissement horizontal selon
    // l'ordre du menu, fondu pour les écrans hors menu.
    const ORDRE_NAV = ['tableau-de-bord', 'etablissement', 'classes', 'inscriptions', 'recettes',
      'depenses', 'journal', 'rapports', 'sauvegarde', 'parametres', 'notes-mise-a-jour', 'a-propos'];
    const sens = (typeof Anim !== 'undefined')
      ? Anim.sensNavigation(_routePrecedente || '', nom, ORDRE_NAV) : 'fondu';
    _routePrecedente = nom;
    // Quitter un écran arrête immédiatement son arrière-plan animé : aucun
    // dessin ne continue sur un canvas détaché (batterie, appareils modestes).
    if (typeof Anim !== 'undefined' && Anim.arreterFond) Anim.arreterFond();
    try {
      vue.innerHTML = '<div class="vide"><span class="ico">⏳</span>Chargement…</div>';
      await module.render(vue);
      if (typeof Anim !== 'undefined') Anim.transition(vue, sens);
      window.scrollTo({ top: 0, behavior: 'auto' });
    } catch (err) {
      console.error(err);
      vue.innerHTML = UI.entetePage('Erreur', '') +
        `<div class="bandeau danger"><span class="ico">⛔</span><div><b>Une erreur est survenue.</b><br>${UI.esc(err.message || err)}<br><small>Les données enregistrées ne sont pas affectées.</small></div></div>`;
    }
  }

  /* ============================ ANNÉES SCOLAIRES ============================ */
  async function changerAnnee(id) {
    const annees = await DB.tout('annees');
    for (const a of annees) {
      a.active = a.id === id;
      await DB.ecrire('annees', a);
    }
    await charger();
    UI.toast(`Année scolaire active : ${anneeLibelle()}`, 'info');
    rendre();
  }

  async function ouvrirGestionAnnees() {
    const annees = (await DB.tout('annees')).sort((a, b) => b.libelle.localeCompare(a.libelle));
    const lignes = annees.map(a => `
      <tr class="${a.active ? '' : ''}">
        <td data-lib="Année"><b>${UI.esc(a.libelle)}</b> ${a.active ? '<span class="puce puce-vert">Active</span>' : ''} ${a.cloturee ? '<span class="puce puce-gris">Clôturée</span>' : ''}</td>
        <td data-lib="Solde initial" class="num">${U.fcfa(a.soldeInitial)}</td>
        <td data-lib="Période">${U.fmtDate(a.dateDebut)} → ${U.fmtDate(a.dateFin)}</td>
        <td data-lib="Actions" class="actions-cell">
          ${a.active ? '' : `<button class="btn btn-petit" data-activer="${a.id}">Activer</button>`}
        </td>
      </tr>`).join('');
    const m = UI.modale({
      titre: '📅 Années scolaires',
      corps: `<div class="bandeau info ecart-bas"><span class="ico">ℹ️</span><div>Changer d’année ne supprime <b>jamais</b> les données : chaque opération est rattachée à son année scolaire et reste consultable.</div></div>
        <div class="tableau-enveloppe"><table class="tableau cartes-mobile"><thead><tr><th>Année</th><th class="num">Solde initial</th><th>Période</th><th></th></tr></thead><tbody>${lignes}</tbody></table></div>
        <div class="sep"></div>
        <h3>Créer une nouvelle année scolaire</h3>
        <div class="formulaire">
          <div class="champ"><label>Libellé (ex. 2027-2028)</label><input id="nv-annee-libelle" placeholder="${anneeScolaireParDefaut()}"></div>
          <div class="champ"><label>Solde initial de caisse</label><input id="nv-annee-solde" type="number" min="0" step="1" value="0"></div>
          <div class="champ"><label>Date de début</label><input id="nv-annee-debut" type="date" value="${new Date().getFullYear()}-10-01"></div>
          <div class="champ"><label>Date de fin</label><input id="nv-annee-fin" type="date" value="${new Date().getFullYear() + 1}-07-31"></div>
        </div>
        <small class="muet">Conseil : pour un report de caisse, indiquez en solde initial le solde disponible de l’année précédente.</small>`,
      pied: `<button class="btn" data-fermer>Fermer</button><button class="btn btn-primaire" id="btn-creer-annee">Créer l’année</button>`
    });
    m.querySelectorAll('[data-activer]').forEach(b => b.onclick = async () => {
      await changerAnnee(b.dataset.activer);
      UI.fermerModale();
    });
    m.querySelector('#btn-creer-annee').onclick = async () => {
      if (!Auth.peut('parametres')) return UI.toast('Action réservée à l’administrateur.', 'erreur');
      const libelle = (m.querySelector('#nv-annee-libelle').value || '').trim();
      if (!/^\d{4}-\d{4}$/.test(libelle)) return UI.toast('Libellé attendu au format AAAA-AAAA (ex. 2027-2028).', 'erreur');
      if (annees.some(a => a.libelle === libelle)) return UI.toast('Cette année existe déjà.', 'erreur');
      const nouvelle = {
        id: U.uid('ann'), libelle,
        active: true,
        soldeInitial: U.toMontant(m.querySelector('#nv-annee-solde').value),
        dateDebut: m.querySelector('#nv-annee-debut').value,
        dateFin: m.querySelector('#nv-annee-fin').value,
        creeLe: U.nowISO(), cloturee: false
      };
      await DB.ecrire('annees', nouvelle);
      for (const nom of CLASSES_DEFAUT) {
        await DB.ecrire('classes', {
          id: U.uid('cls'), nom, anneeId: nouvelle.id, anneeLibelle: libelle,
          montantUnitaire: 0, active: true, creeLe: U.nowISO()
        });
      }
      // Recopie des tarifs de l'année précédente si possible
      const precedente = annees.filter(a => a.id !== nouvelle.id).sort((a, b) => b.libelle.localeCompare(a.libelle))[0];
      if (precedente) {
        const anciennes = (await DB.tout('classes')).filter(c => c.anneeId === precedente.id);
        const nouvelles = (await DB.tout('classes')).filter(c => c.anneeId === nouvelle.id);
        for (const nc of nouvelles) {
          const ac = anciennes.find(x => x.nom === nc.nom);
          if (ac) { nc.montantUnitaire = ac.montantUnitaire; await DB.ecrire('classes', nc); }
        }
      }
      await DB.log('creation_annee', 'annee', nouvelle.id, { libelle });
      for (const a of annees) { a.active = false; await DB.ecrire('annees', a); }
      await charger();
      UI.fermerModale();
      UI.toast(`Année ${libelle} créée et activée (classes CI → CM2 prêtes).`, 'succes');
      rendre();
    };
  }

  /* ============================ DÉMARRAGE ============================ */
  async function demarrer() {
    await recharger();
    if (typeof Anim !== 'undefined') Anim.appliquer();
    if (!location.hash) location.hash = '#/tableau-de-bord';
    await rendre();
  }

  async function initialiser() {
    // Navigation
    UI.$('#btn-burger').onclick = () => UI.$('#nav-laterale').classList.toggle('ouvert');
    UI.$('#btn-annee').onclick = () => ouvrirGestionAnnees();
    UI.$('#btn-verrouiller').onclick = () => Auth.verrouillerManuel();
    UI.$('#btn-utilisateur').onclick = () => {
      const u = Auth.courant();
      if (!u) return;
      UI.modale({
        titre: '👤 Compte connecté',
        taille: 'etroite',
        corps: `<dl class="definitions">
            <dt>Nom</dt><dd>${UI.esc(u.nom)}</dd>
            <dt>Rôle</dt><dd>${ROLES[u.role]}</dd>
            <dt>Droits</dt><dd>${Object.entries(DROITS[u.role]).filter(([, v]) => v).map(([k]) => ({
          ecriture: 'Saisie des opérations', annulation: 'Annulation', parametres: 'Paramètres',
          sauvegarde: 'Sauvegarde', utilisateurs: 'Gestion des comptes', export: 'Exports'
        }[k])).join(' · ')}</dd>
          </dl>
          <div class="bandeau attention ecart-haut"><span class="ico">🔐</span><div>Pour changer de compte, verrouillez l’application puis saisissez un autre code PIN.</div></div>`,
        pied: `<button class="btn" data-fermer>Fermer</button><button class="btn btn-primaire" onclick="Auth.verrouillerManuel();UI.fermerModale()">Verrouiller</button>`
      });
    };
    window.addEventListener('hashchange', rendre);
    window.addEventListener('online', () => { UI.toast('Connexion rétablie (l’application fonctionnait déjà hors ligne).', 'info'); });
    window.addEventListener('offline', () => { UI.toast('Mode hors ligne : toutes les fonctions essentielles restent disponibles.', 'attention'); });

    // Formulaire de connexion
    UI.$('#form-connexion').onsubmit = async (e) => {
      e.preventDefault();
      const pin = UI.$('#champ-pin').value.trim();
      const ok = await Auth.soumettreConnexion(pin);
      if (!ok) UI.$('#champ-pin').value = '';
    };

    // Sauvegarde automatique (toutes les 5 minutes par défaut)
    if (window.SauvegardeAuto) {
      try { SauvegardeAuto.demarrer(); } catch (e) { console.warn('Sauvegarde automatique non démarrée :', e); }
    }

    // Synchronisation automatique par Internet (si l'école l'a configurée)
    if (window.SyncEnLigne) {
      try { SyncEnLigne.demarrer(); } catch (e) { console.warn('Synchronisation en ligne non démarrée :', e); }
    }

    // En-tête officiel des documents : chargement des deux images (drapeau et
    // emblème du Ministère) en tâche de fond, sans retarder le démarrage.
    if (window.Entete && typeof Entete.charger === 'function') {
      Entete.charger().catch(() => { /* les documents sortent alors sans images */ });
    }

    // Amorçage des données + session
    await amorcer();
    const u = await Auth.restaurerSession();
    if (u) {
      Auth.masquerEcranConnexion();
      UI.$('#connexion-info').textContent = '';
      await demarrer();
    } else {
      const liste = await Auth.utilisateurs();
      UI.$('#connexion-info').innerHTML = `Première utilisation : code PIN administrateur <b>1234</b> (à changer immédiatement dans Paramètres).<br>${liste.length} compte(s) local(aux) configuré(s).`;
      Auth.afficherEcranConnexion();
    }

    // Service Worker (PWA hors ligne + notification de mise à jour)
    if ('serviceWorker' in navigator && location.protocol !== 'file:') {
      window.addEventListener('load', async () => {
        try {
          const reg = await navigator.serviceWorker.register('sw.js', { scope: './' });
          reg.addEventListener('updatefound', () => {
            const nw = reg.installing;
            if (!nw) return;
            nw.addEventListener('statechange', () => {
              if (nw.state === 'installed' && navigator.serviceWorker.controller) {
                UI.modale({
                  titre: '🆕 Mise à jour disponible',
                  taille: 'etroite',
                  corps: `<div class="bandeau info"><span class="ico">⬇️</span><div>Une nouvelle version de l’application a été téléchargée. <b>Vos données financières sont conservées.</b><br><small>Rechargez pour utiliser la nouvelle version.</small></div></div>`,
                  pied: `<button class="btn" data-fermer>Plus tard</button><button class="btn btn-primaire" id="btn-maj-pwa">Recharger maintenant</button>`
                });
                const b = UI.$('#btn-maj-pwa');
                if (b) b.onclick = () => { nw.postMessage({ type: 'SKIP_WAITING' }); location.reload(); };
              }
            });
          });
        } catch (e) { console.warn('Service worker non enregistré :', e); }
      });
      let refreshing = false;
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (refreshing) return; refreshing = true; location.reload();
      });
    }
  }

  document.addEventListener('DOMContentLoaded', initialiser);

  return {
    etat, ROUTES, amorcer, charger, recharger, rendre, demarrer, initialiser,
    soldeInitial, anneeLibelle, classe, classeNom, totaux, rafraichirEntete, gardeSensible, enregistrerPreference,
    changerAnnee, ouvrirGestionAnnees, anneeScolaireParDefaut
  };
})();

/* Export global (accès depuis la console, les tests et les documents) */
if (typeof window !== 'undefined') {
  window.App = App;
}
