/* ===================== AUTRES RECETTES ===================== */
const ModRecettes = {
  titre: 'Autres recettes',
  sous: 'Subventions, dons, CGE, cotisations, ventes de documents…',
  _filtre: null,

  filtre() {
    if (!this._filtre) this._filtre = { debut: '', fin: '', categorie: '', classeId: '', mode: '', recherche: '', statut: '' };
    return this._filtre;
  },

  async render(el) {
    const e = App.etat;
    const f = this.filtre();
    let liste = e.recettes.slice();
    if (f.debut) liste = liste.filter(r => String(r.date) >= f.debut);
    if (f.fin) liste = liste.filter(r => String(r.date) <= f.fin);
    if (f.categorie) liste = liste.filter(r => r.categorie === f.categorie);
    if (f.classeId) liste = liste.filter(r => r.classeId === f.classeId);
    if (f.mode) liste = liste.filter(r => (r.mode || 'Espèces') === f.mode);
    if (f.statut) liste = liste.filter(r => (r.statut || 'validee') === f.statut);
    if (f.recherche) {
      const q = f.recherche.toLowerCase();
      liste = liste.filter(r => `${r.source} ${r.categorie} ${r.reference} ${r.observation} ${r.numero}`.toLowerCase().includes(q));
    }
    liste.sort((a, b) => U.trierParDateDesc(a, b));

    const valides = liste.filter(Calc.estValide);
    const total = Calc.totalRecettes(liste);
    const totalAnnule = liste.filter(Calc.estAnnulee).reduce((s, r) => s + Calc.montantRecette(r), 0);
    const inscriptions = valides.filter(r => r.origine === 'inscription');
    const autres = valides.filter(r => r.origine !== 'inscription');
    const peutEcrire = Auth.peut('ecriture');

    el.innerHTML = UI.entetePage('Autres recettes',
      'Enregistrement des entrées de fonds autres que les encaissements d’élèves',
      `${peutEcrire ? `<button class="btn btn-primaire" id="btn-nouvelle-recette">➕ Nouvelle recette</button>` : ''}
       <button class="btn" id="btn-export-recettes-pdf">📄 PDF</button>
       <button class="btn" id="btn-export-recettes-xlsx">📊 Excel</button>`)
      + `<div class="grille-kpi">
        ${UI.kpi({ libelle: 'Total recettes affichées', valeur: U.fcfa(total), sous: `${valides.length} recette(s) validée(s)`, couleur: 'vert', icone: '💰' })}
        ${UI.kpi({ libelle: 'Inscriptions encaissées', valeur: U.fcfa(Calc.totalRecettes(inscriptions)), sous: 'Générées par les reçus élèves', couleur: 'bleu', icone: '🎓' })}
        ${UI.kpi({ libelle: 'Autres recettes', valeur: U.fcfa(Calc.totalRecettes(autres)), sous: 'Subventions, dons, CGE…', couleur: 'or', icone: '🎁' })}
        ${UI.kpi({ libelle: 'Annulées (hors total)', valeur: U.fcfa(totalAnnule), sous: `${liste.filter(Calc.estAnnulee).length} opération(s)`, couleur: 'rouge', icone: '🚫' })}
      </div>

      <div class="carte ecart-haut">
        <div class="carte-titre"><h2>🔎 Filtres</h2><div class="outils"><button class="btn btn-petit" id="btn-reinit">Réinitialiser</button></div></div>
        <div class="carte-corps">
          <div class="filtres">
            <div class="champ"><label>Du</label><input id="f-debut" type="date" value="${f.debut}"></div>
            <div class="champ"><label>Au</label><input id="f-fin" type="date" value="${f.fin}"></div>
            <div class="champ"><label>Catégorie</label><select id="f-categorie">
              <option value="">Toutes</option>${CATEGORIES_RECETTES.map(c => `<option ${f.categorie === c ? 'selected' : ''}>${c}</option>`).join('')}</select></div>
            <div class="champ"><label>Classe</label><select id="f-classe"><option value="">Toutes</option>
              ${e.classes.map(c => `<option value="${c.id}" ${f.classeId === c.id ? 'selected' : ''}>${UI.esc(c.nom)}</option>`).join('')}</select></div>
            <div class="champ"><label>Mode de paiement</label><select id="f-mode"><option value="">Tous</option>
              ${MODES_PAIEMENT.map(mm => `<option ${f.mode === mm ? 'selected' : ''}>${mm}</option>`).join('')}</select></div>
            <div class="champ"><label>Statut</label><select id="f-statut">
              <option value="">Tous</option>
              <option value="validee" ${f.statut === 'validee' ? 'selected' : ''}>Validées</option>
              <option value="annulee" ${f.statut === 'annulee' ? 'selected' : ''}>Annulées</option></select></div>
            <div class="champ"><label>Recherche</label><input id="f-recherche" value="${UI.esc(f.recherche)}" placeholder="source, n° pièce, référence…"></div>
          </div>
        </div>
      </div>

      <div class="carte ecart-haut">
        <div class="carte-titre"><h2>Recettes (${liste.length})</h2></div>
        <div class="carte-corps serre">
          ${UI.tableau({
      videMsg: 'Aucune recette pour ces critères. Cliquez sur « ➕ Nouvelle recette ».',
      colonnes: [
        { libelle: 'Date', format: r => U.fmtDate(r.date) },
        { libelle: 'N° opération', format: r => `<span class="mono petit">${UI.esc(r.numero)}</span>` },
        { libelle: 'Catégorie', format: r => UI.esc(r.categorie) },
        {
          libelle: 'Source / libellé', format: r => `<b>${UI.esc(r.source || '—')}</b>
            ${r.classeId ? `<span class="puce puce-bleu">${UI.esc(App.classeNom(r.classeId))}</span>` : ''}
            ${r.origine === 'inscription' ? '<span class="puce puce-or">Reçu élève</span>' : ''}
            ${r.reference ? `<div class="petit muet">Réf. ${UI.esc(r.reference)}</div>` : ''}`
        },
        { libelle: 'Qté × PU', classe: 'num', format: r => (r.quantite && r.prixUnitaire) ? `${U.nombre(r.quantite)} × ${U.fcfa(r.prixUnitaire)}` : '—' },
        { libelle: 'Montant', classe: 'num', format: r => `<span class="${Calc.estAnnulee(r) ? 'muet' : 'recette-texte'}">${U.fcfa(Calc.montantRecette(r))}</span>` },
        { libelle: 'Mode', format: r => UI.esc(r.mode || 'Espèces') },
        { libelle: 'Statut', format: r => UI.puceStatut(r.statut) },
        { libelle: 'Saisi par', format: r => `<span class="petit">${UI.esc(r.creePar || '—')}</span>` },
        {
          libelle: 'Actions', classe: 'actions-cell', format: r => {
            const lien = `<button class="btn btn-petit btn-ico" data-voir="${r.id}" title="Détail">👁️</button>`;
            if (r.origine === 'inscription') {
              return lien + `<a class="btn btn-petit btn-ico" href="#/inscriptions" title="Modifier via les encaissements">🔗</a>`;
            }
            const edition = Auth.peut('ecriture') ? `<button class="btn btn-petit btn-ico" data-edit="${r.id}" title="Modifier">✏️</button>` : '';
            const annulation = (Auth.peut('annulation') && Calc.estValide(r))
              ? `<button class="btn btn-petit btn-ico btn-danger-doux" data-annuler="${r.id}" title="Annuler">✖</button>` : '';
            return lien + edition + annulation;
          }
        }
      ],
      lignes: liste,
      classeLigne: r => Calc.estAnnulee(r) ? 'ligne-annulee' : '',
      pied: `<tr><td colspan="5">TOTAL DES RECETTES VALIDÉES</td>
             <td class="num recette-texte">${U.fcfa(total)}</td><td colspan="4"></td></tr>`
    })}
        </div>
      </div>`;

    // Filtres
    const majFiltre = (cle) => (ev) => { f[cle] = ev.target.value; App.rendre(); };
    UI.$('#f-debut').onchange = majFiltre('debut');
    UI.$('#f-fin').onchange = majFiltre('fin');
    UI.$('#f-categorie').onchange = majFiltre('categorie');
    UI.$('#f-classe').onchange = majFiltre('classeId');
    UI.$('#f-mode').onchange = majFiltre('mode');
    UI.$('#f-statut').onchange = majFiltre('statut');
    UI.$('#f-recherche').oninput = UI.debounce(majFiltre('recherche'), 300);
    UI.$('#btn-reinit').onclick = () => { this._filtre = null; App.rendre(); };

    const bn = UI.$('#btn-nouvelle-recette');
    if (bn) bn.onclick = () => this.form(null);
    UI.$('#btn-export-recettes-pdf').onclick = () => this.exporterPDF(liste, total);
    UI.$('#btn-export-recettes-xlsx').onclick = () => this.exporterExcel(liste);
    el.querySelectorAll('[data-voir]').forEach(b => b.onclick = () => this.detail(b.dataset.voir));
    el.querySelectorAll('[data-edit]').forEach(b => b.onclick = () => this.form(b.dataset.edit));
    el.querySelectorAll('[data-annuler]').forEach(b => b.onclick = () => this.annuler(b.dataset.annuler));
  },

  /* ---------------- Formulaire ---------------- */
  async form(id) {
    if (!Auth.peut('ecriture')) return UI.toast('Votre rôle ne permet pas la saisie.', 'erreur');
    const r = id ? App.etat.recettes.find(x => x.id === id) : null;
    const prochain = `REC-${U.seq(((await DB.lire('compteurs', `num_REC${App.anneeLibelle().replace('-', '')}`)) || { valeur: 0 }).valeur + 1)}`;
    const m = UI.modale({
      titre: r ? `✏️ Modifier la recette ${UI.esc(r.numero)}` : '➕ Nouvelle recette',
      taille: 'large',
      corps: `${r ? `<div class="bandeau attention ecart-bas"><span class="ico">✏️</span><div>Toute modification est tracée dans le journal des modifications (ancienne et nouvelle valeur conservées).</div></div>` : ''}
      <div class="formulaire">
        <div class="champ"><label>Numéro de l’opération</label><input readonly value="${r ? UI.esc(r.numero) : 'Généré automatiquement : ' + prochain}"></div>
        <div class="champ"><label>Date de l’encaissement <span class="req">*</span></label><input id="r-date" type="date" value="${r ? r.date : U.todayISO()}"></div>
        <div class="champ"><label>Nature de la recette <span class="req">*</span></label>
          <select id="r-categorie">${CATEGORIES_RECETTES.map(c => `<option ${r && r.categorie === c ? 'selected' : ''}>${c}</option>`).join('')}</select></div>
        <div class="champ"><label>Source / personne ayant versé <span class="req">*</span></label>
          <input id="r-source" value="${UI.esc(r ? r.source : '')}" placeholder="ex. CGE, mairie, donateur, élève…"></div>
        <div class="champ"><label>Classe concernée (si applicable)</label>
          <select id="r-classe">${UI.options(App.etat.classes, r ? r.classeId : '', { vide: '— Aucune —', valeur: c => c.id, libelle: c => c.nom })}</select></div>
        <div class="champ"><label>Mode de paiement <span class="req">*</span></label>
          <select id="r-mode">${MODES_PAIEMENT.map(mm => `<option ${r && r.mode === mm ? 'selected' : ''}>${mm}</option>`).join('')}</select></div>
        <div class="champ"><label>Quantité (si applicable)</label><input id="r-qte" type="number" min="0" step="1" value="${r && r.quantite ? r.quantite : ''}" placeholder="ex. 20"></div>
        <div class="champ"><label>Prix unitaire (si applicable)</label><input id="r-pu" type="number" min="0" step="1" value="${r && r.prixUnitaire ? r.prixUnitaire : ''}" placeholder="ex. 250"></div>
        <div class="champ champ-montant"><label>Montant total (FCFA) <span class="req">*</span></label>
          <input id="r-montant" type="number" min="1" step="1" value="${r ? Calc.montantRecette(r) : ''}">
          <small class="aide" id="r-aide">Calculé automatiquement si quantité et prix unitaire sont renseignés.</small></div>
        <div class="champ"><label>Numéro de reçu ou référence</label><input id="r-ref" value="${UI.esc(r ? r.reference || '' : '')}"></div>
        <div class="champ large"><label>Observations</label><textarea id="r-obs">${UI.esc(r ? r.observation || '' : '')}</textarea></div>
        <div class="champ large"><label>Pièce justificative (facultatif, image ou PDF — max 2 Mo)</label>
          <input id="r-piece" type="file" accept="image/*,application/pdf">
          <small class="aide">${r && r.piece ? 'Une pièce est déjà jointe. Choisir un fichier la remplacera.' : 'La pièce est stockée localement dans l’appareil.'}</small></div>
      </div>`,
      pied: `<button class="btn" data-fermer>Annuler</button><button class="btn btn-primaire" id="r-enregistrer">Enregistrer</button>`
    });

    const calculer = () => {
      const q = U.toMontant(UI.$('#r-qte').value);
      const pu = U.toMontant(UI.$('#r-pu').value);
      if (q > 0 && pu > 0) {
        UI.$('#r-montant').value = q * pu;
        UI.$('#r-aide').innerHTML = `${q} × ${U.fcfa(pu)} = <b>${U.fcfa(q * pu)}</b>`;
      }
    };
    UI.$('#r-qte').oninput = calculer;
    UI.$('#r-pu').oninput = calculer;
    calculer();

    UI.$('#r-enregistrer').onclick = async () => {
      const date = UI.$('#r-date').value;
      const source = UI.$('#r-source').value.trim();
      const montant = U.toMontant(UI.$('#r-montant').value);
      if (!date) return UI.toast('La date est obligatoire.', 'erreur');
      if (date > U.todayISO()) return UI.toast('La date ne peut pas être dans le futur.', 'erreur');
      if (!source) return UI.toast('Indiquez la source de la recette.', 'erreur');
      if (!montant || montant <= 0) return UI.toast('Le montant doit être supérieur à zéro.', 'erreur');

      // Pièce justificative
      let piece = r ? r.piece : null;
      const fichier = UI.$('#r-piece').files[0];
      if (fichier) {
        if (fichier.size > 2 * 1024 * 1024) return UI.toast('La pièce jointe dépasse 2 Mo.', 'erreur');
        piece = await U.lireFichier(fichier, 'dataurl');
      }

      const suffixe = App.anneeLibelle().replace('-', '');
      const obj = r ? { ...r } : {
        id: U.uid('rec'),
        numero: await DB.prochainNumero('REC', suffixe),
        anneeId: App.etat.annee.id, anneeLibelle: App.anneeLibelle(),
        statut: 'validee', origine: 'manuel', creeLe: U.nowISO(), creePar: Auth.nomCourant()
      };
      if (r) {
        // Conservation de l'historique des valeurs modifiées
        obj.historique = [...(r.historique || []), {
          modifieLe: U.nowISO(), modifiePar: Auth.nomCourant(),
          avant: { date: r.date, montant: Calc.montantRecette(r), source: r.source, categorie: r.categorie, mode: r.mode,
                   quantite: r.quantite, prixUnitaire: r.prixUnitaire, reference: r.reference, observation: r.observation }
        }];
        obj.modifieLe = U.nowISO();
      }
      obj.date = date;
      obj.categorie = UI.$('#r-categorie').value;
      obj.source = source;
      obj.classeId = UI.$('#r-classe').value || null;
      obj.quantite = U.toMontant(UI.$('#r-qte').value) || null;
      obj.prixUnitaire = U.toMontant(UI.$('#r-pu').value) || null;
      obj.montant = montant;
      obj.mode = UI.$('#r-mode').value;
      obj.reference = UI.$('#r-ref').value.trim();
      obj.observation = UI.$('#r-obs').value.trim();
      obj.piece = piece;
      obj.modifiePar = Auth.nomCourant();

      // Détection de doublon
      const dbl = !r && Calc.doublonRecette(App.etat.recettes, obj);
      if (dbl) {
        const ok = await UI.confirmer({
          titre: 'Recette identique déjà saisie', danger: true, texteOk: 'Enregistrer quand même',
          message: `Une recette du même montant (${U.fcfa(montant)}), même date et même source existe déjà (${UI.esc(dbl.numero)}).`
        });
        if (!ok) return;
      }
      await DB.ecrire('recettes', obj);
      await DB.log(r ? 'modification_recette' : 'creation_recette', 'recette', obj.id, {
        numero: obj.numero, montant, source, categorie: obj.categorie
      });
      await App.recharger();
      UI.fermerModale();
      UI.toast(r ? 'Recette modifiée (historique conservé).' : 'Recette enregistrée.', 'succes');
      App.rendre();
    };
  },

  detail(id) {
    const r = App.etat.recettes.find(x => x.id === id);
    if (!r) return;
    const hist = (r.historique || []).map((h, i) => `<li>Le ${U.fmtDateHeure(h.modifieLe)} par ${UI.esc(h.modifiePar)} : montant ${U.fcfa(h.avant.montant)} → ${U.fcfa(i === (r.historique.length - 1) ? Calc.montantRecette(r) : (r.historique[i + 1].avant.montant))}, source « ${UI.esc(h.avant.source)} »</li>`).join('');
    const m = UI.modale({
      titre: `Recette ${UI.esc(r.numero)}`,
      corps: `<dl class="definitions">
        <dt>Date</dt><dd>${U.fmtDate(r.date)}</dd>
        <dt>Catégorie</dt><dd>${UI.esc(r.categorie)}</dd>
        <dt>Source</dt><dd>${UI.esc(r.source)}</dd>
        <dt>Classe</dt><dd>${r.classeId ? UI.esc(App.classeNom(r.classeId)) : '—'}</dd>
        <dt>Quantité × prix unitaire</dt><dd>${r.quantite && r.prixUnitaire ? `${U.nombre(r.quantite)} × ${U.fcfa(r.prixUnitaire)}` : '—'}</dd>
        <dt>Montant</dt><dd class="recette-texte">${U.fcfaLong(Calc.montantRecette(r))}</dd>
        <dt>Mode de paiement</dt><dd>${UI.esc(r.mode || '—')}</dd>
        <dt>Référence</dt><dd>${UI.esc(r.reference || '—')}</dd>
        <dt>Observation</dt><dd>${UI.esc(r.observation || '—')}</dd>
        <dt>Statut</dt><dd>${UI.puceStatut(r.statut)}${r.motifAnnulation ? ` — motif : ${UI.esc(r.motifAnnulation)}` : ''}</dd>
        <dt>Saisi par</dt><dd>${UI.esc(r.creePar || '—')} le ${U.fmtDateHeure(r.creeLe)}</dd>
        <dt>Origine</dt><dd>${r.origine === 'inscription' ? 'Encaissement d’un élève (modifiable via Inscriptions)' : 'Saisie manuelle'}</dd>
        <dt>Année scolaire</dt><dd>${UI.esc(r.anneeLibelle || App.anneeLibelle())}</dd>
      </dl>
      ${hist ? `<h3 class="ecart-haut">Historique des modifications</h3><ul class="petit">${hist}</ul>` : ''}`,
      pied: `${r.piece ? `<button class="btn" id="btn-piece">📎 Voir la pièce</button>` : ''}
             <button class="btn" data-fermer>Fermer</button>`
    });
    const bp = m.querySelector('#btn-piece');
    if (bp) bp.onclick = () => Export.ouvrirPiece(r.piece, `Pièce ${r.numero}`);
  },

  async annuler(id) {
    if (!(await App.gardeSensible())) return;
    const r = App.etat.recettes.find(x => x.id === id);
    if (!r) return;
    const motif = await UI.saisir({ titre: 'Annuler la recette', label: `Motif de l’annulation de ${r.numero} (${U.fcfa(Calc.montantRecette(r))})`, texteOk: 'Annuler l’opération' });
    if (motif === null) return;
    if (!motif.trim()) return UI.toast('Le motif est obligatoire.', 'erreur');
    r.statut = 'annulee';
    r.annuleLe = U.nowISO(); r.annulePar = Auth.nomCourant(); r.motifAnnulation = motif.trim();
    await DB.ecrire('recettes', r);
    await DB.log('annulation_recette', 'recette', r.id, { numero: r.numero, montant: Calc.montantRecette(r), motif: motif.trim() });
    await App.recharger();
    UI.toast('Recette annulée : exclue des totaux, historique conservé.', 'info', 5000);
    App.rendre();
  },

  /* ---------------- Exports ---------------- */
  exporterPDF(liste, total) {
    Export.pdfDocument({
      titre: 'Registre des recettes',
      sousTitre: `Année scolaire ${App.anneeLibelle()}`,
      meta: [
        { label: 'Établissement', valeur: App.etat.etablissement.nom },
        { label: 'Année scolaire', valeur: App.anneeLibelle() },
        { label: 'Date de génération', valeur: U.fmtDate(U.todayISO()) },
        { label: 'Nombre d’opérations', valeur: String(liste.length) }
      ],
      head: [['Date', 'N° pièce', 'Catégorie', 'Source', 'Classe', 'Mode', 'Montant', 'Statut']],
      body: liste.map(r => [
        U.fmtDate(r.date), r.numero, r.categorie, r.source || '—',
        r.classeId ? App.classeNom(r.classeId) : '—', r.mode || '—',
        U.fcfaLong(Calc.montantRecette(r)), Calc.estAnnulee(r) ? 'ANNULÉE' : 'Validée'
      ]),
      foot: [['', '', '', '', '', 'TOTAL VALIDÉ', U.fcfaLong(total), '']],
      resume: [{ label: 'Total des recettes validées', valeur: U.fcfaLong(total), fort: true }],
      signatures: true, paysage: true,
      colonnesDroites: [6], nomFichier: 'registre_recettes'
    });
  },

  exporterExcel(liste) {
    Export.excel({
      nom: 'registre_recettes',
      feuilles: [{
        nom: 'Recettes', titre: 'Registre des recettes',
        aoa: [['Date', 'N° pièce', 'Catégorie', 'Source', 'Classe', 'Quantité', 'Prix unitaire', 'Montant', 'Mode', 'Référence', 'Statut', 'Saisi par', 'Observation']]
          .concat(liste.map(r => [
            U.fmtDate(r.date), r.numero, r.categorie, r.source, r.classeId ? App.classeNom(r.classeId) : '',
            r.quantite || '', r.prixUnitaire || '', Calc.montantRecette(r), r.mode || '',
            r.reference || '', Calc.estAnnulee(r) ? 'Annulée' : 'Validée', r.creePar || '', r.observation || ''
          ])),
        largeurs: [12, 16, 34, 26, 10, 10, 14, 14, 14, 20, 10, 18, 30]
      }]
    });
  }
};

/* Export global (accès depuis la console, les tests et les documents) */
if (typeof window !== 'undefined') {
  window.ModRecettes = ModRecettes;
}
