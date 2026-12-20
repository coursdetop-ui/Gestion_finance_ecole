/* =========================================================================
   ANIMATIONS — socle commun (1.7.0)
   -------------------------------------------------------------------------
   Objectifs :
   • animations modernes et sobres, adaptées à une application financière ;
   • 100 % local (aucune bibliothèque, aucune ressource distante) ;
   • léger sur un smartphone Android modeste : CSS/GPU d'abord, un seul
     canvas très peu sollicité (24 images/s, arrêté quand l'onglet est caché) ;
   • désactivable : Animations, Confettis, Sons, « Réduire les animations » ;
   • respecte la préférence système « réduire les animations ».

   Aucune animation ne conditionne une fonctionnalité : si tout est coupé,
   l'application se comporte exactement comme avant (affichage immédiat).
   ========================================================================= */
const Anim = (function () {

  const DEFAUT = { actives: true, confettis: true, sons: true, reduire: false };

  /* Préférence système (Windows « Effets d'animation », Android « Supprimer
     les animations », iOS « Réduire les animations »). */
  function media() {
    try {
      return (typeof window !== 'undefined' && typeof window.matchMedia === 'function')
        ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
    } catch (e) { return { matches: false }; }
  }
  function systemeReduit() { return !!media().matches; }

  /* ---------------- Réglages ---------------- */
  function reglages() {
    const p = (typeof App !== 'undefined' && App.etat && App.etat.parametres) ? App.etat.parametres.animations : null;
    return Object.assign({}, DEFAUT, p || {});
  }
  /** Animations autorisées par l'utilisateur. */
  function actives() { return reglages().actives !== false; }
  /** Animations réduites (réglage de l'application ou préférence système). */
  function reduites() { return reglages().reduire === true || systemeReduit(); }
  /** Animations « riches » : autorisées et non réduites. */
  function anime() { return actives() && !reduites(); }
  function confettisOk() { return anime() && reglages().confettis !== false; }
  function sonsOk() { return actives() && reglages().sons !== false; }
  /** Durée effective : 0 quand les animations sont coupées ou réduites. */
  function duree(ms) { return anime() ? ms : 0; }

  /** Applique l'état des animations au document (classes + data-attribute). */
  function appliquer() {
    if (typeof document === 'undefined' || !document.documentElement) return reglages();
    const r = actives();
    const red = reduites();
    const racine = document.documentElement;
    racine.classList.toggle('anim-actives', r);
    racine.classList.toggle('anim-coupees', !r);
    racine.classList.toggle('anim-reduites', red);
    racine.setAttribute('data-animations', !r ? 'off' : (red ? 'reduites' : 'actives'));
    if (document.body) document.body.classList.toggle('sans-animations', !r);
    // Le fond animé n'a de sens que sur le tableau de bord
    if (!r || red) arreterFond();
    if (typeof window !== 'undefined' && window.dispatchEvent) {
      try { window.dispatchEvent(new CustomEvent('anim:reglages', { detail: reglages() })); } catch (e) { /* ancien navigateur */ }
    }
    return reglages();
  }

  /* =====================================================================
     1. ARRIÈRE-PLAN ANIMÉ DU TABLEAU DE BORD
     Vagues lentes + particules géométriques, opacité très faible.
     ===================================================================== */
  let _canvas = null, _raf = 0, _particules = [], _dim = { l: 0, h: 0 };
  const COULEURS = ['11,107,58', '21,101,168', '185,135,0'];

  function creerParticules(nb) {
    const p = [];
    for (let i = 0; i < nb; i++) {
      p.push({
        x: Math.random(), y: Math.random(),
        r: 1 + Math.random() * 1.8,
        vx: (Math.random() - .5) * 0.00022,
        vy: -0.00016 - Math.random() * 0.00028,
        c: COULEURS[i % COULEURS.length]
      });
    }
    return p;
  }

  function dimensionner(canvas) {
    if (!canvas) return;
    const parent = canvas.parentElement;
    const l = canvas.clientWidth || (parent && parent.clientWidth) || window.innerWidth || 900;
    const h = canvas.clientHeight || (parent && parent.clientHeight) || window.innerHeight || 320;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);   // plafonné : batterie
    canvas.width = Math.round(l * dpr);
    canvas.height = Math.round(h * dpr);
    _dim = { l, h, dpr };
  }

  function dessiner(t) {
    const ctx = _canvas.getContext('2d');
    if (!ctx) return;
    const { l, h, dpr } = _dim;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, l, h);
    const temps = t / 1000;

    // Vagues : trois sinusoïdes très lentes, opacité 0,05 maximum
    for (let v = 0; v < 3; v++) {
      const amplitude = 12 + v * 7;
      const base = h * (0.58 + v * 0.13);
      ctx.beginPath();
      ctx.moveTo(0, base);
      for (let x = 0; x <= l; x += 18) {
        const y = base + Math.sin((x / (150 + v * 60)) + temps * (0.22 + v * 0.07) + v) * amplitude;
        ctx.lineTo(x, y);
      }
      ctx.lineTo(l, h); ctx.lineTo(0, h); ctx.closePath();
      ctx.fillStyle = `rgba(${COULEURS[v % 3]},${0.07 - v * 0.015})`;
      ctx.fill();
    }

    // Particules géométriques flottantes
    _particules.forEach(p => {
      p.x += p.vx; p.y += p.vy;
      if (p.y < -0.05) { p.y = 1.05; p.x = Math.random(); }
      if (p.x < -0.05) p.x = 1.05;
      if (p.x > 1.05) p.x = -0.05;
      ctx.beginPath();
      ctx.arc(p.x * l, p.y * h, p.r, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(${p.c},0.2)`;
      ctx.fill();
    });
  }

  /**
   * Installe le fond animé dans un conteneur (tableau de bord).
   * Ne fait rien si les animations sont coupées ou réduites.
   */
  function fond(hote) {
    arreterFond();
    if (!hote || !anime() || typeof document === 'undefined') return null;
    const canvas = document.createElement('canvas');
    canvas.id = 'fond-anime';
    canvas.className = 'fond-anime';
    canvas.setAttribute('aria-hidden', 'true');
    hote.insertBefore(canvas, hote.firstChild);
    _canvas = canvas;
    dimensionner(canvas);
    _particules = creerParticules(14);
    let dernier = 0;
    const boucle = (t) => {
      _raf = window.requestAnimationFrame(boucle);
      if (t - dernier < 41) return;               // ≈ 24 images/s : très léger
      dernier = t;
      try { dessiner(t); } catch (e) { arreterFond(); }
    };
    _raf = window.requestAnimationFrame(boucle);
    const auRedimensionnement = () => { if (_canvas === canvas && canvas.isConnected) dimensionner(canvas); };
    window.addEventListener('resize', auRedimensionnement);
    canvas._nettoyer = () => window.removeEventListener('resize', auRedimensionnement);
    return canvas;
  }

  function arreterFond() {
    if (_raf && typeof window !== 'undefined') window.cancelAnimationFrame(_raf);
    _raf = 0;
    if (_canvas) {
      if (typeof _canvas._nettoyer === 'function') _canvas._nettoyer();
      if (_canvas.parentElement) _canvas.parentElement.removeChild(_canvas);
    }
    _canvas = null;
    _particules = [];
  }

  // Économie de batterie : on suspend le dessin quand l'onglet est masqué
  if (typeof document !== 'undefined' && document.addEventListener) {
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) arreterFond();
      else if (typeof window !== 'undefined' && window.__animFondHote) fond(window.__animFondHote);
    });
  }

  /* =====================================================================
     2. COMPTEURS ANIMÉS (montants, nombres, pourcentages)
     ===================================================================== */
  function formatValeur(v, format) {
    if (typeof U === 'undefined') return String(Math.round(v));
    switch (format) {
      case 'fcfa': return U.fcfa(v);
      case 'nombre': return U.nombre(v);
      case 'pourcent': return `${Math.round(v)} %`;
      default: return String(Math.round(v));
    }
  }

  function appliquerValeur(el, v, format) {
    el.textContent = formatValeur(v, format);
  }

  /**
   * Anime un élément de 0 vers sa valeur.
   * L'élément porte déjà la valeur finale : si les animations sont coupées,
   * rien ne change (aucun scintillement, aucune attente).
   */
  function compteur(el, valeur, { duree: ms = 720, format = 'fcfa' } = {}) {
    if (!el) return;
    const cible = Number(valeur) || 0;
    if (!anime() || !window.requestAnimationFrame) { appliquerValeur(el, cible, format); return; }
    const debut = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
    el.classList.add('compteur-anime');
    const etape = (t) => {
      const p = Math.min(1, (t - debut) / ms);
      const e = 1 - Math.pow(1 - p, 3);           // sortie douce
      appliquerValeur(el, cible * e, format);
      if (p < 1) window.requestAnimationFrame(etape);
      else { appliquerValeur(el, cible, format); el.classList.remove('compteur-anime'); }
    };
    window.requestAnimationFrame(etape);
  }

  /** Anime tous les [data-compteur] d'un conteneur (montants des cartes). */
  function animerCompteurs(racine = document) {
    const liste = Array.from(racine.querySelectorAll('[data-compteur]'));
    liste.forEach((el, i) => {
      const valeur = Number(el.dataset.compteur) || 0;
      const format = el.dataset.format || 'fcfa';
      if (!anime()) { appliquerValeur(el, valeur, format); return; }
      setTimeout(() => compteur(el, valeur, { format, duree: 620 }), Math.min(360, i * 55));
    });
    return liste.length;
  }

  /** Balise de montant compteur (la valeur finale est déjà affichée). */
  function montant(valeur, format = 'fcfa') {
    const v = Number(valeur) || 0;
    return `<span data-compteur="${v}" data-format="${format}">${formatValeur(v, format)}</span>`;
  }

  /* Jauges et barres : purement CSS (transform GPU), déclenché par une classe */
  function animerJauges(racine = document) {
    if (!anime()) return 0;
    const jauges = Array.from(racine.querySelectorAll('.jauge i'));
    jauges.forEach((i, k) => {
      i.style.setProperty('--delai', `${Math.min(300, k * 45)}ms`);
      i.classList.add('anim-jauge');
    });
    return jauges.length;
  }

  /** Lance toutes les animations d'un écran après son rendu. */
  function ecran(el) {
    if (!el) return;
    appliquer();
    if (!anime()) return;
    animerJauges(el);
    animerCompteurs(el);
    const barres = el.querySelectorAll('#graphique-mensuel .barre-mois');
    barres.forEach((r, k) => r.style.setProperty('--delai', `${Math.min(400, k * 35)}ms`));
    el.querySelectorAll('#graphique-mensuel .courbe-solde, #graphique-mensuel .revele-courbe')
      .forEach(x => x.classList.add('anim-courbe'));
    el.querySelectorAll('.cercle-progression circle.valeur')
      .forEach(c => c.classList.add('anim-cercle'));
    el.querySelectorAll('.carte, .kpi').forEach((c, k) => {
      c.style.setProperty('--delai', `${Math.min(240, k * 22)}ms`);
      c.classList.add('anim-apparition');
    });
  }

  /* =====================================================================
     3. CONFETTIS (courts : 1 à 2 secondes)
     ===================================================================== */
  let _couche = null, _rafConf = 0, _particulesConf = [];

  function confettis({ duree: ms = 1500, nombre = 34 } = {}) {
    if (!confettisOk() || typeof document === 'undefined' || !window.requestAnimationFrame) return null;
    if (_couche) { // un seul lancer à la fois
      if (_couche.parentElement) _couche.parentElement.removeChild(_couche);
      if (_rafConf) window.cancelAnimationFrame(_rafConf);
    }
    const couche = document.createElement('canvas');
    couche.className = 'couche-confettis';
    couche.setAttribute('aria-hidden', 'true');
    document.body.appendChild(couche);
    const l = window.innerWidth || 800, h = window.innerHeight || 600;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    couche.width = Math.round(l * dpr); couche.height = Math.round(h * dpr);
    couche.style.width = l + 'px'; couche.style.height = h + 'px';
    const ctx = couche.getContext('2d');
    if (ctx) ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const palette = ['#0b6b3a', '#f2b705', '#1565a8', '#b98700', '#2f9e5f'];
    _particulesConf = [];
    for (let i = 0; i < nombre; i++) {
      _particulesConf.push({
        x: l * (0.25 + Math.random() * 0.5), y: h * (0.18 + Math.random() * 0.1),
        vx: (Math.random() - 0.5) * 3.4, vy: -2.2 - Math.random() * 2.6,
        taille: 3 + Math.random() * 4, rot: Math.random() * Math.PI,
        vr: (Math.random() - 0.5) * 0.25, c: palette[i % palette.length],
        forme: i % 3
      });
    }
    const debut = Date.now();
    let dernier = 0;
    const boucle = (t) => {
      _rafConf = window.requestAnimationFrame(boucle);
      if (t - dernier < 33) return;
      dernier = t;
      if (!ctx) return;
      ctx.clearRect(0, 0, l, h);
      _particulesConf.forEach(p => {
        p.vy += 0.075; p.x += p.vx; p.y += p.vy; p.rot += p.vr;
        ctx.save();
        ctx.translate(p.x, p.y); ctx.rotate(p.rot);
        ctx.fillStyle = p.c;
        if (p.forme === 0) ctx.fillRect(-p.taille / 2, -p.taille / 2, p.taille, p.taille * 0.6);
        else if (p.forme === 1) { ctx.beginPath(); ctx.arc(0, 0, p.taille / 2, 0, Math.PI * 2); ctx.fill(); }
        else { ctx.fillRect(-p.taille / 2, -p.taille * 0.9, p.taille * 0.5, p.taille * 1.6); }
        ctx.restore();
      });
      if (Date.now() - debut > ms) {
        window.cancelAnimationFrame(_rafConf); _rafConf = 0;
        if (couche.parentElement) couche.parentElement.removeChild(couche);
        _couche = null; _particulesConf = [];
      }
    };
    // Filet de sécurité : nettoyage garanti même si le dessin est suspendu
    // (onglet masqué, appareil en veille) — aucune couche ne reste à l'écran.
    setTimeout(() => {
      if (_couche === couche) {
        if (_rafConf && window.cancelAnimationFrame) window.cancelAnimationFrame(_rafConf);
        _rafConf = 0;
        if (couche.parentElement) couche.parentElement.removeChild(couche);
        _couche = null; _particulesConf = [];
      }
    }, ms + 260);
    _couche = couche;
    _rafConf = window.requestAnimationFrame(boucle);
    return couche;
  }

  /* =====================================================================
     4. SONS DISCRETS (synthèse locale : aucun fichier audio)
     ===================================================================== */
  let _audio = null;
  function contexteAudio() {
    if (typeof window === 'undefined') return null;
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;                       // environnement sans audio
    if (!_audio) { try { _audio = new Ctx(); } catch (e) { return null; } }
    if (_audio.state === 'suspended' && _audio.resume) { try { _audio.resume(); } catch (e) { /* ignoré */ } }
    return _audio;
  }
  const NOTES = {
    succes: [[660, 0], [880, 0.09]],
    encaissement: [[660, 0], [880, 0.09], [1174, 0.18]],
    depense: [[520, 0], [392, 0.1]],
    info: [[700, 0]],
    alerte: [[520, 0], [520, 0.14]],
    erreur: [[300, 0], [240, 0.13]],
    objectif: [[660, 0], [880, 0.1], [1320, 0.2]]
  };
  /** Joue un son très court et discret (volume ≈ 3 %). */
  function son(type = 'succes') {
    if (!sonsOk()) return false;
    const ctx = contexteAudio();
    if (!ctx) return false;
    try {
      const notes = NOTES[type] || NOTES.info;
      const t0 = ctx.currentTime;
      notes.forEach(([freq, retard]) => {
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.type = 'sine'; o.frequency.value = freq;
        g.gain.setValueAtTime(0.0001, t0 + retard);
        g.gain.exponentialRampToValueAtTime(0.03, t0 + retard + 0.012);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + retard + 0.16);
        o.connect(g); g.connect(ctx.destination);
        o.start(t0 + retard); o.stop(t0 + retard + 0.18);
      });
      return true;
    } catch (e) { return false; }
  }

  /* =====================================================================
     5. VALIDATIONS (encaissement, dépense) — coche + montant + message
     ===================================================================== */
  let _validationTimer = null;

  /**
   * Affiche brièvement une confirmation animée.
   * { titre, montant, sous, type: 'succes'|'depense', duree }
   */
  function validation({ titre = 'Enregistré', montant: montantValeur = null, sous = '', type = 'succes', duree: ms = 2200 } = {}) {
    if (typeof document === 'undefined' || !document.body) return null;
    if (!actives()) return null;                 // aucune animation : rien à afficher
    // Remplacement immédiat d'une éventuelle validation encore affichée
    if (_validationTimer) { clearTimeout(_validationTimer); _validationTimer = null; }
    const ancienne = document.querySelector('.validation');
    if (ancienne && ancienne.parentElement) ancienne.parentElement.removeChild(ancienne);
    const carte = document.createElement('div');
    carte.className = `validation validation-${type}`;
    carte.setAttribute('role', 'status');
    carte.setAttribute('aria-live', 'polite');
    carte.innerHTML = `
      <div class="validation-coche" aria-hidden="true">
        <svg viewBox="0 0 52 52" width="46" height="46">
          <circle class="coche-cercle" cx="26" cy="26" r="23" fill="none" stroke="currentColor" stroke-width="3"/>
          <path class="coche-trait" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" d="M15 27 l8 8 l15 -16"/>
        </svg>
      </div>
      <div class="validation-txt">
        <b>${titre}</b>
        ${montantValeur !== null ? `<div class="validation-montant">${montant(formant(montantValeur))}</div>` : ''}
        ${sous ? `<div class="validation-sous">${sous}</div>` : ''}
      </div>`;
    document.body.appendChild(carte);
    if (type === 'depense') son('depense'); else son('encaissement');
    if (montantValeur !== null) {
      const el = carte.querySelector('.validation-montant span');
      if (el) compteur(el, formant(montantValeur), { format: 'fcfa', duree: 640 });
    }
    if (ms > 0) _validationTimer = setTimeout(fermerValidation, anime() ? ms : 900);
    return carte;
  }
  function formant(v) { return Number(v) || 0; }
  function fermerValidation() {
    if (_validationTimer) { clearTimeout(_validationTimer); _validationTimer = null; }
    if (typeof document === 'undefined') return;
    const c = document.querySelector('.validation');
    if (c) {
      c.classList.add('validation-sortie');
      const retirer = () => { if (c.parentElement) c.parentElement.removeChild(c); };
      if (anime()) setTimeout(retirer, 220); else retirer();
    }
  }

  /* =====================================================================
     6. OBJECTIFS D'ENCAISSEMENT (50 % / 75 % / 100 %)
     ===================================================================== */
  const PALIERS = [
    { taux: 100, ico: '🏆', titre: 'Objectif d’encaissement atteint ! 🎉', niveau: 'trophee' },
    { taux: 75, ico: '🥇', titre: '75 % encaissés : badge de progression obtenu', niveau: 'badge' },
    { taux: 50, ico: '📈', titre: 'La moitié des contributions est encaissée', niveau: 'progression' }
  ];
  function palierPour(taux) { return PALIERS.find(p => taux >= p.taux) || null; }

  /**
   * Célèbre un palier d'encaissement la première fois qu'il est atteint.
   * @param {number} taux  taux global d'encaissement (0-100)
   * @param {string} cle   portée de la mémorisation (année scolaire)
   * @returns {Promise<Object|null>} palier célébré (ou null)
   */
  async function objectif(taux, cle = '') {
    if (!actives()) return null;
    const palier = palierPour(Number(taux) || 0);
    if (!palier) return null;
    let deja = {};
    try {
      deja = (typeof DB !== 'undefined' && DB.param) ? ((await DB.param('anim_objectifs')) || {}) : {};
    } catch (e) { deja = {}; }
    const atteint = Number(deja[cle] || 0);
    if (palier.taux <= atteint) return null;
    try { await DB.setParam('anim_objectifs', Object.assign({}, deja, { [cle]: palier.taux })); } catch (e) { /* sans persistance, on continue */ }
    if (anime()) {
      confettis({ nombre: palier.taux >= 100 ? 44 : 22, duree: palier.taux >= 100 ? 1700 : 1100 });
      son('objectif');
      notifier(`${palier.ico} ${palier.titre}`, 'succes', 5200);
    }
    return palier;
  }

  /** Bloc HTML « objectif » affiché sur le tableau de bord. */
  function objectifHTML(taux, { encaisse = 0, attendu = 0 } = {}) {
    const t = Math.max(0, Math.min(100, Math.round(Number(taux) || 0)));
    const palier = palierPour(t);
    const ico = palier ? palier.ico : '🎯';
    const libelle = palier
      ? (t >= 100 ? 'Objectif d’encaissement atteint ! 🎉' : (t >= 75 ? 'Badge de progression obtenu' : 'Moitié des contributions encaissées'))
      : 'Objectif : encaisser 100 % des contributions';
    return `<div class="objectif objectif-${palier ? palier.niveau : 'attente'}">
      <div class="objectif-ico" aria-hidden="true">${ico}</div>
      <div class="objectif-corps">
        <b>${libelle}</b>
        <div class="petit muet">${U.fcfa(encaisse)} encaissés sur ${U.fcfa(attendu)} · ${t} %</div>
        <div class="objectif-jauge"><i style="width:${Math.max(1, t)}%"></i></div>
      </div>
      <div class="objectif-pct">${t} %</div>
    </div>`;
  }

  /* =====================================================================
     7. NOTIFICATIONS (glissement + disparition en fondu)
     ===================================================================== */
  const ICONES = { succes: '✓', info: 'ℹ️', attention: '⚠️', alerte: '⚠️', erreur: '❌' };
  function icone(type) { return ICONES[type] || 'ℹ️'; }

  /**
   * Notification animée. Repose sur le conteneur de toasts existant : si les
   * animations sont coupées, le message s'affiche sans mouvement.
   */
  function notifier(message, type = 'succes', ms = 3600) {
    if (typeof UI !== 'undefined' && UI.toast) return UI.toast(message, type, ms);
    return null;
  }

  /* =====================================================================
     8. TRANSITIONS DE PAGE ET DE CLASSE
     ===================================================================== */
  const DUREE_TRANSITION = 220;

  /** Sens de navigation pour un glissement horizontal cohérent. */
  function sensNavigation(avant, apres, ordre = []) {
    const i1 = ordre.indexOf(avant), i2 = ordre.indexOf(apres);
    if (i1 < 0 || i2 < 0 || i1 === i2) return 'fondu';
    return i2 > i1 ? 'gauche' : 'droite';
  }

  /**
   * Applique une transition à un conteneur (fondu, glissement, zoom).
   * @param {HTMLElement} el
   * @param {string} sens 'fondu' | 'gauche' | 'droite' | 'zoom' | 'formulaire'
   */
  function transition(el, sens = 'fondu') {
    if (!el) return '';
    const classe = `trans-${sens}`;
    if (!anime()) return '';                     // aucun mouvement : affichage direct
    el.classList.remove('trans-fondu', 'trans-gauche', 'trans-droite', 'trans-zoom', 'trans-formulaire');
    void el.offsetWidth;                          // relance l'animation
    el.classList.add(classe);
    setTimeout(() => el.classList.remove(classe), DUREE_TRANSITION + 60);
    return classe;
  }

  /* =====================================================================
     9. INDICATEUR DE SAUVEGARDE / SYNCHRONISATION
     ===================================================================== */
  let _etatSync = 'repos', _timerSync = null;
  function indicateurSync(etat = 'repos', message = '') {
    if (typeof document === 'undefined') return;
    const el = document.getElementById('indicateur-sync');
    if (!el) return;
    _etatSync = etat;
    el.className = `indicateur-sync etat-${etat}`;
    el.hidden = etat === 'repos';
    el.innerHTML = etat === 'rotation' ? '<span class="chargeur"></span>'
      : etat === 'ok' ? '✓'
        : etat === 'erreur' ? '⚠️' : '🔄';
    el.title = message || {
      rotation: 'Synchronisation en cours…', ok: 'Synchronisation terminée',
      erreur: 'La synchronisation a échoué', repos: ''
    }[etat] || '';
    if (_timerSync) clearTimeout(_timerSync);
    if (etat === 'ok' || etat === 'erreur') {
      _timerSync = setTimeout(() => {
        el.hidden = true; _etatSync = 'repos';
      }, etat === 'ok' ? 2600 : 5200);
    }
    return _etatSync;
  }
  function etatSync() { return _etatSync; }

  return {
    DEFAUT, reglages, actives, reduites, anime, confettisOk, sonsOk, duree, appliquer,
    systemeReduit,
    fond, arreterFond,
    compteur, animerCompteurs, montant, animerJauges, ecran,
    confettis, son, validation, fermerValidation,
    objectif, objectifHTML, palierPour, PALIERS,
    notifier, icone,
    transition, sensNavigation, DUREE_TRANSITION,
    indicateurSync, etatSync
  };
})();

if (typeof window !== 'undefined') window.Anim = Anim;
if (typeof module !== 'undefined' && module.exports) module.exports = Anim;
