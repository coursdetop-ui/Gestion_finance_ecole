/* ============ DÉPENSES ET FACTURES (saisie multi-lignes) ============ */
const ModDepenses = {
  titre: 'Dépenses et factures',
  sous: 'Pièces de dépense détaillées, calcul automatique des totaux',
  _filtre: null,

  filtre() {
    if (!this._filtre) this._filtre = { debut: '', fin: '', nature: '', mode: '', recherche: '', statut: '' };
    return this._filtre;
  },

  async render(el) {
    const e = App.etat;
    const f = this.filtre();
    let liste = e.depenses.slice();
    // Période : comparaison sur dates normalisées (une pièce datée JJ/MM/AAAA ou
    // sans année scolaire ne disparaît plus de la liste).
    if (f.debut || f.fin) liste = liste.filter(d => Calc.dansPeriode(d.date, f.debut, f.fin));
    if (f.nature) liste = liste.filter(d => d.nature === f.nature);
    if (f.mode) liste = liste.filter(d => (d.mode || 'Espèces') === f.mode);
    if (f.statut) liste = liste.filter(d => Calc.statutNormalise(d) === f.statut);
    if (f.recherche) {
      const q = f.recherche.toLowerCase();
      liste = liste.filter(d => `${d.numero} ${d.fournisseur} ${d.motif} ${d.nature} ${d.refFacture} ${d.autorisePar}`.toLowerCase().includes(q));
    }
    liste.sort((a, b) => U.trierParDateDesc(a, b));

    const total = Calc.totalDepenses(liste);
    const totalAnnule = liste.filter(Calc.estAnnulee).reduce((s, d) => s + (Number(d.montant) || 0), 0);
    const t = App.totaux();
    const parNature = Calc.parNature(liste);
    const peutEcrire = Auth.peut('ecriture');

    el.innerHTML = UI.entetePage('Dépenses et factures',
      'Chaque dépense comporte ses lignes d’articles ou de services, avec totaux calculés automatiquement',
      `${peutEcrire ? `<button class="btn btn-primaire" id="btn-nouvelle-depense">➕ Nouvelle dépense / facture</button>` : ''}
       ${peutEcrire ? `<button class="btn" id="btn-importer-depenses">📥 Importer Excel</button>` : ''}
       <button class="btn" id="btn-export-dep-pdf">📄 PDF</button>
       <button class="btn" id="btn-export-dep-xlsx">📊 Excel</button>`)
      + `<div class="grille-kpi">
        ${UI.kpi({ libelle: 'Dépenses affichées', valeur: U.fcfa(total), sous: `${liste.filter(Calc.estValide).length} pièce(s) validée(s)`, couleur: 'rouge', icone: '🧮' })}
        ${UI.kpi({ libelle: 'Solde disponible', valeur: U.fcfa(t.solde), sous: t.solde < 0 ? 'Attention : solde négatif' : 'Caisse actuelle', couleur: t.solde < 0 ? 'rouge' : 'or', icone: '💵' })}
        ${UI.kpi({ libelle: 'Annulées (hors total)', valeur: U.fcfa(totalAnnule), sous: `${liste.filter(Calc.estAnnulee).length} pièce(s)`, couleur: 'bleu', icone: '🚫' })}
        ${UI.kpi({ libelle: 'Nature principale', valeur: parNature.length ? UI.esc(parNature[0].label) : '—', sous: parNature.length ? U.fcfa(parNature[0].valeur) : 'Aucune dépense', couleur: 'vert', icone: '📊' })}
      </div>

      ${liste.some(d => d.origine === 'import_excel') ? `<div class="bandeau info ecart-bas"><span class="ico">📥</span><div>
        Certaines dépenses de cette liste proviennent d’un <b>import Excel</b> (marquées 📥 dans le détail).
        Utilisez le bouton <b>Importer Excel</b> pour ajouter d’autres dépenses effectuées et
        <b>Télécharger le modèle</b> pour obtenir un fichier prêt à remplir.</div></div>` : ''}
      <div class="carte ecart-haut">
        <div class="carte-titre"><h2>🔎 Filtres</h2><div class="outils"><button class="btn btn-petit" id="btn-reinit">Réinitialiser</button></div></div>
        <div class="carte-corps">
          <div class="filtres">
            <div class="champ"><label>Du</label><input id="f-debut" type="date" value="${f.debut}"></div>
            <div class="champ"><label>Au</label><input id="f-fin" type="date" value="${f.fin}"></div>
            <div class="champ"><label>Nature</label><select id="f-nature"><option value="">Toutes</option>
              ${NATURES_DEPENSES.map(n => `<option ${f.nature === n ? 'selected' : ''}>${n}</option>`).join('')}</select></div>
            <div class="champ"><label>Mode de paiement</label><select id="f-mode"><option value="">Tous</option>
              ${MODES_PAIEMENT.map(mm => `<option ${f.mode === mm ? 'selected' : ''}>${mm}</option>`).join('')}</select></div>
            <div class="champ"><label>Statut</label><select id="f-statut"><option value="">Tous</option>
              <option value="validee" ${f.statut === 'validee' ? 'selected' : ''}>Validées</option>
              <option value="annulee" ${f.statut === 'annulee' ? 'selected' : ''}>Annulées</option></select></div>
            <div class="champ"><label>Recherche</label><input id="f-recherche" value="${UI.esc(f.recherche)}" placeholder="fournisseur, motif, n° pièce…"></div>
          </div>
        </div>
      </div>

      <div class="carte ecart-haut">
        <div class="carte-titre"><h2>Pièces de dépense (${liste.length})</h2></div>
        <div class="carte-corps serre">
          ${UI.tableau({
      videMsg: 'Aucune dépense enregistrée pour ces critères.',
      colonnes: [
        { libelle: 'Date', format: d => U.fmtDate(d.date) },
        { libelle: 'N° pièce', format: d => `<span class="mono petit">${UI.esc(d.numero)}</span>` },
        { libelle: 'Fournisseur / Bénéficiaire', format: d => `<b>${UI.esc(d.fournisseur || '—')}</b>` },
        { libelle: 'Nature', format: d => UI.esc(d.nature) },
        { libelle: 'Motif', format: d => `<span class="petit">${UI.esc(d.motif || '—')}</span>` },
        { libelle: 'Lignes', classe: 'num', format: d => (d.lignes || []).length },
        { libelle: 'Montant', classe: 'num', format: d => `<span class="${Calc.estAnnulee(d) ? 'muet' : 'depense-texte'}">${U.fcfa(d.montant)}</span>` },
        { libelle: 'Mode', format: d => UI.esc(d.mode || 'Espèces') },
        { libelle: 'Statut', format: d => UI.puceStatut(d.statut) },
        {
          libelle: 'Actions', classe: 'actions-cell', format: d => `
            <button class="btn btn-petit btn-ico" data-voir="${d.id}" title="Détail">👁️</button>
            <button class="btn btn-petit btn-ico" data-pdf="${d.id}" title="Bon de dépense PDF">🖨️</button>
            ${Auth.peut('ecriture') && Calc.estValide(d) ? `<button class="btn btn-petit btn-ico" data-edit="${d.id}" title="Corriger">✏️</button>` : ''}
            ${Auth.peut('annulation') && Calc.estValide(d) ? `<button class="btn btn-petit btn-ico btn-danger-doux" data-annuler="${d.id}" title="Annuler">✖</button>` : ''}`
        }
      ],
      lignes: liste,
      classeLigne: d => Calc.estAnnulee(d) ? 'ligne-annulee' : '',
      pied: `<tr><td colspan="6">TOTAL DES DÉPENSES VALIDÉES</td><td class="num depense-texte">${U.fcfa(total)}</td><td colspan="3"></td></tr>`
    })}
        </div>
      </div>`;

    const maj = (cle) => (ev) => { f[cle] = ev.target.value; App.rendre(); };
    UI.$('#f-debut').onchange = maj('debut');
    UI.$('#f-fin').onchange = maj('fin');
    UI.$('#f-nature').onchange = maj('nature');
    UI.$('#f-mode').onchange = maj('mode');
    UI.$('#f-statut').onchange = maj('statut');
    UI.$('#f-recherche').oninput = UI.debounce(maj('recherche'), 300);
    UI.$('#btn-reinit').onclick = () => { this._filtre = null; App.rendre(); };
    const bn = UI.$('#btn-nouvelle-depense');
    if (bn) bn.onclick = () => this.form(null);
    const bimp = UI.$('#btn-importer-depenses');
    if (bimp) bimp.onclick = () => ImportDepenses.ouvrir();
    UI.$('#btn-export-dep-pdf').onclick = () => this.exporterPDF(liste, total);
    UI.$('#btn-export-dep-xlsx').onclick = () => this.exporterExcel(liste);
    el.querySelectorAll('[data-voir]').forEach(b => b.onclick = () => this.detail(b.dataset.voir));
    el.querySelectorAll('[data-pdf]').forEach(b => b.onclick = () => {
      const d = App.etat.depenses.find(x => x.id === b.dataset.pdf);
      Export.facturePDF(d, d.lignes || []);
    });
    el.querySelectorAll('[data-edit]').forEach(b => b.onclick = () => this.form(b.dataset.edit));
    el.querySelectorAll('[data-annuler]').forEach(b => b.onclick = () => this.annuler(b.dataset.annuler));
  },

  /* ---------------- Formulaire multi-lignes ---------------- */
  async form(id) {
    if (!Auth.peut('ecriture')) return UI.toast('Votre rôle ne permet pas la saisie.', 'erreur');
    const d = id ? App.etat.depenses.find(x => x.id === id) : null;
    const suffixe = App.anneeLibelle().replace('-', '');
    const prochain = `DEP${suffixe}-${U.seq(((await DB.lire('compteurs', `num_DEP${suffixe}`)) || { valeur: 0 }).valeur + 1)}`;
    let lignes = d && d.lignes && d.lignes.length ? d.lignes.map(l => ({ ...l })) : [{ designation: '', quantite: 1, prixUnitaire: 0 }];

    const m = UI.modale({
      titre: d ? `✏️ Corriger la dépense ${UI.esc(d.numero)}` : '➕ Nouvelle dépense / facture',
      taille: 'large',
      corps: `${d ? `<div class="bandeau attention ecart-bas"><span class="ico">✏️</span><div>La correction conserve l’historique : les anciennes valeurs et lignes sont archivées dans le journal des modifications.</div></div>` : ''}
      <h3>Informations générales</h3>
      <div class="formulaire">
        <div class="champ"><label>Numéro de pièce / facture</label><input readonly value="${d ? UI.esc(d.numero) : 'Généré automatiquement : ' + prochain}"></div>
        <div class="champ"><label>Date de la dépense <span class="req">*</span></label><input id="d-date" type="date" value="${d ? d.date : U.todayISO()}"></div>
        <div class="champ"><label>Fournisseur / Bénéficiaire <span class="req">*</span></label><input id="d-fournisseur" value="${UI.esc(d ? d.fournisseur : '')}" placeholder="ex. Librairie scolaire"></div>
        <div class="champ"><label>Nature générale <span class="req">*</span></label>
          <select id="d-nature">${NATURES_DEPENSES.map(n => `<option ${d && d.nature === n ? 'selected' : ''}>${n}</option>`).join('')}</select></div>
        <div class="champ large"><label>Motif de la dépense <span class="req">*</span></label>
          <input id="d-motif" value="${UI.esc(d ? d.motif : '')}" placeholder="ex. Achat de cahiers pour les élèves du CI"></div>
        <div class="champ"><label>Mode de paiement <span class="req">*</span></label>
          <select id="d-mode">${MODES_PAIEMENT.map(mm => `<option ${d && d.mode === mm ? 'selected' : ''}>${mm}</option>`).join('')}</select></div>
        <div class="champ"><label>N° facture / justificatif</label><input id="d-ref" value="${UI.esc(d ? d.refFacture || '' : '')}"></div>
        <div class="champ"><label>Personne ayant autorisé</label><input id="d-autorise" value="${UI.esc(d ? d.autorisePar || '' : (App.etat.etablissement.directeur || ''))}"></div>
        <div class="champ"><label>Personne ayant effectué le paiement</label><input id="d-payeur" value="${UI.esc(d ? d.payeur || '' : (App.etat.etablissement.gestionnaire || ''))}"></div>
        <div class="champ large"><label>Observations</label><textarea id="d-obs">${UI.esc(d ? d.observation || '' : '')}</textarea></div>
        <div class="champ large"><label>Photo ou fichier justificatif (facultatif, max 2 Mo)</label>
          <input id="d-piece" type="file" accept="image/*,application/pdf">
          <small class="aide">${d && d.piece ? 'Une pièce est déjà jointe ; la sélection d’un nouveau fichier la remplacera.' : 'Facture scannée, reçu, bon de livraison…'}</small></div>
      </div>

      <h3 class="ecart-haut">Articles ou services</h3>
      <div class="tableau-enveloppe">
        <table class="tableau compacte" id="table-lignes">
          <thead><tr><th style="width:44px">N°</th><th>Désignation</th><th style="width:92px">Quantité</th><th style="width:130px">Prix unitaire</th><th style="width:130px" class="num">Prix total</th><th style="width:46px"></th></tr></thead>
          <tbody id="lignes-corps"></tbody>
          <tfoot><tr><td colspan="4" class="num">TOTAL GÉNÉRAL</td><td class="num" id="total-general">0 F</td><td></td></tr></tfoot>
        </table>
      </div>
      <div class="barre-boutons ecart-haut">
        <button type="button" class="btn btn-petit btn-primaire" id="btn-ajouter-ligne">➕ Ajouter une ligne</button>
        <span class="petit muet">Prix total de la ligne = quantité × prix unitaire · Total = somme des lignes</span>
      </div>
      <div id="d-alertes" class="ecart-haut"></div>`,
      pied: `<button class="btn" data-fermer>Annuler</button>
             <button class="btn btn-primaire" id="d-enregistrer">Enregistrer la dépense</button>`
    });

    const corps = UI.$('#lignes-corps');

    const rendreLignes = () => {
      corps.innerHTML = lignes.map((l, i) => `
        <tr>
          <td class="centre">${i + 1}</td>
          <td><input data-i="${i}" data-champ="designation" value="${UI.esc(l.designation || '')}" placeholder="ex. Cahiers"></td>
          <td><input data-i="${i}" data-champ="quantite" type="number" min="0" step="1" value="${l.quantite ?? ''}" style="text-align:right"></td>
          <td><input data-i="${i}" data-champ="prixUnitaire" type="number" min="0" step="1" value="${l.prixUnitaire ?? ''}" style="text-align:right"></td>
          <td class="num" id="ligne-total-${i}">${U.fcfa(Calc.totalLigne(l))}</td>
          <td class="centre"><button type="button" class="btn btn-petit btn-danger-doux" data-suppr="${i}" title="Supprimer la ligne">✕</button></td>
        </tr>`).join('');
      corps.querySelectorAll('input').forEach(inp => {
        inp.oninput = () => {
          const i = Number(inp.dataset.i), champ = inp.dataset.champ;
          lignes[i][champ] = champ === 'designation' ? inp.value : U.toMontant(inp.value);
          const cell = UI.$(`#ligne-total-${i}`);
          if (cell) cell.textContent = U.fcfa(Calc.totalLigne(lignes[i]));
          majTotal();
        };
      });
      corps.querySelectorAll('[data-suppr]').forEach(b => {
        b.onclick = () => {
          if (lignes.length === 1) { UI.toast('Au moins une ligne est nécessaire (ou saisissez un montant global).', 'info'); return; }
          lignes.splice(Number(b.dataset.suppr), 1);
          rendreLignes();
        };
      });
      majTotal();
    };
    const majTotal = () => {
      const total = Calc.totalFacture(lignes);
      UI.$('#total-general').textContent = U.fcfa(total);
      const solde = App.totaux().solde + (d ? Number(d.montant) || 0 : 0);
      const alerte = UI.$('#d-alertes');
      if (total > solde) {
        alerte.innerHTML = `<div class="bandeau danger"><span class="ico">⚠️</span><div>
          Cette dépense (<b>${U.fcfa(total)}</b>) dépasse le solde disponible (<b>${U.fcfa(solde)}</b>).
          Vérifiez la saisie ou les recettes enregistrées avant de valider.</div></div>`;
      } else if (total > 0) {
        alerte.innerHTML = `<div class="bandeau succes"><span class="ico">✅</span><div>Solde après cette dépense : <b>${U.fcfa(solde - total)}</b></div></div>`;
      } else alerte.innerHTML = '';
    };
    rendreLignes();
    UI.$('#btn-ajouter-ligne').onclick = () => { lignes.push({ designation: '', quantite: 1, prixUnitaire: 0 }); rendreLignes(); };

    UI.$('#d-enregistrer').onclick = async () => {
      const btn = UI.$('#d-enregistrer');
      if (btn.disabled) return;
      const date = UI.$('#d-date').value;
      const fournisseur = UI.$('#d-fournisseur').value.trim();
      const motif = UI.$('#d-motif').value.trim();
      const lignesValides = lignes
        .filter(l => String(l.designation || '').trim() || Number(l.quantite) > 0 || Number(l.prixUnitaire) > 0)
        .map(l => ({
          designation: String(l.designation || '').trim() || 'Article/service',
          quantite: Number(l.quantite) || 0,
          prixUnitaire: Number(l.prixUnitaire) || 0
        }));
      const montant = Calc.totalFacture(lignesValides);
      if (!date) return UI.toast('La date est obligatoire.', 'erreur');
      if (date > U.todayISO()) return UI.toast('La date ne peut pas être postérieure à aujourd’hui.', 'erreur');
      if (!fournisseur) return UI.toast('Indiquez le fournisseur ou le bénéficiaire.', 'erreur');
      if (!motif) return UI.toast('Le motif de la dépense est obligatoire.', 'erreur');
      if (!montant || montant <= 0) return UI.toast('Le montant total doit être supérieur à zéro.', 'erreur');

      let piece = d ? d.piece : null;
      const fichier = UI.$('#d-piece').files[0];
      if (fichier) {
        if (fichier.size > 2 * 1024 * 1024) return UI.toast('La pièce jointe dépasse 2 Mo.', 'erreur');
        piece = await U.lireFichier(fichier, 'dataurl');
      }
      const obj = d ? { ...d } : {
        id: U.uid('dep'),
        numero: await DB.prochainNumero('DEP', suffixe),
        anneeId: App.etat.annee.id, anneeLibelle: App.anneeLibelle(),
        statut: 'validee', creeLe: U.nowISO(), creePar: Auth.nomCourant()
      };
      if (d) {
        obj.historique = [...(d.historique || []), {
          modifieLe: U.nowISO(), modifiePar: Auth.nomCourant(),
          avant: {
            date: d.date, montant: d.montant, fournisseur: d.fournisseur, motif: d.motif,
            nature: d.nature, mode: d.mode, refFacture: d.refFacture, lignes: d.lignes
          }
        }];
        obj.modifieLe = U.nowISO();
      }
      Object.assign(obj, {
        date, fournisseur, motif, nature: UI.$('#d-nature').value, mode: UI.$('#d-mode').value,
        refFacture: UI.$('#d-ref').value.trim(),
        autorisePar: UI.$('#d-autorise').value.trim(),
        payeur: UI.$('#d-payeur').value.trim(),
        observation: UI.$('#d-obs').value.trim(),
        lignes: lignesValides, montant, piece, modifiePar: Auth.nomCourant()
      });

      const soldeAvant = App.totaux().solde + (d ? Number(d.montant) || 0 : 0);
      if (montant > soldeAvant) {
        const ok = await UI.confirmer({
          titre: 'Dépense supérieure au solde disponible', danger: true, texteOk: 'Valider quand même',
          message: `Le montant (${U.fcfa(montant)}) dépasse le solde disponible (${U.fcfa(soldeAvant)}).`,
          details: '<br><br>Le solde de caisse deviendra négatif. Confirmez uniquement si l’opération est réelle et autorisée.'
        });
        if (!ok) return;
      }
      if (!d) {
        const dbl = Calc.doublonDepense(App.etat.depenses, obj);
        if (dbl) {
          const ok = await UI.confirmer({
            titre: 'Risque de double comptabilisation', danger: true, texteOk: 'Continuer',
            message: `Une dépense du même montant, même date et même fournisseur existe déjà (pièce ${UI.esc(dbl.numero)}).`,
            details: '<br><br>Il s’agit peut-être d’une double saisie de la même facture.'
          });
          if (!ok) return;
          await DB.log('alerte_doublon_depense', 'depense', dbl.id, { montant, fournisseur });
        }
      }
      btn.disabled = true; btn.innerHTML = '<span class="chargeur"></span> Enregistrement…';
      await DB.ecrire('depenses', obj);
      await DB.log(d ? 'modification_depense' : 'creation_depense', 'depense', obj.id, {
        numero: obj.numero, montant, fournisseur, nature: obj.nature, nbLignes: lignesValides.length
      });
      await App.recharger();
      UI.fermerModale();
      UI.toast(d ? 'Dépense corrigée (historique conservé).' : `Dépense ${obj.numero} enregistrée : ${U.fcfa(montant)}`, 'succes', 5000);
      // Animation de sortie de caisse (1.7.0) : le montant « descend » du solde
      if (typeof Anim !== 'undefined' && !d) {
        Anim.validation({
          titre: 'Dépense enregistrée', montant, type: 'depense', duree: 2200,
          sous: `${UI.esc(obj.numero)} · ${UI.esc(obj.nature)} · nouveau solde ${U.fcfa(App.totaux().solde)}`
        });
      }
      const m2 = UI.modale({
        titre: '✅ Dépense enregistrée',
        taille: 'etroite',
        corps: `<div class="bandeau succes"><span class="ico">🧮</span><div>
          Pièce <b>${UI.esc(obj.numero)}</b> · ${U.fcfaLong(montant)} · ${UI.esc(obj.nature)}<br>
          Fournisseur : ${UI.esc(fournisseur)}<br>Nouveau solde : <b>${U.fcfa(App.totaux().solde)}</b></div></div>`,
        pied: `<button class="btn" data-fermer>Fermer</button>
               <button class="btn btn-primaire" id="btn-imprimer-bon">🖨️ Bon de dépense PDF</button>`
      });
      m2.querySelector('#btn-imprimer-bon').onclick = () => Export.facturePDF(obj, lignesValides);
      App.rendre();
    };
  },

  detail(id) {
    const d = App.etat.depenses.find(x => x.id === id);
    if (!d) return;
    const lignes = d.lignes || [];
    const m = UI.modale({
      titre: `Dépense ${UI.esc(d.numero)} ${Calc.estAnnulee(d) ? '— ANNULÉE' : ''}`,
      taille: 'large',
      corps: `${Calc.estAnnulee(d) ? `<div class="bandeau danger ecart-bas"><span class="ico">🚫</span><div>Opération annulée le ${U.fmtDateHeure(d.annuleLe)} par ${UI.esc(d.annulePar || '—')}.<br>Motif : ${UI.esc(d.motifAnnulation || '—')}<br><b>Exclue des totaux</b>, conservée pour l’historique.</div></div>` : ''}
      <dl class="definitions">
        <dt>Date</dt><dd>${U.fmtDate(d.date)}</dd>
        <dt>Fournisseur / Bénéficiaire</dt><dd>${UI.esc(d.fournisseur)}</dd>
        <dt>Nature</dt><dd>${UI.esc(d.nature)}</dd>
        <dt>Motif</dt><dd>${UI.esc(d.motif)}</dd>
        <dt>Mode de paiement</dt><dd>${UI.esc(d.mode)}</dd>
        <dt>Réf. facture / justificatif</dt><dd>${UI.esc(d.refFacture || '—')}</dd>
        <dt>Autorisé par</dt><dd>${UI.esc(d.autorisePar || '—')}</dd>
        <dt>Payé par</dt><dd>${UI.esc(d.payeur || '—')}</dd>
        <dt>Observation</dt><dd>${UI.esc(d.observation || '—')}</dd>
        <dt>Saisi par</dt><dd>${UI.esc(d.creePar || '—')} le ${U.fmtDateHeure(d.creeLe)}</dd>
      </dl>
      <h3 class="ecart-haut">Détail des articles / services</h3>
      ${UI.tableau({
        compacte: true, cartesMobile: false,
        colonnes: [
          { libelle: 'N°', classe: 'centre', format: (l, i) => i + 1 },
          { libelle: 'Désignation', format: l => UI.esc(l.designation) },
          { libelle: 'Quantité', classe: 'num', format: l => U.nombre(l.quantite) },
          { libelle: 'Prix unitaire', classe: 'num', format: l => U.fcfa(l.prixUnitaire) },
          { libelle: 'Prix total', classe: 'num', format: l => U.fcfa(Calc.totalLigne(l)) }
        ],
        lignes,
        pied: `<tr><td colspan="4" class="num">TOTAL GÉNÉRAL</td><td class="num">${U.fcfa(d.montant)}</td></tr>`
      })}
      ${(d.historique || []).length ? `<h3 class="ecart-haut">Historique des corrections</h3>
        <ul class="petit">${d.historique.map(h => `<li>${U.fmtDateHeure(h.modifieLe)} — ${UI.esc(h.modifiePar)} : montant ${U.fcfa(h.avant.montant)} → modifié, motif « ${UI.esc(h.avant.motif)} »</li>`).join('')}</ul>` : ''}`,
      pied: `${d.piece ? `<button class="btn" id="btn-piece">📎 Pièce justificative</button>` : ''}
             <button class="btn" id="btn-pdf-detail">🖨️ Bon de dépense PDF</button>
             <button class="btn btn-primaire" data-fermer>Fermer</button>`
    });
    if (m.querySelector('#btn-pdf-detail')) m.querySelector('#btn-pdf-detail').onclick = () => Export.facturePDF(d, lignes);
    if (m.querySelector('#btn-piece')) m.querySelector('#btn-piece').onclick = () => Export.ouvrirPiece(d.piece, `Pièce ${d.numero}`);
  },

  async annuler(id) {
    if (!(await App.gardeSensible())) return;
    const d = App.etat.depenses.find(x => x.id === id);
    if (!d) return;
    const motif = await UI.saisir({
      titre: 'Annuler la dépense',
      label: `Motif de l’annulation de ${d.numero} (${U.fcfa(d.montant)})`,
      texteOk: 'Annuler la dépense'
    });
    if (motif === null) return;
    if (!motif.trim()) return UI.toast('Le motif est obligatoire.', 'erreur');
    d.statut = 'annulee';
    d.annuleLe = U.nowISO(); d.annulePar = Auth.nomCourant(); d.motifAnnulation = motif.trim();
    await DB.ecrire('depenses', d);
    await DB.log('annulation_depense', 'depense', d.id, { numero: d.numero, montant: d.montant, motif: motif.trim() });
    await App.recharger();
    UI.toast('Dépense annulée : exclue des totaux, historique conservé.', 'info', 5000);
    App.rendre();
  },

  /* ---------------- Exports ---------------- */
  exporterPDF(liste, total) {
    Export.pdfDocument({
      titre: 'Registre des dépenses',
      sousTitre: `Année scolaire ${App.anneeLibelle()}`,
      meta: [
        { label: 'Établissement', valeur: App.etat.etablissement.nom },
        { label: 'Année scolaire', valeur: App.anneeLibelle() },
        { label: 'Date de génération', valeur: U.fmtDate(U.todayISO()) },
        { label: 'Nombre de pièces', valeur: String(liste.length) }
      ],
      head: [['Date', 'N° pièce', 'Fournisseur', 'Nature', 'Motif', 'Mode', 'Montant', 'Statut']],
      body: liste.map(d => [
        U.fmtDate(d.date), d.numero, d.fournisseur || '—', d.nature || '—',
        d.motif || '—', d.mode || '—', U.fcfaLong(d.montant),
        Calc.estAnnulee(d) ? 'ANNULÉE' : 'Validée'
      ]),
      foot: [['', '', '', '', '', 'TOTAL VALIDÉ', U.fcfaLong(total), '']],
      resume: [{ label: 'Total des dépenses validées', valeur: U.fcfaLong(total), fort: true }],
      signatures: true, paysage: true,
      colonnesDroites: [6], nomFichier: 'registre_depenses'
    });
  },

  exporterExcel(liste) {
    Export.excel({
      nom: 'registre_depenses',
      feuilles: [
        {
          nom: 'Dépenses', titre: 'Registre des dépenses',
          aoa: [['Date', 'N° pièce', 'Fournisseur', 'Nature', 'Motif', 'Mode', 'Réf. facture', 'Montant', 'Autorisé par', 'Payé par', 'Statut', 'Saisi par']]
            .concat(liste.map(d => [
              U.fmtDate(d.date), d.numero, d.fournisseur, d.nature, d.motif, d.mode, d.refFacture || '',
              d.montant, d.autorisePar || '', d.payeur || '', Calc.estAnnulee(d) ? 'Annulée' : 'Validée', d.creePar || ''
            ])),
          largeurs: [12, 16, 26, 24, 34, 14, 18, 14, 20, 20, 10, 18]
        },
        {
          nom: 'Lignes de facture', titre: 'Détail des lignes',
          aoa: [['N° pièce', 'Date', 'N° ligne', 'Désignation', 'Quantité', 'Prix unitaire', 'Prix total']]
            .concat(liste.flatMap(d => (d.lignes || []).map((l, i) => [
              d.numero, U.fmtDate(d.date), i + 1, l.designation, l.quantite, l.prixUnitaire, Calc.totalLigne(l)
            ]))),
          largeurs: [16, 12, 8, 34, 10, 14, 14]
        }
      ]
    });
  }
};

/* Export global (accès depuis la console, les tests et les documents) */
if (typeof window !== 'undefined') {
  window.ModDepenses = ModDepenses;
}
