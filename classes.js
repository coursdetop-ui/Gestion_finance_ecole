/* ===================== CLASSES ET ÉLÈVES ===================== */
const ModClasses = {
  titre: 'Classes et élèves',
  sous: 'Effectifs, tarifs de contribution et fiches par classe',
  _classeId: null,

  elevesActifs(classeId) {
    return App.etat.eleves.filter(e => e.classeId === classeId && e.actif !== false)
      .sort((a, b) => (Number(a.numeroOrdre) || 999) - (Number(b.numeroOrdre) || 999) || String(a.nom).localeCompare(String(b.nom)));
  },

  async render(el) {
    if (!Auth.peut('ecriture')) {
      // Les lecteurs accèdent uniquement à la consultation
    }
    const classes = App.etat.classes;
    const syntheses = classes.map(c => Calc.syntheseClasse(c, App.etat.eleves.filter(e => e.actif !== false), App.etat.paiements));
    const tot = syntheses.reduce((a, s) => ({
      effectif: a.effectif + s.effectif, attendu: a.attendu + s.attendu,
      encaisse: a.encaisse + s.encaisse, reste: a.reste + s.reste
    }), { effectif: 0, attendu: 0, encaisse: 0, reste: 0 });

    const peutEcrire = Auth.peut('ecriture');
    el.innerHTML = UI.entetePage('Classes et élèves',
      `Année scolaire ${App.anneeLibelle()} · ${classes.length} classe(s) · ${tot.effectif} élève(s) inscrit(s)`,
      `${peutEcrire ? `<button class="btn btn-primaire" id="btn-nouvelle-classe">➕ Nouvelle classe</button>` : ''}
       ${peutEcrire ? `<button class="btn" id="btn-importer-eleves-classes">📥 Importer des élèves (Excel)</button>` : ''}
       <button class="btn" id="btn-export-classes">📊 Exporter l’état des classes</button>`)
      + `<div class="grille-kpi">
        ${UI.kpi({ libelle: 'Effectif total', valeur: U.nombre(tot.effectif), sous: `${classes.length} classes (CI → CM2)`, icone: '👦' })}
        ${UI.kpi({ libelle: 'Montant attendu', valeur: U.fcfa(tot.attendu), sous: 'Contributions théoriques', icone: '🎯', couleur: 'bleu' })}
        ${UI.kpi({ libelle: 'Montant encaissé', valeur: U.fcfa(tot.encaisse), sous: `${tot.attendu ? Math.round(tot.encaisse / tot.attendu * 100) : 0} % du montant attendu`, icone: '✅', couleur: 'vert' })}
        ${UI.kpi({ libelle: 'Reste à percevoir', valeur: U.fcfa(tot.reste), sous: 'Contributions non encaissées', icone: '⏳', couleur: 'rouge' })}
      </div>
      <div class="carte ecart-haut">
        <div class="carte-titre"><h2>Classes de l’année ${App.anneeLibelle()}</h2>
          <div class="outils"><small class="muet">Les tarifs sont librement configurables</small></div>
        </div>
        <div class="carte-corps serre">
          ${UI.tableau({
      videMsg: 'Aucune classe. Créez vos classes CI → CM2.',
      colonnes: [
        { libelle: 'Classe', format: c => `<b>${UI.esc(c.nom)}</b> ${c.active === false ? '<span class="puce puce-gris">Inactive</span>' : ''}` },
        { libelle: 'Effectif', classe: 'num', format: c => { const s = syntheses.find(x => x.classeId === c.id); return U.nombre(s.effectif); } },
        { libelle: 'Montant unitaire', classe: 'num', format: c => U.fcfa(c.montantUnitaire) },
        { libelle: 'Montant attendu', classe: 'num', format: c => U.fcfa((syntheses.find(x => x.classeId === c.id) || {}).attendu) },
        { libelle: 'Encaissé', classe: 'num', format: c => `<span class="recette-texte">${U.fcfa((syntheses.find(x => x.classeId === c.id) || {}).encaisse)}</span>` },
        { libelle: 'Reste', classe: 'num', format: c => `<span class="depense-texte">${U.fcfa((syntheses.find(x => x.classeId === c.id) || {}).reste)}</span>` },
        {
          libelle: 'Taux', format: c => {
            const s = syntheses.find(x => x.classeId === c.id) || { taux: 0 };
            return `<div class="jauge ${s.taux >= 100 ? '' : (s.taux >= 50 ? 'or' : 'rouge')}" style="width:90px"><i style="width:${s.taux}%"></i></div><small class="muet">${s.taux} %</small>`;
          }
        },
        {
          libelle: '', classe: 'actions-cell', format: c => `
            <button class="btn btn-petit" data-ouvrir="${c.id}">Ouvrir la fiche</button>
            ${peutEcrire ? `<button class="btn btn-petit btn-ico" data-tarif="${c.id}" title="Modifier la classe">✏️</button>` : ''}`
        }
      ],
      lignes: classes,
      pied: `<tr><td>TOTAL</td><td class="num">${U.nombre(tot.effectif)}</td><td></td>
             <td class="num">${U.fcfa(tot.attendu)}</td><td class="num recette-texte">${U.fcfa(tot.encaisse)}</td>
             <td class="num depense-texte">${U.fcfa(tot.reste)}</td><td colspan="2"></td></tr>`
    })}
        </div>
      </div>
      <div id="fiche-classe"></div>`;

    el.querySelectorAll('[data-ouvrir]').forEach(b => b.onclick = () => { this._classeId = b.dataset.ouvrir; this.afficherFiche(el); });
    el.querySelectorAll('[data-tarif]').forEach(b => b.onclick = () => this.formClasse(b.dataset.tarif));
    const bn = UI.$('#btn-nouvelle-classe');
    if (bn) bn.onclick = () => this.formClasse(null);
    UI.$('#btn-export-classes').onclick = () => this.exporterClasses(syntheses);
    const bimp = UI.$('#btn-importer-eleves-classes');
    if (bimp) bimp.onclick = () => ImportEleves.ouvrir();

    // Lien direct depuis le tableau de bord : #/classes?classe=ID
    const paramsLien = new URLSearchParams(location.hash.split('?')[1] || '');
    if (paramsLien.get('classe') && App.etat.classes.some(c => c.id === paramsLien.get('classe'))) {
      this._classeId = paramsLien.get('classe');
      history.replaceState(null, '', '#/classes');
    }
    if (this._classeId) this.afficherFiche(el);
  },

  /* ---------------- Fiche détaillée d'une classe ---------------- */
  afficherFiche(el) {
    const c = App.etat.classes.find(x => x.id === this._classeId);
    const zone = UI.$('#fiche-classe');
    if (!c || !zone) return;
    const tousEleves = this.elevesActifs(c.id);
    // Masquage des élèves qui n'ont plus rien à payer (soldés ou exonérés)
    if (this._masquerSoldes === undefined) {
      this._masquerSoldes = !!(App.etat.parametres && App.etat.parametres.masquerElevesSoldes);
    }
    const eleves = this._masquerSoldes
      ? tousEleves.filter(e => Calc.resteEleve(e, App.etat.paiements, c.montantUnitaire) > 0)
      : tousEleves;
    const synthese = Calc.syntheseClasse(c, App.etat.eleves.filter(e => e.actif !== false), App.etat.paiements);
    const paiements = App.etat.paiements.filter(p => p.classeId === c.id && Calc.estValide(p))
      .sort((a, b) => String(b.date).localeCompare(String(a.date)));
    const peutEcrire = Auth.peut('ecriture');

    zone.innerHTML = `<div class="carte ecart-haut">
      <div class="carte-titre">
        <h2>📋 Fiche de la classe ${UI.esc(c.nom)}</h2>
        <div class="outils">
          ${peutEcrire ? `<button class="btn btn-petit btn-primaire" id="btn-nouvel-eleve">➕ Élève</button>` : ''}
          <button class="btn btn-petit" id="btn-export-classe">📄 Exporter la fiche (PDF)</button>
          <label class="case" title="N’afficher que les élèves qui doivent encore payer">
            <input type="checkbox" id="c-masquer-soldes" ${this._masquerSoldes ? 'checked' : ''}> 🙈 Masquer les élèves encaissés</label>
          <button class="btn btn-petit" id="btn-fermer-fiche">✕ Fermer</button>
        </div>
      </div>
      <div class="carte-corps">
        <div class="grille-kpi">
          ${UI.kpi({ libelle: 'Année scolaire', valeur: App.anneeLibelle(), sous: 'Année active' })}
          ${UI.kpi({ libelle: 'Effectif inscrit', valeur: U.nombre(synthese.effectif), sous: `${synthese.exoneres} exonéré(s) · ${synthese.soldees} soldé(s)`, couleur: 'bleu' })}
          ${UI.kpi({ libelle: 'Montant unitaire', valeur: U.fcfa(c.montantUnitaire), sous: 'Tarif configurable', couleur: 'or' })}
          ${UI.kpi({ libelle: 'Montant attendu', valeur: U.fcfa(synthese.attendu), sous: 'Effectif non exonéré × tarif' })}
        </div>
        <div class="grille-kpi ecart-haut">
          ${UI.kpi({ libelle: 'Encaissé', valeur: U.fcfa(synthese.encaisse), sous: `${synthese.taux} % du montant attendu`, couleur: 'vert' })}
          ${UI.kpi({ libelle: 'Reste à percevoir', valeur: U.fcfa(synthese.reste), sous: 'Attendu − encaissé', couleur: 'rouge' })}
        </div>

        <h3 class="ecart-haut">Élèves ${this._masquerSoldes ? 'à encaisser' : 'de la classe'} (${eleves.length}${this._masquerSoldes ? ` sur ${tousEleves.length}` : ''})</h3>
        ${UI.tableau({
      videMsg: this._masquerSoldes
        ? 'Aucun élève en attente de paiement dans cette classe : tous sont soldés. Décochez « Masquer les élèves encaissés » pour les revoir.'
        : 'Aucun élève enregistré dans cette classe. Utilisez « ➕ Élève ».',
      colonnes: [
        { libelle: 'N°', classe: 'num', format: e => e.numeroOrdre || '—' },
        {
          libelle: 'Prénom et nom', format: e => `<b>${UI.esc(e.prenom)} ${UI.esc(e.nom)}</b>
            ${e.exonere ? '<span class="puce puce-or">Exonéré</span>' : ''}
            ${e.actif === false ? '<span class="puce puce-gris">Retiré</span>' : ''}
            ${e.observation ? `<div class="petit muet">${UI.esc(e.observation)}</div>` : ''}`
        },
        { libelle: 'Attendu', classe: 'num', format: e => U.fcfa(Calc.attenduEleve(e, c.montantUnitaire)) },
        { libelle: 'Payé', classe: 'num', format: e => `<span class="recette-texte">${U.fcfa(Calc.encaisseEleve(App.etat.paiements, e.id))}</span>` },
        { libelle: 'Reste', classe: 'num', format: e => `<span class="depense-texte">${U.fcfa(Calc.resteEleve(e, App.etat.paiements, c.montantUnitaire))}</span>` },
        {
          libelle: 'Statut', format: e => {
            const att = Calc.attenduEleve(e, c.montantUnitaire);
            const enc = Calc.encaisseEleve(App.etat.paiements, e.id);
            if (att === 0) return '<span class="puce puce-or">Exonéré</span>';
            if (enc >= att) return '<span class="puce puce-vert">Soldé</span>';
            if (enc > 0) return '<span class="puce puce-bleu">Partiel</span>';
            return '<span class="puce puce-rouge">Impayé</span>';
          }
        },
        {
          libelle: 'Actions', classe: 'actions-cell', format: e => `
            ${Auth.peut('ecriture') ? `<a class="btn btn-petit" href="#/inscriptions?eleve=${e.id}">💵 Encaisser</a>` : ''}
            ${Auth.peut('ecriture') ? `<button class="btn btn-petit btn-ico" data-edit-eleve="${e.id}" title="Modifier">✏️</button>` : ''}
            ${Auth.peut('ecriture') ? `<button class="btn btn-petit btn-ico" data-deplacer-eleve="${e.id}" title="Changer de classe">🔀</button>` : ''}
            ${Auth.peut('ecriture') ? `<button class="btn btn-petit btn-ico btn-danger-doux" data-del-eleve="${e.id}" title="Retirer l’élève">🗑️</button>` : ''}`
        }
      ],
      lignes: eleves,
      pied: `<tr><td colspan="2">TOTAL CLASSE ${UI.esc(c.nom)}</td>
             <td class="num">${U.fcfa(synthese.attendu)}</td>
             <td class="num recette-texte">${U.fcfa(synthese.encaisse)}</td>
             <td class="num depense-texte">${U.fcfa(synthese.reste)}</td><td colspan="2"></td></tr>`
    })}

        <h3 class="ecart-haut">Paiements enregistrés (${paiements.length})</h3>
        ${UI.tableau({
      compacte: true,
      videMsg: 'Aucun paiement validé pour cette classe.',
      colonnes: [
        { libelle: 'Date', format: p => U.fmtDate(p.date) },
        { libelle: 'N° reçu', format: p => `<span class="mono petit">${UI.esc(p.numeroRecu)}</span>` },
        { libelle: 'Élève', format: p => { const e = App.etat.eleves.find(x => x.id === p.eleveId); return e ? UI.esc(e.prenom + ' ' + e.nom) : '—'; } },
        { libelle: 'Montant', classe: 'num', format: p => `<span class="recette-texte">${U.fcfa(p.montant)}</span>` },
        { libelle: 'Mode', format: p => UI.esc(p.mode || 'Espèces') },
        { libelle: 'Saisi par', format: p => UI.esc(p.creePar || '—') },
        { libelle: '', classe: 'actions-cell', format: p => `<button class="btn btn-petit btn-ico" data-recu="${p.id}" title="Reçu PDF">🖨️</button>` }
      ],
      lignes: paiements
    })}`;

    const z = UI.$('#fiche-classe');
    // Transition rapide entre les fiches de classe (1.7.0) : le sens du
    // glissement suit l'ordre CI → CP → CE1 → CE2 → CM1 → CM2, ce qui rend
    // immédiatement visible que les données affichées ont changé.
    if (typeof Anim !== 'undefined') {
      const ordre = (typeof CLASSES_DEFAUT !== 'undefined')
        ? CLASSES_DEFAUT : ['CI', 'CP', 'CE1', 'CE2', 'CM1', 'CM2'];
      const sens = Anim.sensNavigation(this._derniereClasse || '', c.nom, ordre);
      Anim.transition(z, sens === 'fondu' ? 'zoom' : sens);
      this._derniereClasse = c.nom;
      Anim.ecran(z);
    }
    z.querySelectorAll('[data-edit-eleve]').forEach(b => b.onclick = () => this.formEleve(c.id, b.dataset.editEleve));
    z.querySelectorAll('[data-deplacer-eleve]').forEach(b => b.onclick = () => this.formEleve(c.id, b.dataset.deplacerEleve));
    z.querySelectorAll('[data-del-eleve]').forEach(b => b.onclick = () => this.retirerEleve(b.dataset.delEleve));
    z.querySelectorAll('[data-recu]').forEach(b => b.onclick = () => {
      const p = App.etat.paiements.find(x => x.id === b.dataset.recu);
      const el2 = App.etat.eleves.find(x => x.id === p.eleveId);
      Export.recuPDF(p, el2, c);
    });
    const be = UI.$('#btn-nouvel-eleve');
    if (be) be.onclick = () => this.formEleve(c.id, null);
    UI.$('#btn-fermer-fiche').onclick = () => { this._classeId = null; zone.innerHTML = ''; };
    UI.$('#btn-export-classe').onclick = () => this.exporterFicheClasse(c, tousEleves, synthese, paiements);
    const bm = UI.$('#c-masquer-soldes');
    if (bm) bm.onchange = async (ev) => {
      this._masquerSoldes = ev.target.checked;
      await App.enregistrerPreference('masquerElevesSoldes', ev.target.checked);
      ModInscriptions.filtre = null;            // l'écran Inscriptions reprend la préférence
      this.render(UI.$('#vue'));
    };
    z.scrollIntoView({ behavior: 'smooth', block: 'start' });
  },

  /* ---------------- Formulaires ---------------- */
  formClasse(id) {
    if (!Auth.peut('parametres') && !Auth.peut('ecriture')) return UI.toast('Action non autorisée pour votre rôle.', 'erreur');
    const c = id ? App.etat.classes.find(x => x.id === id) : null;
    const m = UI.modale({
      titre: c ? `✏️ Modifier la classe ${UI.esc(c.nom)}` : '➕ Nouvelle classe',
      taille: 'etroite',
      corps: `<div class="formulaire" style="grid-template-columns:1fr">
        <div class="champ"><label>Nom de la classe <span class="req">*</span></label>
          <input id="f-nom" value="${UI.esc(c ? c.nom : '')}" placeholder="ex. CE1" maxlength="30"></div>
        <div class="champ"><label>Montant unitaire de la contribution (FCFA)</label>
          <input id="f-montant" type="number" min="0" step="1" value="${c ? c.montantUnitaire : 0}">
          <small class="aide">Tarif librement fixé par l’école. Il sert de valeur par défaut pour chaque élève.</small></div>
        <label class="case"><input type="checkbox" id="f-active" ${!c || c.active !== false ? 'checked' : ''}> Classe active (visible dans les formulaires)</label>
        ${!c ? `<div class="champ"><label>Créer automatiquement les 6 classes officielles</label>
          <button class="btn" id="f-six" type="button">CI, CP, CE1, CE2, CM1, CM2</button></div>` : ''}
      </div>`,
      pied: `<button class="btn" data-fermer>Annuler</button><button class="btn btn-primaire" id="f-enregistrer">Enregistrer</button>`
    });
    if (!c) {
      UI.$('#f-six').onclick = async () => {
        let n = 0;
        for (const nom of CLASSES_DEFAUT) {
          if (App.etat.classes.some(x => x.nom.toLowerCase() === nom.toLowerCase())) continue;
          await DB.ecrire('classes', { id: U.uid('cls'), nom, anneeId: App.etat.annee.id, anneeLibelle: App.anneeLibelle(), montantUnitaire: 0, active: true, creeLe: U.nowISO() });
          n++;
        }
        await App.recharger();
        UI.fermerModale();
        UI.toast(`${n} classe(s) créée(s).`, 'succes');
        App.rendre();
      };
    }
    UI.$('#f-enregistrer').onclick = async () => {
      const nom = UI.$('#f-nom').value.trim();
      if (!nom) return UI.toast('Le nom de la classe est obligatoire.', 'erreur');
      const doublon = App.etat.classes.find(x => x.nom.toLowerCase() === nom.toLowerCase() && (!c || x.id !== c.id));
      if (doublon) return UI.toast('Une classe porte déjà ce nom.', 'erreur');
      const obj = c ? { ...c } : { id: U.uid('cls'), anneeId: App.etat.annee.id, anneeLibelle: App.anneeLibelle(), creeLe: U.nowISO() };
      obj.nom = nom;
      obj.montantUnitaire = U.toMontant(UI.$('#f-montant').value);
      obj.active = UI.$('#f-active').checked;
      await DB.ecrire('classes', obj);
      await DB.log(c ? 'modification_classe' : 'creation_classe', 'classe', obj.id, { nom, montantUnitaire: obj.montantUnitaire });
      await App.recharger();
      UI.fermerModale();
      UI.toast(c ? 'Classe mise à jour.' : 'Classe créée.', 'succes');
      App.rendre();
    };
  },

  formEleve(classeId, eleveId) {
    const classe = App.etat.classes.find(c => c.id === classeId) || App.etat.classes[0];
    const eleve = eleveId ? App.etat.eleves.find(e => e.id === eleveId) : null;
    // La classe de l'élève existant prime (il a pu être déplacé depuis une autre fiche)
    const classeActuelle = eleve ? (App.etat.classes.find(c => c.id === eleve.classeId) || classe) : classe;
    const suivant = this.elevesActifs(classeActuelle.id).length + 1;
    const optionsClasses = App.etat.classes
      .slice()
      .sort((a, b) => String(a.nom).localeCompare(String(b.nom), 'fr', { numeric: true }))
      .map(c => `<option value="${c.id}" ${c.id === classeActuelle.id ? 'selected' : ''}>${UI.esc(c.nom)} — ${U.fcfa(c.montantUnitaire)} (${App.etat.eleves.filter(e => e.classeId === c.id && e.actif !== false).length} élève(s))</option>`)
      .join('');
    const m = UI.modale({
      titre: eleve ? '✏️ Modifier l’élève' : `➕ Nouvel élève — ${UI.esc(classe.nom)}`,
      corps: `<div class="formulaire">
        <div class="champ"><label>Numéro d’ordre</label><input id="f-num" type="number" min="1" step="1" value="${eleve ? eleve.numeroOrdre || '' : suivant}"></div>
        <div class="champ"><label>Classe <span class="req">*</span></label>
          <select id="f-classe">${optionsClasses}</select>
          <small class="aide">Choisissez dans la liste : aucune faute de frappe possible.</small></div>
        <div class="champ large" id="f-classe-info"></div>
        <div class="champ"><label>Prénom <span class="req">*</span></label><input id="f-prenom" value="${UI.esc(eleve ? eleve.prenom : '')}" maxlength="60"></div>
        <div class="champ"><label>Nom <span class="req">*</span></label><input id="f-nom" value="${UI.esc(eleve ? eleve.nom : '')}" maxlength="60"></div>
        <div class="champ"><label>Montant attendu (FCFA)</label>
          <input id="f-attendu" type="number" min="0" step="1" value="${eleve ? (eleve.montantAttendu ?? classeActuelle.montantUnitaire) : classeActuelle.montantUnitaire}">
          <small class="aide" id="f-attendu-aide">Valeur par défaut : tarif de la classe (${U.fcfa(classeActuelle.montantUnitaire)})</small></div>
        <div class="champ"><label>Observation</label><input id="f-obs" value="${UI.esc(eleve ? eleve.observation || '' : '')}" maxlength="140" placeholder="facultatif"></div>
        <div class="champ large"><label class="case"><input type="checkbox" id="f-exonere" ${eleve && eleve.exonere ? 'checked' : ''}> Élève exonéré de contribution (attendu = 0)</label></div>
      </div>`,
      pied: `<button class="btn" data-fermer>Annuler</button><button class="btn btn-primaire" id="f-enregistrer">Enregistrer</button>`
    });
    /* ---- Retour immédiat quand on change de classe dans la liste ---- */
    const selectClasse = UI.$('#f-classe');
    const infoClasse = UI.$('#f-classe-info');
    const rafraichirClasse = () => {
      const cible = App.etat.classes.find(c => c.id === selectClasse.value) || classeActuelle;
      const deplacement = eleve && cible.id !== classeActuelle.id;
      const tarif = Number(cible.montantUnitaire) || 0;
      const effectif = App.etat.eleves.filter(e => e.classeId === cible.id && e.actif !== false).length;
      UI.$('#f-attendu-aide').textContent = `Valeur par défaut : tarif de la classe (${U.fcfa(tarif)})`;
      const num = Number(UI.$('#f-num').value) || '';
      if (!deplacement) {
        infoClasse.innerHTML = `<div class="bandeau info" style="margin:0"><span class="ico">🏫</span><div>
          Classe <b>${UI.esc(cible.nom)}</b> · ${U.nombre(effectif)} élève(s) · tarif ${U.fcfa(tarif)}</div></div>`;
        return;
      }
      const paiements = App.etat.paiements.filter(p => p.eleveId === eleve.id && Calc.estValide(p));
      const paye = paiements.reduce((t, p) => t + (Number(p.montant) || 0), 0);
      const ancienTarif = eleve.montantAttendu;
      const adapterParDefaut = !eleve.exonere && (ancienTarif === undefined || ancienTarif === null || Number(ancienTarif) === Number(classeActuelle.montantUnitaire) || Number(ancienTarif) === 0);
      infoClasse.innerHTML = `<div class="bandeau attention" style="margin:0"><span class="ico">🔀</span><div>
        <b>Changement de classe :</b> ${UI.esc(classeActuelle.nom)} → <b>${UI.esc(cible.nom)}</b>.
        ${paye ? `<br>Cet élève a déjà payé <b>${U.fcfa(paye)}</b> : ses encaissements sont conservés tels quels (ils restent rattachés à leur classe d'origine dans l'historique financier).` : ''}
        <label class="case ecart-haut" style="margin-bottom:0"><input type="checkbox" id="f-adapter-montant" ${adapterParDefaut ? 'checked' : ''}>
          Adapter le montant attendu au tarif de la nouvelle classe (${U.fcfa(tarif)})</label>
        </div></div>`;
      if (adapterParDefaut) UI.$('#f-attendu').value = tarif;
      const cb = UI.$('#f-adapter-montant');
      if (cb) cb.onchange = () => { if (cb.checked) UI.$('#f-attendu').value = tarif; };
      if (!num) UI.$('#f-num').value = effectif + 1;
    };
    selectClasse.onchange = rafraichirClasse;
    rafraichirClasse();

    UI.$('#f-enregistrer').onclick = async () => {
      const prenom = UI.$('#f-prenom').value.trim();
      const nom = UI.$('#f-nom').value.trim();
      if (!prenom || !nom) return UI.toast('Prénom et nom sont obligatoires.', 'erreur');
      const classeCible = App.etat.classes.find(c => c.id === selectClasse.value);
      if (!classeCible) return UI.toast('Choisissez une classe dans la liste.', 'erreur');
      const obj = eleve ? { ...eleve } : {
        id: U.uid('elv'), classeId: classeCible.id, anneeId: App.etat.annee.id, anneeLibelle: App.anneeLibelle(),
        creeLe: U.nowISO(), actif: true
      };
      obj.prenom = prenom; obj.nom = nom;
      obj.numeroOrdre = Number(UI.$('#f-num').value) || null;
      obj.montantAttendu = U.toMontant(UI.$('#f-attendu').value);
      obj.observation = UI.$('#f-obs').value.trim();
      obj.exonere = UI.$('#f-exonere').checked;
      if (obj.exonere) obj.montantAttendu = 0;
      const changement = eleve && eleve.classeId !== classeCible.id;
      if (changement) {
        obj.classeId = classeCible.id;                       // une seule source de vérité
        obj.classeNom = classeCible.nom;
        obj.modifieLe = U.nowISO();
        obj.changementsClasse = [...(eleve.changementsClasse || []), {
          le: U.nowISO(), de: classeActuelle.id, deNom: classeActuelle.nom,
          vers: classeCible.id, versNom: classeCible.nom, par: Auth.nomCourant()
        }];
      } else if (eleve) {
        obj.modifieLe = U.nowISO();
      }
      await DB.ecrire('eleves', obj);
      if (changement) {
        await DB.log('changement_classe_eleve', 'eleve', obj.id, {
          eleve: `${prenom} ${nom}`, de: classeActuelle.nom, vers: classeCible.nom,
          montantAttendu: obj.montantAttendu
        });
      } else {
        await DB.log(eleve ? 'modification_eleve' : 'creation_eleve', 'eleve', obj.id, { nom: `${prenom} ${nom}`, classe: classeCible.nom });
      }
      await App.recharger();
      // La fiche ouverte suit l'élève dans sa nouvelle classe
      if (changement && this._classeId === classeActuelle.id) this._classeId = classeCible.id;
      UI.fermerModale();
      UI.toast(
        changement ? `${prenom} ${nom} est désormais en ${classeCible.nom}.` : (eleve ? 'Élève mis à jour.' : 'Élève enregistré.'),
        'succes', changement ? 5000 : 3000
      );
      App.rendre();
    };
  },

  async retirerEleve(id) {
    const e = App.etat.eleves.find(x => x.id === id);
    if (!e) return;
    const paiements = App.etat.paiements.filter(p => p.eleveId === id && Calc.estValide(p));
    const ok = await UI.confirmer({
      titre: 'Retirer l’élève',
      message: `Retirer <b>${UI.esc(e.prenom)} ${UI.esc(e.nom)}</b> de la liste des élèves ?`,
      details: paiements.length
        ? `<br><br><b>Attention :</b> ${paiements.length} paiement(s) validé(s) (${U.fcfa(paiements.reduce((s, p) => s + p.montant, 0))}) restent comptabilisés. L’élève est désactivé, pas effacé, afin de préserver la traçabilité financière.`
        : '<br><br>L’élève sera désactivé mais son historique reste conservé.',
      texteOk: 'Retirer', danger: true
    });
    if (!ok) return;
    e.actif = false;
    e.retireLe = U.nowISO();
    await DB.ecrire('eleves', e);
    await DB.log('retrait_eleve', 'eleve', id, { nom: `${e.prenom} ${e.nom}` });
    await App.recharger();
    UI.toast('Élève retiré de la liste (données conservées).', 'info');
    App.rendre();
  },

  /* ---------------- Exports ---------------- */
  exporterClasses(syntheses) {
    Export.pdfDocument({
      titre: 'État des classes et des contributions',
      sousTitre: `Année scolaire ${App.anneeLibelle()}`,
      meta: [
        { label: 'Établissement', valeur: App.etat.etablissement.nom },
        { label: 'Année scolaire', valeur: App.anneeLibelle() },
        { label: 'Date de génération', valeur: U.fmtDate(U.todayISO()) },
        { label: 'Généré par', valeur: Auth.nomCourant() }
      ],
      head: [['Classe', 'Effectif', 'Montant unitaire', 'Montant attendu', 'Encaissé', 'Reste', 'Taux']],
      body: syntheses.map(s => [s.nom, String(s.effectif), U.fcfaLong(s.montantUnitaire), U.fcfaLong(s.attendu), U.fcfaLong(s.encaisse), U.fcfaLong(s.reste), `${s.taux} %`]),
      foot: [['TOTAL', String(syntheses.reduce((a, s) => a + s.effectif, 0)), '', U.fcfaLong(syntheses.reduce((a, s) => a + s.attendu, 0)), U.fcfaLong(syntheses.reduce((a, s) => a + s.encaisse, 0)), U.fcfaLong(syntheses.reduce((a, s) => a + s.reste, 0)), '']],
      signatures: true,
      colonnesDroites: [2, 3, 4, 5, 6],
      nomFichier: 'etat_des_classes'
    });
  },

  exporterFicheClasse(c, eleves, synthese, paiements) {
    Export.pdfDocument({
      titre: `Fiche de la classe ${c.nom}`,
      sousTitre: `Année scolaire ${App.anneeLibelle()} — Effectif ${synthese.effectif}`,
      meta: [
        { label: 'Établissement', valeur: App.etat.etablissement.nom },
        { label: 'Montant unitaire', valeur: U.fcfaLong(c.montantUnitaire) },
        { label: 'Montant attendu', valeur: U.fcfaLong(synthese.attendu) },
        { label: 'Encaissé', valeur: U.fcfaLong(synthese.encaisse) },
        { label: 'Reste à percevoir', valeur: U.fcfaLong(synthese.reste) },
        { label: 'Date de génération', valeur: U.fmtDate(U.todayISO()) }
      ],
      head: [['N°', 'Élève', 'Attendu', 'Payé', 'Reste', 'Statut']],
      body: eleves.map(e => {
        const att = Calc.attenduEleve(e, c.montantUnitaire);
        const enc = Calc.encaisseEleve(App.etat.paiements, e.id);
        return [String(e.numeroOrdre || ''), `${e.prenom} ${e.nom}${e.exonere ? ' (exonéré)' : ''}`,
          U.fcfaLong(att), U.fcfaLong(enc), U.fcfaLong(Math.max(0, att - enc)),
          att === 0 ? 'Exonéré' : (enc >= att ? 'Soldé' : (enc > 0 ? 'Partiel' : 'Impayé'))];
      }),
      foot: [['', 'TOTAL', U.fcfaLong(synthese.attendu), U.fcfaLong(synthese.encaisse), U.fcfaLong(synthese.reste), `${synthese.taux} %`]],
      signatures: true,
      colonnesDroites: [2, 3, 4],
      nomFichier: `fiche_classe_${c.nom}`
    });
    Export.excel({
      nom: `fiche_classe_${c.nom}`,
      feuilles: [
        {
          nom: `Classe ${c.nom}`, titre: `Fiche classe ${c.nom}`,
          aoa: [['N°', 'Prénom', 'Nom', 'Attendu', 'Payé', 'Reste', 'Statut']].concat(
            eleves.map(e => {
              const att = Calc.attenduEleve(e, c.montantUnitaire);
              const enc = Calc.encaisseEleve(App.etat.paiements, e.id);
              return [e.numeroOrdre || '', e.prenom, e.nom, att, enc, Math.max(0, att - enc), att === 0 ? 'Exonéré' : (enc >= att ? 'Soldé' : (enc > 0 ? 'Partiel' : 'Impayé'))];
            })), largeurs: [6, 20, 20, 14, 14, 14, 12]
        },
        {
          nom: 'Paiements', titre: `Paiements classe ${c.nom}`,
          aoa: [['Date', 'N° reçu', 'Élève', 'Montant', 'Mode']].concat(
            paiements.map(p => {
              const e = App.etat.eleves.find(x => x.id === p.eleveId);
              return [U.fmtDate(p.date), p.numeroRecu, e ? `${e.prenom} ${e.nom}` : '', p.montant, p.mode];
            })), largeurs: [12, 16, 26, 14, 14]
        }
      ]
    });
  }
};

/* Export global (accès depuis la console, les tests et les documents) */
if (typeof window !== 'undefined') {
  window.ModClasses = ModClasses;
}
