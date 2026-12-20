/* =========================================================================
   SÉCURITÉ LOCALE — rôles + code PIN (verrouillage de l'application)
   AVERTISSEMENT : ce dispositif est une protection d'accès locale, il ne
   remplace pas une authentification serveur. Sur un appareil partagé, toute
   personne ayant accès au profil du navigateur / aux fichiers de l'appareil
   peut techniquement lire la base locale. Voir Paramètres → Sécurité.
   ========================================================================= */
const Auth = (function () {
  const SESSION_KEY = 'gfe_session_user';
  let _utilisateur = null;
  let _minuterie = null;
  let _tentatives = 0;

  async function hacher(pin, sel) {
    const texte = `${sel}::${pin}::gfe-sn`;
    if (window.crypto && crypto.subtle && crypto.subtle.importKey) {
      try {
        const cle = await crypto.subtle.importKey('raw', new TextEncoder().encode(texte), 'PBKDF2', false, ['deriveBits']);
        const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt: new TextEncoder().encode(sel), iterations: 60000, hash: 'SHA-256' }, cle, 256);
        return 'pbkdf2$' + Array.from(new Uint8Array(bits)).map(b => b.toString(16).padStart(2, '0')).join('');
      } catch (e) { /* repli */ }
    }
    return 'sha256$' + await U.sha256(texte);
  }

  async function creerUtilisateur({ nom, role, pin }) {
    const sel = U.randomSel();
    const u = {
      id: U.uid('usr'), nom, role, sel,
      pinHash: await hacher(pin, sel),
      actif: true,
      creeLe: U.nowISO()
    };
    await DB.ecrire('utilisateurs', u);
    return u;
  }

  async function utilisateurs() {
    return (await DB.tout('utilisateurs')).sort((a, b) => a.role.localeCompare(b.role));
  }

  /** Vérifie un PIN : renvoie l'utilisateur correspondant ou null. */
  async function verifierPin(pin) {
    if (!pin) return null;
    const liste = (await utilisateurs()).filter(u => u.actif);
    for (const u of liste) {
      const h = await hacher(pin, u.sel);
      if (h === u.pinHash) return u;
    }
    return null;
  }

  async function connecter(u) {
    _utilisateur = u;
    _tentatives = 0;
    sessionStorage.setItem(SESSION_KEY, u.id);
    await DB.log('connexion', 'utilisateur', u.id, { role: u.role }, u.nom);
    demarrerAutoVerrouillage();
  }

  function deconnecterLocal() {
    _utilisateur = null;
    sessionStorage.removeItem(SESSION_KEY);
    arreterAutoVerrouillage();
  }

  async function restaurerSession() {
    const id = sessionStorage.getItem(SESSION_KEY);
    if (!id) return null;
    const u = await DB.lire('utilisateurs', id);
    if (u && u.actif) { _utilisateur = u; demarrerAutoVerrouillage(); return u; }
    return null;
  }

  function courant() { return _utilisateur; }
  function nomCourant() { return _utilisateur ? _utilisateur.nom : 'Système'; }
  function role() { return _utilisateur ? _utilisateur.role : null; }
  function estConnecte() { return !!_utilisateur; }

  function peut(action) {
    if (!_utilisateur) return false;
    const d = DROITS[_utilisateur.role] || {};
    return !!d[action];
  }

  /* ---------------- Écran de verrouillage ---------------- */
  function afficherEcranConnexion(message = '') {
    const ecran = UI.$('#ecran-connexion');
    ecran.classList.add('actif');
    UI.$('#pin-erreur').textContent = message;
    const champ = UI.$('#champ-pin');
    champ.value = '';
    setTimeout(() => champ.focus(), 120);
  }

  function masquerEcranConnexion() {
    UI.$('#ecran-connexion').classList.remove('actif');
  }

  async function soumettreConnexion(pin) {
    if (_tentatives >= 5) {
      UI.$('#pin-erreur').textContent = 'Trop de tentatives. Fermez puis relancez l’application, ou attendez 1 minute.';
      setTimeout(() => { _tentatives = 0; }, 60000);
      return false;
    }
    const u = await verifierPin(pin);
    if (!u) {
      _tentatives++;
      await DB.log('echec_connexion', 'utilisateur', null, { tentatives: _tentatives });
      UI.$('#pin-erreur').textContent = `Code PIN incorrect (tentative ${_tentatives}/5).`;
      return false;
    }
    await connecter(u);
    masquerEcranConnexion();
    UI.toast(`Bienvenue ${u.nom} — ${ROLES[u.role]}`, 'succes');
    if (window.App) App.demarrer();
    return true;
  }

  /* ---------------- Verrouillage automatique ---------------- */
  function demarrerAutoVerrouillage() {
    arreterAutoVerrouillage();
    const minutes = Number((window.App && App.etat && App.etat.parametres && App.etat.parametres.verrouillageMinutes) || 0);
    if (!minutes || minutes < 1) return;
    const relancer = UI.debounce(() => { /* noop */ }, 10);
    const reset = () => {
      clearTimeout(_minuterie);
      _minuterie = setTimeout(() => {
        if (estConnecte()) {
          deconnecterLocal();
          afficherEcranConnexion('Application verrouillée automatiquement pour inactivité.');
        }
      }, minutes * 60000);
    };
    ['click', 'keydown', 'touchstart', 'input'].forEach(ev => document.addEventListener(ev, reset, { passive: true }));
    reset();
  }
  function arreterAutoVerrouillage() { clearTimeout(_minuterie); }

  function verrouillerManuel() {
    deconnecterLocal();
    afficherEcranConnexion('Application verrouillée. Saisissez votre code PIN.');
  }

  async function changerPin(userId, nouveauPin) {
    const u = await DB.lire('utilisateurs', userId);
    if (!u) throw new Error('Utilisateur introuvable');
    const sel = U.randomSel();
    u.sel = sel;
    u.pinHash = await hacher(nouveauPin, sel);
    u.modifieLe = U.nowISO();
    await DB.ecrire('utilisateurs', u);
    await DB.log('changement_pin', 'utilisateur', u.id, {});
    if (_utilisateur && _utilisateur.id === u.id) _utilisateur = u;
  }

  /** Vérifie le code PIN du compte connecté (avant opération sensible). */
  async function verifierPinCourant(pin) {
    if (!_utilisateur) return false;
    const h = await hacher(pin, _utilisateur.sel);
    return h === _utilisateur.pinHash;
  }

  return {
    creerUtilisateur, utilisateurs, verifierPin, connecter, restaurerSession,
    courant, nomCourant, role, peut, estConnecte,
    afficherEcranConnexion, masquerEcranConnexion, soumettreConnexion,
    verrouillerManuel, changerPin, verifierPinCourant, deconnecterLocal
  };
})();

/* Export global (accès depuis la console, les tests et les documents) */
if (typeof window !== 'undefined') {
  window.Auth = Auth;
}
