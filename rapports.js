/* ===================== RAPPORTS FINANCIERS (12 rapports) ===================== */
const ModRapports = {
  titre: 'Rapports financiers',
  sous: 'Rapports périodiques, inscriptions, dépenses, caisse et clôture',
  _cle: 'recettes-depenses',
  _params: null,

  params() {
    if (!this._params) {
      const t = U.todayISO();
      // Période par défaut des rapports à période libre : l'année scolaire en
      // cours (et non le mois courant), pour qu'aucune dépense ni recette d'un
      // autre mois ne disparaisse du rapport sans que l'utilisateur le sache.
      let debut = U.debutMois(t), fin = U.finMois(t);
      try {
        const an = (App.etat && App.etat.annee) || {};
        const lib = (App.anneeLibelle && App.anneeLibelle()) || '';
        debut = an.dateDebut || (lib ? `${lib.slice(0, 4)}-10-01` : debut);
        fin = an.dateFin || (lib ? `${lib.slice(5)}-07-31` : fin);
      } catch (e) { /* repli : mois courant */ }
      this._params = {
        date: t,
        mois: t.slice(0, 7),
        anneeCivile: t.slice(0, 4),
        debut, fin,
        observations: ''
      };
    }
    return this._params;
  },

  async render(el) {
    // Un rapport doit toujours refléter la base réelle : rechargement silencieux
    // à l'ouverture de l'écran (une modification a pu être faite depuis un autre
    // écran ou un autre onglet). Le bouton « Actualiser » relance ce cycle.
    if (App.etat && App.etat.pret && !this._rechargement) {
      this._rechargement = true;
      try { await App.recharger(); } catch (e) { /* on garde l'état en mémoire */ }
      this._rechargement = false;
    }
    const p = this.params();
    const catalogue = Doc.CATALOGUE;
    const groupes = [...new Set(catalogue.map(r => r.groupe))];

    el.innerHTML = UI.entetePage('Rapports financiers',
      `Année scolaire ${App.anneeLibelle()} · documents imprimables A4 et exportables en PDF / Excel`,
      `<button class="btn" id="btn-actualiser-rapports" title="Recharger les données et recalculer le rapport">🔄 Actualiser</button>
       <button class="btn" id="btn-tous-rapports">📄 Exporter ce rapport en PDF</button>
       <button class="btn btn-primaire" id="btn-xls-rapport">📊 Exporter en Excel</button>
       <button class="btn" id="btn-imprimer-rapport">🖨️ Imprimer</button>`)
      + `<div class="carte">
        <div class="carte-titre"><h2>1. Choisir le rapport</h2></div>
        <div class="carte-corps">
          ${groupes.map(g => `
            <div class="groupe-rapport ecart-bas">
              <div class="petit gras muet" style="text-transform:uppercase;letter-spacing:.06em">${UI.esc(g)}</div>
              <div class="grille-kpi ecart-haut" style="grid-template-columns:repeat(auto-fit,minmax(230px,1fr))">
                ${catalogue.filter(r => r.groupe === g).map(r => `
                  <button class="rapport-tuile ${this._cle === r.cle ? 'actif' : ''}" data-rapport="${r.cle}">
                    <span class="ico">${r.icone}</span>
                    <span class="titre">${UI.esc(r.titre)}</span>
                    <span class="desc">${UI.esc(r.desc)}</span>
                  </button>`).join('')}
              </div>
            </div>`).join('')}
        </div>
      </div>

      <div class="carte ecart-haut">
        <div class="carte-titre"><h2>2. Paramètres du rapport</h2></div>
        <div class="carte-corps">
          <div class="formulaire" id="zone-parametres"></div>
        </div>
      </div>

      <div class="carte ecart-haut" id="carte-controles">
        <div class="carte-titre"><h2>3. Contrôle des données et cohérence des calculs</h2>
          <div class="outils">
            <span class="petit muet" id="controle-fraicheur">—</span>
            <button class="btn btn-petit" id="btn-corriger-tout" hidden>🔧 Tout corriger</button>
          </div></div>
        <div class="carte-corps" id="zone-controles"></div>
      </div>

      <div class="carte ecart-haut">
        <div class="carte-titre"><h2>4. Aperçu du rapport</h2>
          <div class="outils"><span class="puce puce-gris">Les opérations annulées sont exclues des totaux</span></div></div>
        <div class="carte-corps" id="zone-apercu"></div>
      </div>`;

    el.querySelectorAll('[data-rapport]').forEach(b => b.onclick = () => { this._cle = b.dataset.rapport; App.rendre(); });
    this.afficherParametres();
    this.actualiserApercu();

    UI.$('#btn-actualiser-rapports').onclick = () => this.actualiser(true);
    UI.$('#btn-tous-rapports').onclick = () => Doc.versPDF(this.rapportDocument());
    UI.$('#btn-xls-rapport').onclick = () => Doc.versExcel(this.rapportDocument());
    UI.$('#btn-imprimer-rapport').onclick = () => Doc.imprimer(this.rapportDocument());
  },

  rapport() {
    // Le diagnostic est calculé pour la carte « Contrôle des données » mais il
    // n'est plus imprimé dans les documents (1.7.2).
    return Doc.construire(this._cle, Object.assign({}, this.params(), { controles: true }));
  },

  /** Rapport destiné à un document : jamais de bloc de contrôle (1.7.2). */
  rapportDocument() {
    return Doc.construire(this._cle, Object.assign({}, this.params(), { controles: false }));
  },

  afficherParametres() {
    const p = this.params();
    const zone = UI.$('#zone-parametres');
    const cle = this._cle;
    let html = '';
    if (cle === 'journalier') {
      html = `<div class="champ"><label>Date du rapport</label><input type="date" id="p-date" value="${p.date}"></div>`;
    } else if (cle === 'hebdomadaire') {
      html = `<div class="champ"><label>Semaine contenant le</label><input type="date" id="p-date" value="${p.date}">
        <small class="aide">La semaine va du lundi au dimanche.</small></div>`;
    } else if (cle === 'mensuel') {
      html = `<div class="champ"><label>Mois</label><input type="month" id="p-mois" value="${p.mois}"></div>`;
    } else if (cle === 'annuel') {
      html = `<div class="champ"><label>Année civile</label><input type="number" id="p-anneeCivile" min="2000" max="2100" value="${p.anneeCivile}"></div>`;
    } else if (cle === 'scolaire' || cle === 'inscriptions-classe' || cle === 'attendu-encaisse-reste') {
      html = `<div class="champ large"><div class="bandeau info"><span class="ico">🎓</span><div>
        Ce rapport couvre toute l’année scolaire <b>${App.anneeLibelle()}</b>
        (${U.fmtDate(App.etat.annee ? App.etat.annee.dateDebut : '')} → ${U.fmtDate(App.etat.annee ? App.etat.annee.dateFin : '')}).</div></div></div>`;
    } else {
      html = `<div class="champ"><label>Du</label><input type="date" id="p-debut" value="${p.debut}"></div>
              <div class="champ"><label>Au</label><input type="date" id="p-fin" value="${p.fin}"></div>
              <div class="champ large"><div class="barre-boutons">
                <button type="button" class="btn btn-petit" data-plage="jour">Aujourd’hui</button>
                <button type="button" class="btn btn-petit" data-plage="semaine">Cette semaine</button>
                <button type="button" class="btn btn-petit" data-plage="mois">Ce mois</button>
                <button type="button" class="btn btn-petit" data-plage="annee">Année scolaire</button>
              </div></div>`;
    }
    if (cle === 'cloture') {
      html += `<div class="champ large"><label>Observations à porter sur le rapport de clôture</label>
        <textarea id="p-observations" placeholder="ex. caisse vérifiée en présence du CGE, écart constaté…">${UI.esc(p.observations)}</textarea></div>`;
    }
    zone.innerHTML = html;

    ['p-date', 'p-mois', 'p-anneeCivile', 'p-debut', 'p-fin'].forEach(id => {
      const inp = UI.$('#' + id);
      if (!inp) return;
      inp.onchange = () => {
        const cleParam = id.replace('p-', '');
        p[cleParam] = inp.value;
        this.actualiserApercu();
      };
    });
    const obs = UI.$('#p-observations');
    if (obs) obs.oninput = () => { p.observations = obs.value; };
    zone.querySelectorAll('[data-plage]').forEach(b => b.onclick = () => {
      const t = U.todayISO(), an = App.etat.annee || {};
      if (b.dataset.plage === 'jour') { p.debut = t; p.fin = t; }
      if (b.dataset.plage === 'semaine') { p.debut = U.debutSemaine(t); p.fin = U.finSemaine(t); }
      if (b.dataset.plage === 'mois') { p.debut = U.debutMois(t); p.fin = U.finMois(t); }
      if (b.dataset.plage === 'annee') { p.debut = an.dateDebut || `${App.anneeLibelle().slice(0, 4)}-10-01`; p.fin = an.dateFin || `${App.anneeLibelle().slice(5)}-07-31`; }
      UI.$('#p-debut').value = p.debut; UI.$('#p-fin').value = p.fin;
      this.actualiserApercu();
    });
  },

  /** Recharge les données depuis la base puis redessine les contrôles et l'aperçu. */
  async actualiser(avecRechargement = false) {
    if (avecRechargement) {
      try { await App.recharger(); UI.toast('Données actualisées et rapport recalculé.', 'succes'); }
      catch (err) { UI.toast('Actualisation impossible : ' + (err.message || err), 'erreur'); }
    }
    App.rendre();
  },

  /** Carte « contrôle des données » : anomalies + verdict arithmétique du rapport. */
  afficherControles(rapport) {
    const zone = UI.$('#zone-controles');
    if (!zone) return;
    const c = (rapport && rapport.controles) || null;
    if (!c) { zone.innerHTML = ''; return; }
    const v = c.verification || { verdict: 'indisponible', ecarts: [], ok: [] };
    const heure = new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
    const fraicheur = UI.$('#controle-fraicheur');
    if (fraicheur) fraicheur.textContent = `Contrôlé à ${heure} · ${c.analyse.resume.total} anomalie(s) · ${v.verdict === 'ok' ? 'calculs conformes' : 'écart arithmétique'}`;

    const verdict = v.verdict === 'ok'
      ? `<div class="bandeau succes ecart-bas"><span class="ico">✔</span><div>
          <b>Calculs du rapport vérifiés</b> — ${v.ok.map(x => UI.esc(x.message)).join(' ')}</div></div>`
      : `<div class="bandeau danger ecart-bas"><span class="ico">⛔</span><div>
          <b>Écart arithmétique détecté dans ce rapport</b><br>${v.ecarts.map(x => UI.esc(x.message)).join('<br>')}
          <br><span class="petit">Signalez cet écart : il provient d’une donnée incohérente listée ci-dessous.</span></div></div>`;

    const boutonTout = UI.$('#btn-corriger-tout');
    if (boutonTout) {
      boutonTout.hidden = !c.analyse.resume.corrigeables;
      boutonTout.textContent = `🔧 Tout corriger (${c.analyse.resume.corrigeables})`;
      boutonTout.onclick = async () => {
        const ok = await UI.confirmer({
          titre: 'Corriger automatiquement les anomalies',
          texteOk: 'Corriger',
          message: `${c.analyse.resume.corrigeables} anomalie(s) vont être corrigées (montants recalculés, classes alignées).`,
          details: 'Chaque correction est enregistrée dans le journal des modifications avec les valeurs avant/après. Aucune donnée n’est supprimée.'
        });
        if (!ok) return;
        boutonTout.disabled = true;
        const r = await Controles.corrigerTout(c.analyse.anomalies);
        UI.toast(`${r.faites} correction(s) appliquée(s)${r.echecs.length ? ` · ${r.echecs.length} échec(s)` : ''}.`, r.echecs.length ? 'erreur' : 'succes', 6000);
        App.rendre();
      };
    }

    zone.innerHTML = verdict + (typeof Controles !== 'undefined' ? Controles.html(c.analyse) : '');
    zone.querySelectorAll('[data-corriger]').forEach(b => {
      b.onclick = async () => {
        const anomalie = c.analyse.anomalies.find(x => String(x.id) === b.dataset.corriger);
        if (!anomalie) return;
        const ok = await UI.confirmer({
          titre: 'Corriger cette anomalie', texteOk: 'Corriger',
          message: anomalie.titre,
          details: `${UI.esc(anomalie.message)}<br><br><b>Action :</b> ${UI.esc(anomalie.correction.libelle)}. La modification est journalisée (valeurs avant/après).`
        });
        if (!ok) return;
        b.disabled = true;
        const r = await Controles.corriger(anomalie);
        UI.toast(r.message, r.fait ? 'succes' : 'erreur', 6000);
        App.rendre();
      };
    });
  },

  actualiserApercu() {
    const zone = UI.$('#zone-apercu');
    if (!zone) return;
    let r;
    try { r = this.rapport(); } catch (err) { zone.innerHTML = `<div class="bandeau danger">${UI.esc(err.message)}</div>`; return; }
    this.afficherControles(r);
    const colonnes = (r.head[0] || []).map((libelle, i) => ({
      libelle,
      classe: (r.colonnesDroites || []).includes(i) ? 'num' : ((r.colonnesCentre || []).includes(i) ? 'centre' : ''),
      format: (ligne) => UI.esc(ligne[i] ?? '')
    }));
    zone.innerHTML = `
      <div class="entete-rapport ecart-bas">
        <div class="texte-centre">
          <div class="petit gras" style="color:var(--vert);letter-spacing:.06em">RÉPUBLIQUE DU SÉNÉGAL — MINISTÈRE DE L'ÉDUCATION NATIONALE</div>
          <h2 style="margin:6px 0 2px">${UI.esc(r.titre)}</h2>
          <div class="petit muet">${UI.esc(r.sousTitre || '')}</div>
        </div>
        <div class="definitions ecart-haut">
          ${(r.meta || []).map(m => `<dt>${UI.esc(m.label)}</dt><dd>${UI.esc(m.valeur)}</dd>`).join('')}
        </div>
      </div>
      ${UI.tableau({ colonnes, lignes: r.body, cartesMobile: true, videMsg: 'Aucune donnée.', pied: r.foot ? r.foot.map(l => `<tr>${l.map(c => `<td>${UI.esc(c)}</td>`).join('')}</tr>`).join('') : '' })}
      ${(function () {
        // Bas de l'aperçu (1.7.2) : uniquement ce qui est réservé aux signatures.
        const alertes = (r.resume || []).filter(x => x && x.alerte);
        const alerteHtml = alertes.length
          ? `<div class="bandeau attention ecart-haut"><span class="ico">!</span><div>
               ${alertes.map(x => `<div><b>${UI.esc(x.label)} :</b> ${UI.esc(x.valeur)}</div>`).join('')}
             </div></div>`
          : '';
        return alerteHtml + `
      <div class="sep"></div>
      <div class="petit muet texte-centre">
        Les signatures (directeur, gestionnaire, personnes habilitées) sont prévues sur la version PDF / imprimée.
      </div>`;
      })()}`;
    // Lignes de détail des dépenses (1.7.1) : mises en retrait, sans numéro de pièce.
    zone.querySelectorAll('tbody tr').forEach(tr => {
      const td = tr.querySelector('td');
      if (td && td.textContent.trim() === '') tr.classList.add('sous-ligne');
    });
  }
};

/* Export global (accès depuis la console, les tests et les documents) */
if (typeof window !== 'undefined') {
  window.ModRapports = ModRapports;
}
