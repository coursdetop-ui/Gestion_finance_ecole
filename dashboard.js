/* ===================== TABLEAU DE BORD ===================== */
const ModTableauDeBord = {
  titre: 'Tableau de bord',
  sous: 'Situation financière de l’établissement en temps réel',

  /* État d'interactivité (conservé d'un rendu à l'autre) */
  _periode: 'annee',        // 'jour' | 'mois' | 'annee' | 'perso'
  _debut: '',
  _fin: '',
  _mois: '',                // mois sélectionné dans le graphique (AAAA-MM)
  _filtreOps: 'toutes',     // 'toutes' | 'recette' | 'depense'
  _nbOps: 7,                // nombre de lignes affichées

  /** Bornes de la période choisie : {debut, fin, libelle}. */
  bornes() {
    const an = App.etat.annee || {};
    const auj = U.todayISO();
    const debutAnnee = String(an.dateDebut || `${App.anneeLibelle().slice(0, 4)}-10-01`).slice(0, 10);
    const finAnnee = String(an.dateFin || `${App.anneeLibelle().slice(5)}-07-31`).slice(0, 10);
    switch (this._periode) {
      case 'jour':
        return { debut: auj, fin: auj, libelle: `Aujourd’hui (${U.fmtDate(auj)})` };
      case 'mois':
        return { debut: auj.slice(0, 8) + '01', fin: auj, libelle: `Mois en cours (${U.moisCourt(auj.slice(0, 7))})` };
      case 'perso':
        return {
          debut: this._debut || debutAnnee,
          fin: this._fin || auj,
          libelle: `${U.fmtDate(this._debut || debutAnnee)} au ${U.fmtDate(this._fin || auj)}`
        };
      default:
        return { debut: debutAnnee, fin: finAnnee, libelle: `Année scolaire ${App.anneeLibelle()}` };
    }
  },

  /** Totaux de la période sélectionnée (opérations validées uniquement). */
  totauxPeriode() {
    const { debut, fin } = this.bornes();
    const e = App.etat;
    const dans = (x) => Calc.estValide(x) && String(x.date).slice(0, 10) >= debut && String(x.date).slice(0, 10) <= fin;
    const recettes = e.recettes.filter(dans);
    const depenses = e.depenses.filter(dans);
    const tr = Calc.totalRecettes(recettes), td = Calc.totalDepenses(depenses);
    return { debut, fin, recettes, depenses, totalRecettes: tr, totalDepenses: td, reste: tr - td };
  },

  /** Bloc « détail du mois » sous le graphique (vide tant qu'aucun mois n'est choisi). */
  detailMoisHTML(evolution) {
    const mois = (evolution || []).find(m => m.mois === this._mois);
    if (!mois) {
      return `<div class="vide petit">👆 Cliquez sur un mois du graphique pour voir le détail
        (recettes, dépenses et reste du mois).</div>`;
    }
    const e = App.etat;
    const duMois = (x) => Calc.estValide(x) && String(x.date).slice(0, 7) === mois.mois;
    const recettes = e.recettes.filter(duMois);
    const depenses = e.depenses.filter(duMois);
    const parCat = Calc.parCategorie(recettes);
    const parNat = Calc.parNature(depenses);
    return `<div class="carte-detail">
      <div class="entete-detail">
        <b>${U.moisCourt(mois.mois)} — ${UI.esc(String(mois.mois).slice(0, 4))}</b>
        <button class="btn btn-petit" id="btn-fermer-mois">✕ Fermer</button>
      </div>
      <div class="grille-kpi" style="grid-template-columns:repeat(3,minmax(0,1fr))">
        ${UI.kpi({ libelle: 'Recettes', valeur: U.fcfa(mois.recettes), sous: `${recettes.length} opération(s)`, couleur: 'vert', icone: '⬆️' })}
        ${UI.kpi({ libelle: 'Dépenses', valeur: U.fcfa(mois.depenses), sous: `${depenses.length} opération(s)`, couleur: 'rouge', icone: '⬇️' })}
        ${UI.kpi({ libelle: 'Reste du mois', valeur: U.fcfa(mois.recettes - mois.depenses), sous: 'Recettes − dépenses', couleur: (mois.recettes - mois.depenses) < 0 ? 'rouge' : 'bleu', icone: '🧮' })}
      </div>
      <div class="grille-2 ecart-haut">
        <div>${UI.barresHorizontales(parCat, { videMsg: 'Aucune recette ce mois-ci.' })}</div>
        <div>${UI.barresHorizontales(parNat, { couleur: 'var(--rouge)', videMsg: 'Aucune dépense ce mois-ci.' })}</div>
      </div>
    </div>`;
  },

  /** Branche les interactions du tableau de bord (période, graphique, raccourcis). */
  brancher(el, evolution) {
    const relancer = () => App.rendre();
    el.querySelectorAll('#segments-periode button').forEach(b => {
      b.onclick = () => {
        this._periode = b.dataset.periode;
        if (this._periode === 'perso') {
          const b2 = this.bornes();
          this._debut = this._debut || b2.debut;
          this._fin = this._fin || b2.fin;
        }
        relancer();
      };
    });
    const bd = el.querySelector('#dash-debut');
    const bf = el.querySelector('#dash-fin');
    if (bd) bd.onchange = () => {
      this._debut = bd.value;
      if (this._fin && this._debut > this._fin) this._fin = this._debut;
      relancer();
    };
    if (bf) bf.onchange = () => {
      this._fin = bf.value;
      if (this._debut && this._fin < this._debut) this._debut = this._fin;
      relancer();
    };

    // Filtre et volume des dernières opérations
    el.querySelectorAll('#filtre-ops button').forEach(b => {
      b.onclick = () => { this._filtreOps = b.dataset.filtre; relancer(); };
    });
    const nb = el.querySelector('#nb-ops');
    if (nb) nb.onchange = () => { this._nbOps = Number(nb.value) || 7; relancer(); };

    // Graphique : clic (ou clavier) sur un mois
    const graphique = el.querySelector('#graphique-mensuel');
    const zone = el.querySelector('#detail-mois');
    if (graphique && zone && evolution) {
      const choisir = (mois) => {
        this._mois = (this._mois === mois) ? '' : mois;   // second clic = fermer
        zone.innerHTML = this.detailMoisHTML(evolution);
        graphique.querySelectorAll('.barre-mois').forEach(r => {
          r.classList.toggle('mois-choisi', r.dataset.mois === this._mois);
        });
        const fermer = UI.$('#btn-fermer-mois');
        if (fermer) fermer.onclick = () => choisir(mois);
        if (this._mois && zone.scrollIntoView) {
          try { zone.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); } catch (e) { /* environnement sans défilement */ }
        }
      };
      graphique.querySelectorAll('.barre-mois, .zone-mois').forEach(r => {
        r.onclick = () => choisir(r.dataset.mois);
        if (r.tagName.toLowerCase() === 'rect') {
          r.onkeydown = (ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); choisir(r.dataset.mois); } };
        }
      });
      graphique.querySelectorAll('.barre-mois').forEach(r => {
        if (r.dataset.mois === this._mois) r.classList.add('mois-choisi');
      });
    }
  },

  /* ---------------- Aides d'animation (1.7.0) ---------------- */
  /** Montant animé (compteur) — la valeur finale reste affichée telle quelle. */
  animMontant(v) {
    return (typeof Anim !== 'undefined') ? Anim.montant(Number(v) || 0, 'fcfa') : U.fcfa(v);
  },

  animNombre(v, format = 'nombre') {
    return (typeof Anim !== 'undefined') ? Anim.montant(Number(v) || 0, format) : (format === 'pourcent' ? `${Math.round(v)} %` : U.nombre(v));
  },

  /** Cercle de progression animé (taux d'encaissement). */
  cercleProgression(taux) {
    const t = Math.max(0, Math.min(100, Math.round(Number(taux) || 0)));
    const r = 52, perimetre = 2 * Math.PI * r;
    const decalage = perimetre * (1 - t / 100);
    const couleur = t >= 100 ? 'var(--vert)' : (t >= 50 ? 'var(--or)' : 'var(--rouge)');
    return `<div class="cercle-progression" role="img" aria-label="Taux d'encaissement : ${t} %">
      <svg viewBox="0 0 120 120" width="118" height="118" aria-hidden="true">
        <circle cx="60" cy="60" r="${r}" fill="none" stroke="#e6ebe8" stroke-width="12"/>
        <circle class="valeur" cx="60" cy="60" r="${r}" fill="none" stroke="${couleur}" stroke-width="12"
          stroke-linecap="round" transform="rotate(-90 60 60)"
          style="--perimetre:${perimetre.toFixed(1)};--decalage:${decalage.toFixed(1)};stroke-dasharray:${perimetre.toFixed(1)};stroke-dashoffset:${decalage.toFixed(1)}"/>
      </svg>
      <div class="centre-texte">
        <span class="pct" data-compteur="${t}" data-format="pourcent">${t} %</span>
        <span class="petit muet">des contributions encaissées</span>
      </div>
    </div>`;
  },

  async render(el) {
    const e = App.etat;
    const t = App.totaux();
    const auj = U.todayISO();
    const recJour = e.recettes.filter(r => Calc.estValide(r) && String(r.date).slice(0, 10) === auj);
    const depJour = e.depenses.filter(d => Calc.estValide(d) && String(d.date).slice(0, 10) === auj);
    const totalRecJour = Calc.totalRecettes(recJour);
    const totalDepJour = Calc.totalDepenses(depJour);
    const nbOperations = e.recettes.filter(Calc.estValide).length + e.depenses.filter(Calc.estValide).length;
    const nbAnnulees = e.recettes.filter(Calc.estAnnulee).length + e.depenses.filter(Calc.estAnnulee).length;

    // Répartitions
    const parClasse = Calc.parClasse(e.recettes, e.classes);
    const parNature = Calc.parNature(e.depenses);
    const parCategorie = Calc.parCategorie(e.recettes);

    // Évolution mensuelle sur l'année scolaire (jusqu'au mois courant)
    const an = e.annee || {};
    const debutAnnee = (an.dateDebut || `${App.anneeLibelle().slice(0, 4)}-10-01`).slice(0, 7);
    const finAnnee = (an.dateFin || `${App.anneeLibelle().slice(5)}-07-31`).slice(0, 7);
    // Toute l'année scolaire est affichée : les mois à venir restent à zéro,
    // ce qui donne une vision complète de la période de référence.
    const evolution = Calc.evolutionMensuelle(e.recettes, e.depenses, t.soldeInitial, debutAnnee, finAnnee);

    // Dernières opérations (filtrables depuis le tableau de bord)
    const opsToutes = Calc.ecrituresCaisse(e.recettes, e.depenses, t.soldeInitial);
    const opsFiltrees = opsToutes
      .filter(o => this._filtreOps === 'toutes' || o.nature === this._filtreOps)
      .slice(-Number(this._nbOps || 7))
      .reverse();

    // Inscriptions
    const syntheses = e.classes.map(c => Calc.syntheseClasse(c, e.eleves, e.paiements));
    const attendu = syntheses.reduce((s, x) => s + x.attendu, 0);
    const encaisse = syntheses.reduce((s, x) => s + x.encaisse, 0);
    const reste = syntheses.reduce((s, x) => s + x.reste, 0);
    const effectif = syntheses.reduce((s, x) => s + x.effectif, 0);
    const taux = attendu > 0 ? Math.round(encaisse / attendu * 100) : 0;
    // Élèves ayant effectivement payé / restant à payer (pour les statistiques animées)
    const ontPaye = e.eleves.filter(x => x.actif !== false &&
      Calc.encaisseEleve(e.paiements, x.id) > 0).length;
    const restentAPayer = e.eleves.filter(x => x.actif !== false &&
      Calc.resteEleve(x, e.paiements, (e.classes.find(c => c.id === x.classeId) || {}).montantUnitaire || 0) > 0).length;

    // Alertes
    const alertes = [];
    if (!e.etablissement.nom || e.etablissement.nom === 'École élémentaire') {
      alertes.push({ type: 'attention', ico: '🏫', txt: 'Renseignez les informations de votre établissement (nom, inspection, directeur).', lien: '#/etablissement', action: 'Configurer' });
    }
    if (e.classes.every(c => !Number(c.montantUnitaire))) {
      alertes.push({ type: 'attention', ico: '💰', txt: 'Aucun tarif de contribution n’est configuré pour les classes.', lien: '#/classes', action: 'Définir les tarifs' });
    }
    if (t.solde < 0) {
      alertes.push({ type: 'danger', ico: '⚠️', txt: 'Le solde disponible est négatif : les dépenses dépassent les fonds disponibles.', lien: '#/journal', action: 'Voir le journal' });
    }
    const derniere = e.parametres.derniereSauvegarde;
    const jours = Number(e.parametres.rappelSauvegardeJours || 0);
    if (jours > 0 && (!derniere || (Date.now() - new Date(derniere).getTime()) / 86400000 >= jours)) {
      alertes.push({
        type: 'info', ico: '💾',
        txt: derniere ? `Dernière sauvegarde le ${U.fmtDateHeure(derniere)} : pensez à exporter une nouvelle sauvegarde.` : 'Aucune sauvegarde n’a encore été effectuée. Exportez vos données dès maintenant.',
        lien: '#/sauvegarde', action: 'Sauvegarder'
      });
    }
    if (nbAnnulees > 0) {
      alertes.push({ type: 'info', ico: '🔁', txt: `${nbAnnulees} opération(s) annulée(s) — exclues des totaux mais conservées dans l’historique.`, lien: '#/journal', action: 'Voir' });
    }

    // Période sélectionnée (interactivité) : les KPI de flux s'y adaptent
    const per = this.totauxPeriode();
    const bornes = this.bornes();

    el.innerHTML = UI.entetePage('Tableau de bord',
      `${U.esc(e.etablissement.nom || 'Établissement non configuré')} · Année ${App.anneeLibelle()}`,
      `<button class="btn" onclick="location.hash='#/rapports'">📄 Rapports</button>
       <button class="btn btn-primaire" onclick="location.hash='#/inscriptions'">➕ Encaisser</button>`)
      + alertes.map(a => `<div class="bandeau ${a.type} ecart-bas"><span class="ico">${a.ico}</span><div style="flex:1">${a.txt}</div><a class="btn btn-petit" href="${a.lien}">${a.action}</a></div>`).join('')
      + `<div class="carte ecart-bas"><div class="carte-corps barre-periode">
          <div class="segments" id="segments-periode" role="group" aria-label="Période du tableau de bord">
            <button data-periode="annee" aria-pressed="${this._periode === 'annee'}">Année scolaire</button>
            <button data-periode="mois" aria-pressed="${this._periode === 'mois'}">Ce mois</button>
            <button data-periode="jour" aria-pressed="${this._periode === 'jour'}">Aujourd’hui</button>
            <button data-periode="perso" aria-pressed="${this._periode === 'perso'}">Période libre</button>
          </div>
          <span class="muet petit" id="libelle-periode">${UI.esc(bornes.libelle)}</span>
          ${this._periode === 'perso' ? `<span class="champs-periode">
            <input type="date" id="dash-debut" value="${bornes.debut}" aria-label="Début">
            <span class="muet">→</span>
            <input type="date" id="dash-fin" value="${bornes.fin}" aria-label="Fin">
          </span>` : ''}
        </div></div>
      <div class="grille-kpi">
        ${UI.kpi({ libelle: 'Solde disponible', valeur: `<span class="${t.solde < 0 ? 'neg' : ''}">${this.animMontant(t.solde)}</span>`, sous: 'Solde initial + recettes − dépenses', icone: '💵', couleur: 'or', lien: '#/journal', titre: 'Voir le journal de caisse' })}
        ${UI.kpi({ libelle: `Recettes · ${bornes.libelle}`, valeur: this.animMontant(per.totalRecettes), sous: `${per.recettes.length} recette(s) validée(s)`, icone: '⬆️', couleur: 'vert', lien: '#/recettes', titre: 'Voir les recettes' })}
        ${UI.kpi({ libelle: `Dépenses · ${bornes.libelle}`, valeur: this.animMontant(per.totalDepenses), sous: `${per.depenses.length} dépense(s) validée(s)`, icone: '⬇️', couleur: 'rouge', lien: '#/depenses', titre: 'Voir les dépenses' })}
        ${UI.kpi({ libelle: `Reste · ${bornes.libelle}`, valeur: `<span class="${per.reste < 0 ? 'neg' : ''}">${this.animMontant(per.reste)}</span>`, sous: 'Recettes − dépenses de la période', icone: '🧮', couleur: per.reste < 0 ? 'rouge' : 'bleu', lien: '#/rapports', titre: 'Ouvrir les rapports' })}
      </div>
      <div class="grille-kpi ecart-haut">
        ${UI.kpi({ libelle: 'Recettes du jour', valeur: this.animMontant(totalRecJour), sous: U.fmtDate(auj) + ` · ${recJour.length} op.`, icone: '📈', couleur: 'vert', lien: '#/journal', titre: 'Journal de caisse du jour' })}
        ${UI.kpi({ libelle: 'Dépenses du jour', valeur: this.animMontant(totalDepJour), sous: U.fmtDate(auj) + ` · ${depJour.length} op.`, icone: '📉', couleur: 'rouge', lien: '#/depenses', titre: 'Dépenses et factures' })}
        ${UI.kpi({ libelle: 'Opérations enregistrées', valeur: this.animNombre(nbOperations), sous: nbAnnulees ? `${nbAnnulees} annulée(s) non comptée(s)` : 'Toutes validées', icone: '🧾', couleur: 'bleu', lien: '#/journal', titre: 'Journal des modifications' })}
        ${UI.kpi({
      libelle: 'Recouvrement inscriptions',
      valeur: this.animNombre(taux, 'pourcent'),
      sous: `${U.fcfa(encaisse)} sur ${U.fcfa(attendu)}`,
      icone: '🎓', couleur: 'or',
      lien: '#/inscriptions?statut=reste', titre: 'Voir les restes à percevoir'
    })}
      </div>

      <div class="grille-2 ecart-haut">
        <div class="carte">
          <div class="carte-titre"><h2>🎯 Objectif d’encaissement</h2>
            <div class="outils"><span class="petit muet">50 % · 75 % · 100 %</span></div></div>
          <div class="carte-corps">
            ${Anim.objectifHTML(taux, { encaisse, attendu })}
            <div class="grille-kpi ecart-haut" style="grid-template-columns:1fr 1fr">
              ${UI.kpi({ libelle: 'Élèves ayant payé', valeur: this.animNombre(ontPaye), sous: `sur ${effectif} inscrit(s)`, couleur: 'vert', icone: '✅', lien: '#/inscriptions', titre: 'Voir les encaissements' })}
              ${UI.kpi({ libelle: 'Restant à payer', valeur: this.animNombre(restentAPayer), sous: `${U.fcfa(reste)} à percevoir`, couleur: 'rouge', icone: '⏳', lien: '#/inscriptions?statut=reste', titre: 'Voir les restes à percevoir' })}
            </div>
          </div>
        </div>
        <div class="carte">
          <div class="carte-titre"><h2>📈 Taux d’encaissement</h2></div>
          <div class="carte-corps">
            ${this.cercleProgression(taux)}
            <div class="sep"></div>
            <dl class="definitions">
              <dt>Total encaissé</dt><dd>${this.animMontant(encaisse)}</dd>
              <dt>Total attendu</dt><dd>${this.animMontant(attendu)}</dd>
              <dt>Reste à percevoir</dt><dd>${this.animMontant(reste)}</dd>
              <dt>Solde disponible</dt><dd><b>${this.animMontant(t.solde)}</b></dd>
            </dl>
          </div>
        </div>
      </div>

      <div class="grille-2 ecart-haut">
        <div class="carte">
          <div class="carte-titre"><h2>📊 Évolution mensuelle des recettes et dépenses</h2>
            <div class="outils"><span class="petit muet" id="evolution-total">${U.fcfa(evolution.reduce((a, m) => a + m.recettes, 0))} de recettes · ${U.fcfa(evolution.reduce((a, m) => a + m.depenses, 0))} de dépenses</span></div>
          </div>
          <div class="carte-corps">
            <div id="graphique-mensuel">${UI.graphiqueMensuel(evolution)}</div>
            <div id="detail-mois" class="detail-mois">${this.detailMoisHTML(evolution)}</div>
          </div>
        </div>
        <div class="carte">
          <div class="carte-titre"><h2>🎓 Situation des inscriptions</h2>
            <div class="outils"><a class="btn btn-petit" href="#/inscriptions">Gérer</a></div>
          </div>
          <div class="carte-corps">
            <div class="grille-kpi" style="grid-template-columns:1fr 1fr">
              ${UI.kpi({ libelle: 'Effectif inscrit', valeur: U.nombre(effectif), sous: `${e.classes.length} classes` })}
              ${UI.kpi({ libelle: 'Reste à percevoir', valeur: U.fcfa(reste), sous: 'Contributions non encaissées', couleur: 'rouge' })}
            </div>
            <div class="ecart-haut" id="classes-dashboard">
              ${syntheses.length ? syntheses.slice().sort((a, b) => String(a.nom).localeCompare(String(b.nom), 'fr', { numeric: true }))
        .map(s => `<a class="ligne-classe" href="#/classes?classe=${s.id}" title="Ouvrir la fiche de la classe ${UI.esc(s.nom)}">
                  <div class="haut"><b>${UI.esc(s.nom)}</b><span>${U.fcfa(s.encaisse)} / ${U.fcfa(s.attendu)} · ${s.taux} %</span></div>
                  <div class="jauge"><i style="width:${Math.max(2, s.taux)}%;background:${s.taux >= 100 ? 'var(--vert)' : (s.taux >= 50 ? 'var(--or)' : 'var(--rouge)')}"></i></div>
                  <div class="petit muet">${U.nombre(s.effectif)} élève(s) · reste ${U.fcfa(s.reste)}</div>
                </a>`).join('') : '<div class="vide petit">Aucune classe configurée.</div>'}
            </div>
          </div>
        </div>
      </div>

      <div class="grille-2 ecart-haut">
        <div class="carte">
          <div class="carte-titre"><h2>👦 Répartition des recettes par classe</h2></div>
          <div class="carte-corps">${UI.barresHorizontales(parClasse, { videMsg: 'Aucune recette rattachée à une classe pour le moment.' })}</div>
        </div>
        <div class="carte">
          <div class="carte-titre"><h2>🧮 Répartition des dépenses par nature</h2></div>
          <div class="carte-corps">${UI.barresHorizontales(parNature, { couleur: 'var(--rouge)', videMsg: 'Aucune dépense enregistrée.' })}</div>
        </div>
      </div>

      <div class="grille-2 ecart-haut">
        <div class="carte">
          <div class="carte-titre"><h2>💰 Recettes par catégorie</h2></div>
          <div class="carte-corps">${UI.barresHorizontales(parCategorie, { couleur: 'var(--bleu)', videMsg: 'Aucune recette enregistrée.' })}</div>
        </div>
        <div class="carte">
          <div class="carte-titre"><h2>🕘 Dernières opérations</h2>
            <div class="outils">
              <div class="segments" id="filtre-ops" role="group" aria-label="Filtrer les opérations">
                <button data-filtre="toutes" aria-pressed="${this._filtreOps === 'toutes'}">Toutes</button>
                <button data-filtre="recette" aria-pressed="${this._filtreOps === 'recette'}">Recettes</button>
                <button data-filtre="depense" aria-pressed="${this._filtreOps === 'depense'}">Dépenses</button>
              </div>
              <select id="nb-ops" aria-label="Nombre d'opérations affichées" style="max-width:120px">
                ${[7, 15, 30].map(n => `<option value="${n}" ${Number(this._nbOps) === n ? 'selected' : ''}>${n} dernières</option>`).join('')}
              </select>
              <a class="btn btn-petit" href="#/journal">Journal de caisse</a>
            </div>
          </div>
          <div class="carte-corps serre">
            ${UI.tableau({
      compacte: true,
      videMsg: this._filtreOps === 'toutes' ? 'Aucune opération pour cette année scolaire.'
        : `Aucune ${this._filtreOps === 'recette' ? 'recette' : 'dépense'} enregistrée pour cette année scolaire.`,
      colonnes: [
        { libelle: 'Date', format: l => U.fmtDate(l.date) },
        { libelle: 'Pièce', format: l => `<span class="mono petit">${UI.esc(l.numero)}</span>` },
        {
          libelle: 'Libellé', format: l => (l.nature === 'recette'
            ? `<span class="recette-texte">↗</span> ${UI.esc(l.libelle || l.categorie)}`
            : `<span class="depense-texte">↘</span> ${UI.esc(l.libelle || 'Dépense')}`)
        },
        { libelle: 'Montant', classe: 'num', format: l => l.nature === 'recette' ? UI.cellRecette(l.recette) : UI.cellDepense(l.depense) }
      ],
      lignes: opsFiltrees
    })}
          </div>
        </div>
      </div>

      <div class="carte ecart-haut">
        <div class="carte-titre"><h3>Raccourcis</h3></div>
        <div class="carte-corps">
          <div class="barre-boutons">
            <a class="btn btn-primaire" href="#/inscriptions">🧾 Encaisser une inscription</a>
            <a class="btn" href="#/recettes">💰 Autre recette</a>
            <a class="btn" href="#/depenses">🧮 Nouvelle dépense</a>
            <a class="btn" href="#/journal">📒 Journal de caisse</a>
            <a class="btn" href="#/sauvegarde">💾 Sauvegarde</a>
            <a class="btn" href="#/parametres">⚙️ Paramètres</a>
          </div>
          <p class="petit muet ecart-haut" style="margin-bottom:0">
            Formule appliquée : <b>solde disponible = solde initial + total des recettes − total des dépenses</b>.
            Les opérations annulées sont exclues des totaux ; leur historique reste consultable dans le journal.
          </p>
        </div>
      </div>`;

    this._evolution = evolution;
    this.brancher(el, evolution);
    this.animer(el, taux);
  },

  /**
   * Animations du tableau de bord (1.7.0) : fond discret, compteurs,
   * jauges, barres et courbe, puis célébration d'un palier d'encaissement.
   */
  async animer(el, taux) {
    if (typeof Anim === 'undefined') return;
    Anim.appliquer();
    if (Anim.anime()) {
      el.classList.add('avec-fond');
      window.__animFondHote = el;
      Anim.fond(el);
      Anim.ecran(el);
    }
    // Palier d'objectif (une seule fois par année scolaire)
    try { await Anim.objectif(taux, App.anneeLibelle()); } catch (e) { /* jamais bloquant */ }
  }
};

/* Export global (accès depuis la console, les tests et les documents) */
if (typeof window !== 'undefined') {
  window.ModTableauDeBord = ModTableauDeBord;
}
