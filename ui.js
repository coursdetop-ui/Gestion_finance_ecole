/* =========================================================================
   INTERFACE — composants réutilisables (aucun framework, aucun CDN)
   ========================================================================= */
const UI = (function () {
  const $ = (sel, racine = document) => racine.querySelector(sel);
  const $$ = (sel, racine = document) => Array.from(racine.querySelectorAll(sel));
  const esc = (s) => U.esc(s);

  /* ---------------- Notifications (animées, 1.7.0) ---------------- */
  function toast(message, type = 'succes', duree = 3600) {
    const zone = $('#zone-toasts');
    if (!zone) return null;
    const anim = (typeof Anim !== 'undefined');
    const d = document.createElement('div');
    d.className = `toast ${type}`;
    d.setAttribute('role', 'status');
    if (anim) {
      const ico = document.createElement('span');
      ico.className = 'ico-toast';
      ico.setAttribute('aria-hidden', 'true');
      ico.textContent = Anim.icone(type);
      const txt = document.createElement('span');
      txt.className = 'txt-toast';
      txt.textContent = message;
      d.appendChild(ico); d.appendChild(txt);
      // Son discret, uniquement pour les messages de réussite (jamais pour une erreur)
      if (type === 'succes' || type === 'attention') Anim.son(type === 'succes' ? 'succes' : 'alerte');
    } else {
      d.textContent = message;
    }
    zone.appendChild(d);
    setTimeout(() => {
      if (anim) {
        d.classList.add('toast-sortie');
        setTimeout(() => d.remove(), 220);
      } else {
        d.style.opacity = '0'; d.style.transition = 'opacity .3s'; setTimeout(() => d.remove(), 320);
      }
    }, duree);
    return d;
  }

  /* ---------------- Modales ---------------- */
  let _onFermer = null;
  function modale({ titre = '', corps = '', pied = '', taille = '', surFermeture = null }) {
    const voile = $('#voile-modale');
    const m = $('#modale');
    m.className = 'modale ' + taille;
    m.innerHTML = `
      <div class="modale-tete">
        <h2>${titre}</h2>
        <button class="fermer" type="button" aria-label="Fermer" data-fermer>×</button>
      </div>
      <div class="modale-corps">${corps}</div>
      ${pied ? `<div class="modale-pied">${pied}</div>` : ''}`;
    voile.classList.add('actif');
    document.body.style.overflow = 'hidden';
    _onFermer = surFermeture;
    m.querySelectorAll('[data-fermer]').forEach(b => b.onclick = fermerModale);
    voile.onclick = (e) => { if (e.target === voile) fermerModale(); };
    const prem = m.querySelector('.modale-corps input:not([type=hidden]):not([readonly]), .modale-corps select, .modale-corps textarea');
    if (prem && window.innerWidth > 700) setTimeout(() => prem.focus(), 80);
    return m;
  }
  function fermerModale() {
    const voile = $('#voile-modale');
    voile.classList.remove('actif');
    document.body.style.overflow = '';
    $('#modale').innerHTML = '';
    if (typeof _onFermer === 'function') { try { _onFermer(); } catch (e) { console.warn(e); } }
    _onFermer = null;
  }
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && $('#voile-modale').classList.contains('actif')) fermerModale();
  });

  /* ---------------- Confirmation ---------------- */
  function confirmer({ titre = 'Confirmation', message = '', texteOk = 'Confirmer', texteAnnuler = 'Annuler', danger = false, details = '' }) {
    return new Promise(res => {
      const m = modale({
        titre: esc(titre),
        taille: 'etroite',
        corps: `<div class="bandeau ${danger ? 'danger' : 'info'}"><span class="ico">${danger ? '⚠️' : '❓'}</span><div>${message}${details}</div></div>`,
        pied: `<button class="btn" data-annuler>${esc(texteAnnuler)}</button>
               <button class="btn ${danger ? 'btn-danger' : 'btn-primaire'}" data-ok>${esc(texteOk)}</button>`
      });
      m.querySelector('[data-annuler]').onclick = () => { fermerModale(); res(false); };
      m.querySelector('[data-ok]').onclick = () => { fermerModale(); res(true); };
      m.querySelector('[data-fermer]').onclick = () => { fermerModale(); res(false); };
    });
  }

  /* ---------------- Saisie simple ---------------- */
  function saisir({ titre = 'Saisie', label = '', valeur = '', type = 'text', texteOk = 'Valider', aide = '' }) {
    return new Promise(res => {
      const m = modale({
        titre: esc(titre), taille: 'etroite',
        corps: `<div class="champ"><label>${esc(label)}</label>
          <input type="${type}" id="saisie-valeur" value="${esc(valeur)}">${aide ? `<small class="aide">${esc(aide)}</small>` : ''}</div>`,
        pied: `<button class="btn" data-annuler>Annuler</button><button class="btn btn-primaire" data-ok>${esc(texteOk)}</button>`
      });
      const inp = m.querySelector('#saisie-valeur');
      const valider = () => { const v = inp.value; fermerModale(); res(v); };
      m.querySelector('[data-ok]').onclick = valider;
      m.querySelector('[data-annuler]').onclick = () => { fermerModale(); res(null); };
      inp.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); valider(); } };
      setTimeout(() => { inp.focus(); inp.select(); }, 80);
    });
  }

  /* ---------------- Blocs de page ---------------- */
  function entetePage(titre, sous, actions = '') {
    return `<div class="entete-page no-print">
      <div class="txt"><h1>${titre}</h1><p>${sous || ''}</p></div>
      ${actions ? `<div class="actions">${actions}</div>` : ''}
    </div>`;
  }
  function vide(message, ico = '📭') {
    return `<div class="vide"><span class="ico">${ico}</span>${message}</div>`;
  }
  function kpi({ libelle, valeur, sous = '', couleur = '', icone = '', lien = '', titre = '', data = '' }) {
    const corps = `${icone ? `<div class="ico">${icone}</div>` : ''}
      <div class="lib">${esc(libelle)}</div>
      <div class="val">${valeur}</div>
      ${sous ? `<div class="sous">${sous}</div>` : ''}`;
    if (!lien) return `<div class="kpi ${couleur}" ${data}>${corps}</div>`;
    return `<a class="kpi ${couleur} cliquable" href="${esc(lien)}" title="${esc(titre || libelle)}" ${data}>${corps}
      <span class="kpi-fleche" aria-hidden="true">→</span></a>`;
  }

  /**
   * Tableau HTML.
   * colonnes : [{cle, libelle, classe, format(ligne)->html, mobile:false}]
   */
  function tableau({ colonnes, lignes, pied = '', cartesMobile = true, compacte = false, classeLigne = null, videMsg = 'Aucune donnée.' }) {
    if (!lignes || !lignes.length) return vide(videMsg);
    const thead = colonnes.map(c => `<th class="${c.classe || ''}">${c.libelle}</th>`).join('');
    const tbody = lignes.map((l, i) => {
      const cls = classeLigne ? classeLigne(l) : '';
      const tds = colonnes.map(c => {
        const val = c.format ? c.format(l, i) : esc(l[c.cle] ?? '');
        return `<td class="${c.classe || ''}" data-lib="${esc(c.libelle)}">${val}</td>`;
      }).join('');
      return `<tr class="${cls}">${tds}</tr>`;
    }).join('');
    return `<div class="tableau-enveloppe"><table class="tableau ${cartesMobile ? 'cartes-mobile' : ''} ${compacte ? 'compacte' : ''}">
      <thead><tr>${thead}</tr></thead><tbody>${tbody}</tbody>${pied ? `<tfoot>${pied}</tfoot>` : ''}</table></div>`;
  }

  /* ---------------- Graphiques SVG ---------------- */
  function barresHorizontales(donnees, { couleur = 'var(--vert)', videMsg = 'Aucune donnée' } = {}) {
    if (!donnees || !donnees.length) return `<div class="vide petit">${videMsg}</div>`;
    const max = Math.max(...donnees.map(d => d.valeur), 1);
    return `<div class="barre-liste">` + donnees.map(d => `
      <div class="ligne">
        <div class="haut"><b>${esc(d.label)}</b><span>${U.fcfa(d.valeur)}${d.sous ? ' · ' + esc(d.sous) : ''}</span></div>
        <div class="jauge"><i style="width:${Math.max(2, (d.valeur / max) * 100)}%;background:${couleur}"></i></div>
      </div>`).join('') + `</div>`;
  }

  /** Graphique mensuel : barres recettes/dépenses + courbe de solde. */
  function graphiqueMensuel(data) {
    if (!data || !data.length) return `<div class="vide petit">Aucune opération sur la période.</div>`;
    const W = 760, H = 280, marge = { t: 16, r: 12, b: 42, l: 62 };
    const w = W - marge.l - marge.r, h = H - marge.t - marge.b;
    const maxVal = Math.max(...data.map(d => Math.max(d.recettes, d.depenses)), 1);
    const pas = Math.max(1, Math.ceil(maxVal / 4 / 1000) * 1000);
    const echelleY = (v) => h - (v / (pas * 4)) * h;
    const bw = w / data.length;
    const barW = Math.min(22, bw * 0.32);
    let grid = '', labels = '', bars = '', lignePts = [];
    for (let i = 0; i <= 4; i++) {
      const v = pas * i, y = marge.t + echelleY(v);
      grid += `<line x1="${marge.l}" y1="${y}" x2="${marge.l + w}" y2="${y}" stroke="#e6ebe8" stroke-width="1"/>
               <text x="${marge.l - 8}" y="${y + 4}" text-anchor="end" font-size="11" fill="#5c6b63">${U.nombre(v)}</text>`;
    }
    data.forEach((d, i) => {
      const x0 = marge.l + i * bw;
      const hRec = (d.recettes / (pas * 4)) * h;
      const hDep = (d.depenses / (pas * 4)) * h;
      const infobulle = `${U.moisCourt(d.mois)} — Recettes : ${U.fcfa(d.recettes)} · Dépenses : ${U.fcfa(d.depenses)} · Reste : ${U.fcfa(d.recettes - d.depenses)}`;
      bars += `<rect class="barre-mois" data-mois="${d.mois}" role="button" tabindex="0" x="${x0 + bw / 2 - barW - 2}" y="${marge.t + h - hRec}" width="${barW}" height="${Math.max(hRec, d.recettes > 0 ? 2 : 0)}" rx="2" fill="#0b6b3a"><title>${infobulle}</title></rect>`;
      bars += `<rect class="barre-mois" data-mois="${d.mois}" role="button" tabindex="0" x="${x0 + bw / 2 + 2}" y="${marge.t + h - hDep}" width="${barW}" height="${Math.max(hDep, d.depenses > 0 ? 2 : 0)}" rx="2" fill="#b3261e"><title>${infobulle}</title></rect>`;
      bars += `<rect class="zone-mois" data-mois="${d.mois}" x="${x0}" y="${marge.t}" width="${bw}" height="${h}" fill="transparent"><title>${infobulle}</title></rect>`;
      labels += `<text x="${x0 + bw / 2}" y="${H - 18}" text-anchor="middle" font-size="10.5" fill="#5c6b63">${U.moisCourt(d.mois)}</text>`;
      lignePts.push(`${x0 + bw / 2},${marge.t + h - Math.max(0, Math.min(1, d.solde / (Math.max(...data.map(x => Math.abs(x.solde)), pas * 4) || 1))) * h}`);
    });
    // La courbe se dessine de gauche à droite (1.7.0) grâce à un masque animé
    const chart = `<svg viewBox="0 0 ${W} ${H}" class="graphique" role="img" aria-label="Évolution mensuelle des recettes et dépenses">
      <defs><clipPath id="revele-courbe-zone">
        <rect class="revele-courbe" x="${marge.l}" y="0" width="${w + 2}" height="${H}" fill="#fff"/>
      </clipPath></defs>
      ${grid}${bars}
      <polyline points="${lignePts.join(' ')}" fill="none" stroke="#1565a8" stroke-width="2.2" stroke-dasharray="5 4" stroke-linejoin="round" clip-path="url(#revele-courbe-zone)"/>
      ${labels}
    </svg>
    <div class="legende">
      <span><i style="background:#0b6b3a"></i>Recettes</span>
      <span><i style="background:#b3261e"></i>Dépenses</span>
      <span><i style="background:#1565a8"></i>Solde de caisse (échelle indicielle)</span>
      <span class="muet">Cliquez sur un mois pour le détail</span>
    </div>`;
    return chart;
  }

  /* ---------------- Formatage des cellules courantes ---------------- */
  const cellRecette = (v) => v ? `<span class="recette-texte">+${U.fcfa(v)}</span>` : '<span class="muet">—</span>';
  const cellDepense = (v) => v ? `<span class="depense-texte">−${U.fcfa(v)}</span>` : '<span class="muet">—</span>';
  const puceStatut = (s) => s === 'annulee'
    ? '<span class="puce puce-rouge">Annulée</span>'
    : '<span class="puce puce-vert">Validée</span>';

  function options(liste, selection, { vide = "— Choisir —", valeur = (x) => x, libelle = (x) => x } = {}) {
    return `<option value="">${vide}</option>` + liste.map(x => {
      const v = valeur(x), l = libelle(x);
      return `<option value="${esc(v)}" ${String(selection) === String(v) ? 'selected' : ''}>${esc(l)}</option>`;
    }).join('');
  }

  function debounce(fn, ms = 250) {
    let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); };
  }

  return {
    $, $$, esc, toast, modale, fermerModale, confirmer, saisir, entetePage, vide, kpi,
    tableau, barresHorizontales, graphiqueMensuel, cellRecette, cellDepense, puceStatut,
    options, debounce
  };
})();

/* Export global (accès depuis la console, les tests et les documents) */
if (typeof window !== 'undefined') {
  window.UI = UI;
}
