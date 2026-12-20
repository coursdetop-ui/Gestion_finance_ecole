/* =========================================================================
   MOTEUR DE RAPPORTS — construit les 12 rapports exigés sous une forme
   unique (head/body/foot) réutilisable pour l'aperçu HTML, le PDF, l'Excel
   et l'impression A4. Aucune donnée n'est simulée : tout vient de App.etat.
   ========================================================================= */
const Doc = (function () {
  const fcfa = U.fcfaLong;
  /** Neutralise les caractères typographiques mal rendus par jsPDF. */
  const txtPdf = (v) => String(v === null || v === undefined ? '' : v)
    .replace(/[\u2012\u2013\u2014\u2015\u2018\u2019\u201C\u201D\u2026\u0153\u0152\u20AC\u202F\u00A0\u2009\u2022]/g,
      (c) => ({ '\u2013': '-', '\u2014': '-', '\u2015': '-', '\u2018': "'", '\u2019': "'",
        '\u201C': '"', '\u201D': '"', '\u2026': '...', '\u0153': 'oe', '\u0152': 'OE',
        '\u20AC': 'EUR', '\u202F': ' ', '\u00A0': ' ', '\u2009': ' ', '\u2022': '-' }[c] || c));
  const total = (arr, f) => arr.reduce((s, x) => s + (Number(f(x)) || 0), 0);
  /** Date affichée quel que soit le format stocké (JJ/MM/AAAA, ISO, horodatage). */
  const dateLisible = (v) => {
    const iso = Calc.dateISO ? Calc.dateISO(v) : String(v || '').slice(0, 10);
    return iso ? U.fmtDate(iso) : '—';
  };
  const cleDate = (v) => (Calc.dateISO ? Calc.dateISO(v) : String(v || '').slice(0, 10));

  /* ---------------------- Helpers de données ---------------------- */
  function donnees() {
    const e = App.etat;
    return {
      etab: e.etablissement,
      annee: e.annee,
      annees: e.annees,
      classes: e.classes,
      eleves: e.eleves,
      paiements: e.paiements,
      recettes: e.recettes,
      depenses: e.depenses,
      soldeInitial: App.soldeInitial()
    };
  }

  function meta(d, periodeLabel) {
    return [
      { label: 'Établissement', valeur: d.etab.nom || '—' },
      { label: 'Année scolaire', valeur: App.anneeLibelle() || '—' },
      { label: 'Période concernée', valeur: periodeLabel },
      { label: 'Date de génération', valeur: `${U.fmtDate(U.todayISO())}` },
      { label: 'Code établissement', valeur: d.etab.code || '—' },
      { label: 'Généré par', valeur: Auth.nomCourant() }
    ];
  }

  function synthese(d, debut, fin) {
    return Calc.synthesePeriode(d.recettes, d.depenses, d.soldeInitial, debut, fin);
  }

  function lignesJournal(d, debut, fin) {
    const ec = Calc.ecrituresCaisse(d.recettes, d.depenses, d.soldeInitial);
    return ec.filter(l => Calc.dansPeriode(l.date, debut, fin));
  }

  /* ---------------------- 1. Rapport journalier ---------------------- */
  function journalier({ date }) {
    const d = donnees();
    const s = synthese(d, date, date);
    const ec = lignesJournal(d, date, date);
    return {
      cle: 'journalier',
      titre: 'Rapport journalier de caisse',
      sousTitre: `Journée du ${U.fmtDate(date)}`,
      meta: meta(d, U.fmtDate(date)),
      head: [['N° pièce', 'Libellé', 'Catégorie / Nature', 'Mode', 'Recette', 'Dépense']],
      body: ec.map(l => [
        l.numero, l.libelle || '—', l.categorie || '—', l.mode || '—',
        l.recette ? fcfa(l.recette) : '—', l.depense ? fcfa(l.depense) : '—'
      ]),
      foot: [['', `TOTAUX DU ${U.fmtDate(date)}`, '', '', fcfa(s.recettes), fcfa(s.depenses)]],
      resume: [
        { label: 'Total des recettes', valeur: fcfa(s.recettes) },
        { label: 'Total des dépenses', valeur: fcfa(s.depenses) },
        { label: 'Solde de fin de journée', valeur: fcfa(s.soldeFin), fort: true },
        { label: 'Nombre d’opérations', valeur: String(s.nbRecettes + s.nbDepenses) }
      ],
      synthese: { soldeDebut: s.soldeDebut, recettes: s.recettes, depenses: s.depenses, soldeFin: s.soldeFin },
      colonnesDroites: [4, 5]
    };
  }

  /* ---------------------- 2 à 5. Rapports périodiques ---------------------- */
  function periodique({ titre, sousTitre, debut, fin, cle }) {
    const d = donnees();
    const s = synthese(d, debut, fin);
    const ec = lignesJournal(d, debut, fin);
    const parCat = Calc.parCategorie(s.listeRecettes);
    const parNat = Calc.parNature(s.listeDepenses);
    const head = [['N° pièce', 'Date', 'Libellé', 'Catégorie / Nature', 'Recette', 'Dépense', 'Solde après']];
    const body = ec.length ? ec.map(l => [
      l.numero, U.fmtDate(l.date), l.libelle || '—', l.categorie || '—',
      l.recette ? fcfa(l.recette) : '—', l.depense ? fcfa(l.depense) : '—', fcfa(l.solde)
    ]) : [['—', '—', 'Aucune opération sur la période', '—', '—', '—', '—']];
    const foot = [['', '', 'TOTAUX', '', fcfa(s.recettes), fcfa(s.depenses), fcfa(s.soldeFin)]];
    const resume = [
      { label: 'Total des recettes', valeur: fcfa(s.recettes) },
      { label: 'Total des dépenses', valeur: fcfa(s.depenses) },
      { label: 'Solde de fin de période', valeur: fcfa(s.soldeFin), fort: true },
      { label: 'Recettes par catégorie', valeur: parCat.map(x => `${x.label} : ${fcfa(x.valeur)}`).join(' · ') || '—' },
      { label: 'Dépenses par nature', valeur: parNat.map(x => `${x.label} : ${fcfa(x.valeur)}`).join(' · ') || '—' }
    ];
    return {
      cle, titre, sousTitre, meta: meta(d, `${U.fmtDate(debut)} au ${U.fmtDate(fin)}`),
      head, body, foot, resume,
      synthese: { soldeDebut: s.soldeDebut, recettes: s.recettes, depenses: s.depenses, soldeFin: s.soldeFin },
      colonnesDroites: [4, 5, 6]
    };
  }

  /* ---------------------- 6. Inscriptions par classe ---------------------- */
  function inscriptionsParClasse() {
    const d = donnees();
    const lignes = d.classes.map(c => Calc.syntheseClasse(c, d.eleves, d.paiements));
    const tot = lignes.reduce((a, l) => ({
      effectif: a.effectif + l.effectif, exoneres: a.exoneres + l.exoneres,
      attendu: a.attendu + l.attendu, encaisse: a.encaisse + l.encaisse, reste: a.reste + l.reste
    }), { effectif: 0, exoneres: 0, attendu: 0, encaisse: 0, reste: 0 });
    return {
      cle: 'inscriptions-classe', titre: 'Rapport des inscriptions par classe',
      sousTitre: `État des effectifs et des contributions — ${App.anneeLibelle()}`,
      meta: meta(d, `Année scolaire ${App.anneeLibelle()}`),
      head: [['Classe', 'Effectif', 'Exonérés', 'Montant unitaire', 'Montant attendu', 'Encaissé', 'Reste à percevoir', 'Taux']],
      body: lignes.map(l => [
        l.nom, String(l.effectif), String(l.exoneres), fcfa(l.montantUnitaire),
        fcfa(l.attendu), fcfa(l.encaisse), fcfa(l.reste), `${l.taux} %`
      ]),
      foot: [['TOTAL', String(tot.effectif), String(tot.exoneres), '',
        fcfa(tot.attendu), fcfa(tot.encaisse), fcfa(tot.reste),
        `${tot.attendu ? Math.round(tot.encaisse / tot.attendu * 100) : 0} %`]],
      resume: [
        { label: 'Effectif total inscrit', valeur: String(tot.effectif) },
        { label: 'Montant total attendu', valeur: fcfa(tot.attendu) },
        { label: 'Montant encaissé', valeur: fcfa(tot.encaisse) },
        { label: 'Reste à percevoir', valeur: fcfa(tot.reste), fort: true }
      ],
      portee: 'annee',
      colonnesDroites: [3, 4, 5, 6, 7], colonnesCentre: [1, 2]
    };
  }

  /* ---------------------- 7. Attendu / encaissé / restant ---------------------- */
  function attenduEncaisseReste() {
    const d = donnees();
    const body = [];
    d.classes.forEach(c => {
      const eleves = d.eleves.filter(e => e.classeId === c.id)
        .sort((a, b) => String(a.nom).localeCompare(String(b.nom)));
      const s = Calc.syntheseClasse(c, d.eleves, d.paiements);
      if (!eleves.length) return;
      body.push([`CLASSE ${c.nom}`, '', '', '', '']);
      eleves.forEach(e => {
        const att = Calc.attenduEleve(e, c.montantUnitaire);
        const enc = Calc.encaisseEleve(d.paiements, e.id);
        body.push([
          `${e.numeroOrdre ? e.numeroOrdre + '. ' : ''}${e.prenom} ${e.nom}${e.exonere ? ' (exonéré)' : ''}`,
          fcfa(att), fcfa(enc), fcfa(Math.max(0, att - enc)),
          enc >= att && att > 0 ? 'Soldé' : (enc > 0 ? 'Partiel' : 'Impayé')
        ]);
      });
      body.push([`Sous-total ${c.nom}`, fcfa(s.attendu), fcfa(s.encaisse), fcfa(s.reste), `${s.taux} %`]);
    });
    const lignes = d.classes.map(c => Calc.syntheseClasse(c, d.eleves, d.paiements));
    const tAtt = total(lignes, l => l.attendu), tEnc = total(lignes, l => l.encaisse), tRes = total(lignes, l => l.reste);
    return {
      cle: 'attendu-encaisse-reste', titre: 'Rapport des sommes attendues, encaissées et restantes',
      sousTitre: `Situation détaillée par élève — ${App.anneeLibelle()}`,
      meta: meta(d, `Année scolaire ${App.anneeLibelle()}`),
      head: [['Élève / Classe', 'Montant attendu', 'Montant encaissé', 'Reste à payer', 'Statut']],
      body, foot: [['TOTAL GÉNÉRAL', fcfa(tAtt), fcfa(tEnc), fcfa(tRes), `${tAtt ? Math.round(tEnc / tAtt * 100) : 0} %`]],
      resume: [
        { label: 'Montant attendu', valeur: fcfa(tAtt) },
        { label: 'Montant encaissé', valeur: fcfa(tEnc) },
        { label: 'Reste à percevoir', valeur: fcfa(tRes), fort: true }
      ],
      portee: 'annee',
      colonnesDroites: [1, 2, 3], paysage: false
    };
  }

  /* ---------------------- 8. Dépenses détaillées ---------------------- */
  /**
   * Chaque pièce de dépense est suivie du DÉTAIL DE SES LIGNES d'articles
   * (désignation, quantité × prix unitaire, total de la ligne). Les lignes
   * de détail n'ont pas de numéro de pièce : elles sont donc automatiquement
   * écartées du contrôle de cohérence (somme des lignes = total du pied), qui
   * continue de porter sur les seuls montants des pièces.
   */
  function depensesDetail({ debut, fin }) {
    const d = donnees();
    const periode = Calc.filtrerPeriode(d.depenses, debut, fin);
    const liste = periode.filter(Calc.estValide)
      .sort((a, b) => cleDate(a.date).localeCompare(cleDate(b.date))
        || String(a.numero || '').localeCompare(String(b.numero || '')));
    const body = [];
    let nbArticles = 0;
    liste.forEach(x => {
      body.push([
        x.numero, dateLisible(x.date), x.nature || '—', x.fournisseur || '—',
        x.motif || '—', x.mode || '—', fcfa(x.montant)
      ]);
      (x.lignes || []).forEach(l => {
        nbArticles++;
        body.push([
          '', '', '', `    – ${l.designation || 'Article'}`,
          `${U.nombre(l.quantite)} × ${fcfa(l.prixUnitaire)}`, '',
          fcfa(Calc.totalLigne(l))
        ]);
      });
    });
    const tot = total(liste, x => x.montant);
    // Pièces enregistrées mais absentes du tableau : jamais masquées en silence.
    const horsPeriode = (d.depenses || [])
      .filter(x => Calc.estValide(x) && !Calc.dansPeriode(x.date, debut, fin));
    const annulees = periode.filter(Calc.estAnnulee);
    const resume = [
      { label: 'Nombre de dépenses', valeur: String(liste.length) },
      { label: 'Lignes d’articles détaillées', valeur: String(nbArticles) },
      { label: 'Total des dépenses', valeur: fcfa(tot), fort: true },
      { label: 'Pièces annulées exclues', valeur: String(annulees.length) }
    ];
    if (horsPeriode.length) {
      resume.push({
        alerte: true,
        label: `Pièces hors période, non incluses (${horsPeriode.length})`,
        valeur: `${fcfa(total(horsPeriode, x => x.montant))} — élargir la période pour les inclure`
      });
    }
    const autresAnnees = (App.etat && App.etat.depensesAutresAnnees) || [];
    if (autresAnnees.length) {
      resume.push({
        alerte: true,
        label: `Pièces d’une autre année scolaire (${autresAnnees.length})`,
        valeur: `${fcfa(total(autresAnnees.filter(Calc.estValide), x => x.montant))} — sélectionner l’année concernée`
      });
    }
    return {
      cle: 'depenses-detail', titre: 'Rapport détaillé des dépenses',
      sousTitre: `${U.fmtDate(debut)} au ${U.fmtDate(fin)}`,
      meta: meta(d, `${U.fmtDate(debut)} au ${U.fmtDate(fin)}`),
      head: [['N° pièce', 'Date', 'Nature', 'Fournisseur / Bénéficiaire', 'Motif / article', 'Quantité × prix', 'Montant']],
      body: body.length ? body : [['—', '—', '—', 'Aucune dépense sur la période', '—', '—', '0 F']],
      foot: [['', '', '', '', '', 'TOTAL', fcfa(tot)]],
      resume,
      colonnesDroites: [6], paysage: true, sousLignes: true
    };
  }

  /* ---------------------- 9. Dépenses par nature ---------------------- */
  function depensesParNature({ debut, fin }) {
    const d = donnees();
    const dep = Calc.filtrerPeriode(d.depenses, debut, fin).filter(Calc.estValide);
    const rep = Calc.parNature(dep);
    const tot = total(rep, x => x.valeur);
    return {
      cle: 'depenses-nature', titre: 'Rapport des dépenses par nature',
      sousTitre: `${U.fmtDate(debut)} au ${U.fmtDate(fin)}`,
      meta: meta(d, `${U.fmtDate(debut)} au ${U.fmtDate(fin)}`),
      head: [['Nature de la dépense', 'Nombre', 'Montant', 'Part']],
      body: rep.length ? rep.map(x => [
        x.label, String(dep.filter(y => (y.nature || 'Autres dépenses') === x.label).length),
        fcfa(x.valeur), `${tot ? Math.round(x.valeur / tot * 100) : 0} %`
      ]) : [['Aucune dépense', '0', '0 F', '0 %']],
      foot: [['TOTAL', String(dep.length), fcfa(tot), '100 %']],
      resume: [{ label: 'Total des dépenses', valeur: fcfa(tot), fort: true }],
      colonnesDroites: [1, 2, 3], colonnesCentre: [1]
    };
  }

  /* ---------------------- 10. Journal de caisse ---------------------- */
  function caisse({ debut, fin }) {
    const d = donnees();
    const s = synthese(d, debut, fin);
    const ec = lignesJournal(d, debut, fin);
    return {
      cle: 'caisse', titre: 'Rapport de caisse',
      sousTitre: `Journal chronologique avec solde progressif — ${U.fmtDate(debut)} au ${U.fmtDate(fin)}`,
      meta: meta(d, `${U.fmtDate(debut)} au ${U.fmtDate(fin)}`),
      head: [['Date', 'N° pièce', 'Libellé', 'Catégorie', 'Mode', 'Recettes', 'Dépenses', 'Solde']],
      body: ec.length ? ec.map(l => [
        U.fmtDate(l.date), l.numero, (l.libelle || '—') + (l.annulee ? ' [ANNULÉE]' : ''),
        l.categorie || '—', l.mode || '—',
        l.recette ? fcfa(l.recette) : '—', l.depense ? fcfa(l.depense) : '—', fcfa(l.solde)
      ]) : [['—', '—', 'Aucune opération', '—', '—', '—', '—', '—']],
      foot: [['', '', 'TOTAUX', '', '', fcfa(s.recettes), fcfa(s.depenses), fcfa(s.soldeFin)]],
      resume: [
        { label: 'Total recettes', valeur: fcfa(s.recettes) },
        { label: 'Total dépenses', valeur: fcfa(s.depenses) },
        { label: 'Solde de caisse', valeur: fcfa(s.soldeFin), fort: true },
        { label: 'Nombre d’opérations', valeur: String(s.nbRecettes + s.nbDepenses) }
      ],
      synthese: { soldeDebut: s.soldeDebut, recettes: s.recettes, depenses: s.depenses, soldeFin: s.soldeFin },
      colonnesDroites: [5, 6, 7], paysage: true
    };
  }

  /* ---------------------- 11. Récapitulatif recettes / dépenses ---------------------- */
  function recettesDepenses({ debut, fin }) {
    const d = donnees();
    const s = synthese(d, debut, fin);
    const parCat = Calc.parCategorie(s.listeRecettes);
    const parNat = Calc.parNature(s.listeDepenses);
    const body = [];
    body.push(['RECETTES', '', '']);
    parCat.forEach(x => body.push([`  ${x.label}`, fcfa(x.valeur), `${s.recettes ? Math.round(x.valeur / s.recettes * 100) : 0} %`]));
    body.push(['  Total des recettes', fcfa(s.recettes), '']);
    body.push(['', '', '']);
    body.push(['DÉPENSES', '', '']);
    parNat.forEach(x => body.push([`  ${x.label}`, fcfa(x.valeur), `${s.depenses ? Math.round(x.valeur / s.depenses * 100) : 0} %`]));
    body.push(['  Total des dépenses', fcfa(s.depenses), '']);
    body.push(['', '', '']);
    body.push(['RÉSULTAT DE LA PÉRIODE (recettes − dépenses)', fcfa(s.recettes - s.depenses), '']);
    body.push(['SOLDE DISPONIBLE EN FIN DE PÉRIODE', fcfa(s.soldeFin), '']);
    return {
      cle: 'recettes-depenses', titre: 'Rapport récapitulatif des recettes et dépenses',
      sousTitre: `${U.fmtDate(debut)} au ${U.fmtDate(fin)}`,
      meta: meta(d, `${U.fmtDate(debut)} au ${U.fmtDate(fin)}`),
      head: [['Rubrique', 'Montant', 'Part']],
      body, foot: null,
      resume: [
        { label: 'Recettes', valeur: fcfa(s.recettes) },
        { label: 'Dépenses', valeur: fcfa(s.depenses) },
        { label: 'Solde de fin', valeur: fcfa(s.soldeFin), fort: true }
      ],
      synthese: { soldeDebut: s.soldeDebut, recettes: s.recettes, depenses: s.depenses, soldeFin: s.soldeFin },
      colonnesDroites: [1, 2]
    };
  }

  /* ---------------------- 12. Clôture financière ---------------------- */
  function cloture({ debut, fin, observations = '' }) {
    const d = donnees();
    const s = synthese(d, debut, fin);
    const parCat = Calc.parCategorie(s.listeRecettes);
    const parNat = Calc.parNature(s.listeDepenses);
    const ec = lignesJournal(d, debut, fin);
    const dernierSolde = ec.length ? fcfa(ec[ec.length - 1].solde) : '—';
    const body = [];
    body.push(['1. SITUATION GÉNÉRALE', '', '']);
    body.push(['   Total des recettes encaissées', fcfa(s.recettes), String(s.nbRecettes)]);
    body.push(['   Total des dépenses payées', fcfa(s.depenses), String(s.nbDepenses)]);
    body.push(['   Solde disponible à la clôture', fcfa(s.soldeFin), '']);
    body.push(['', '', '']);
    body.push(['2. DÉTAIL DES RECETTES PAR CATÉGORIE', '', '']);
    parCat.forEach(x => body.push([`   ${x.label}`, fcfa(x.valeur), '']));
    body.push(['', '', '']);
    body.push(['3. DÉTAIL DES DÉPENSES PAR NATURE', '', '']);
    parNat.forEach(x => body.push([`   ${x.label}`, fcfa(x.valeur), '']));
    body.push(['', '', '']);
    body.push(['4. CONTRÔLE DE CAISSE', '', '']);
    body.push(['   Solde théorique (calculé)', fcfa(s.soldeFin), '']);
    body.push(['   Solde constaté en caisse', '________________', '']);
    body.push(['   Écart éventuel', '________________', '']);
    if (observations) { body.push(['', '', '']); body.push(['5. OBSERVATIONS', observations, '']); }
    return {
      cle: 'cloture', titre: 'Rapport de clôture financière',
      sousTitre: `Arrêté de caisse du ${U.fmtDate(debut)} au ${U.fmtDate(fin)}`,
      meta: meta(d, `${U.fmtDate(debut)} au ${U.fmtDate(fin)}`),
      head: [['Rubrique', 'Montant', 'Détail']],
      body, foot: null,
      resume: [
        { label: 'Solde de clôture', valeur: fcfa(s.soldeFin), fort: true },
        { label: 'Dernière opération enregistrée', valeur: ec.length ? `${ec[ec.length - 1].numero} (${U.fmtDate(ec[ec.length - 1].date)})` : '—' },
        { label: 'Solde après dernière opération', valeur: dernierSolde }
      ],
      synthese: { soldeDebut: s.soldeDebut, recettes: s.recettes, depenses: s.depenses, soldeFin: s.soldeFin },
      colonnesDroites: [1],
      signatures: ['Le Directeur', 'Le Gestionnaire financier', 'Le Président du CGE', 'Le Contrôleur']
    };
  }

  /* ---------------------- 4 bis. Évolution annuelle ---------------------- */
  function evolution({ debut, fin, titre }) {
    const d = donnees();
    const mois = Calc.evolutionMensuelle(d.recettes, d.depenses, d.soldeInitial,
      String(debut).slice(0, 7), String(fin).slice(0, 7));
    // Tableau simplifié : mois, recettes, dépenses et reste du mois.
    // Les colonnes « Résultat » (redondante) et « Solde cumulé » ont été retirées.
    const body = mois.map(m => [U.annee(m.mois), fcfa(m.recettes), fcfa(m.depenses),
      fcfa(m.recettes - m.depenses)]);
    const totR = total(mois, m => m.recettes), totD = total(mois, m => m.depenses);
    return {
      cle: 'evolution', titre: titre || 'Évolution mensuelle des recettes et dépenses',
      sousTitre: `${U.fmtDate(debut)} au ${U.fmtDate(fin)}`,
      meta: meta(d, `${U.fmtDate(debut)} au ${U.fmtDate(fin)}`),
      head: [['Mois', 'Recettes', 'Dépenses', 'Reste']],
      body, foot: [['TOTAL', fcfa(totR), fcfa(totD), fcfa(totR - totD)]],
      resume: [
        { label: 'Recettes de la période', valeur: fcfa(totR) },
        { label: 'Dépenses de la période', valeur: fcfa(totD) },
        { label: 'Reste de la période', valeur: fcfa(totR - totD), fort: true }
      ],
      synthese: { soldeDebut: 0, recettes: totR, depenses: totD, soldeFin: totR - totD },
      colonnesDroites: [1, 2, 3]
    };
  }

  /* ---------------------- Catalogue des 12 rapports ---------------------- */
  const CATALOGUE = [
    { cle: 'journalier', groupe: 'Rapports périodiques', titre: 'Rapport journalier', desc: 'Toutes les opérations d’une journée, avec le solde de fin de journée.', icone: '📅' },
    { cle: 'hebdomadaire', groupe: 'Rapports périodiques', titre: 'Rapport hebdomadaire', desc: 'Semaine du lundi au dimanche.', icone: '🗓️' },
    { cle: 'mensuel', groupe: 'Rapports périodiques', titre: 'Rapport mensuel', desc: 'Opérations du mois sélectionné.', icone: '📆' },
    { cle: 'annuel', groupe: 'Rapports périodiques', titre: 'Rapport annuel (année civile)', desc: 'Du 1er janvier au 31 décembre.', icone: '📈' },
    { cle: 'scolaire', groupe: 'Rapports périodiques', titre: 'Rapport par année scolaire', desc: 'Du début à la fin de l’année scolaire.', icone: '🎓' },
    { cle: 'inscriptions-classe', groupe: 'Inscriptions', titre: 'Rapport des inscriptions par classe', desc: 'Effectifs, montants attendus, encaissés et restants.', icone: '👦' },
    { cle: 'attendu-encaisse-reste', groupe: 'Inscriptions', titre: 'Sommes attendues / encaissées / restantes', desc: 'Situation détaillée élève par élève.', icone: '🧾' },
    { cle: 'depenses-detail', groupe: 'Dépenses', titre: 'Rapport détaillé des dépenses', desc: 'Toutes les pièces de la période, avec le détail de chaque ligne d’article.', icone: '🧮' },
    { cle: 'depenses-nature', groupe: 'Dépenses', titre: 'Rapport des dépenses par nature', desc: 'Répartition et parts de chaque nature.', icone: '📊' },
    { cle: 'caisse', groupe: 'Caisse', titre: 'Rapport de caisse', desc: 'Journal chronologique avec solde progressif.', icone: '📒' },
    { cle: 'recettes-depenses', groupe: 'Caisse', titre: 'Récapitulatif recettes / dépenses', desc: 'Synthèse par catégorie et par nature.', icone: '⚖️' },
    { cle: 'cloture', groupe: 'Caisse', titre: 'Rapport de clôture financière', desc: 'Arrêté de caisse avec espace de signatures.', icone: '✅' }
  ];

  /**
   * Construit un rapport à partir de sa clé et des paramètres de période.
   * Depuis la version 1.7.2, le rapport n'embarque plus de bloc « contrôle de
   * cohérence » : les documents (aperçu, PDF, Excel, impression A4) se
   * terminent par les totaux puis les emplacements de signature.
   * `params.controles === true` permet à l'écran Rapports de récupérer le
   * diagnostic sans l'imprimer (outil de contrôle des données).
   */
  function construire(cle, params = {}) {
    const rapport = construireBrut(cle, params);
    // Depuis la 1.7.2, le bloc « contrôle de cohérence » n'est plus imprimé dans
    // les rapports : le document se termine par les totaux puis les signatures.
    // L'outil de contrôle des données reste disponible dans l'écran Rapports.
    if (params.controles === true && typeof Controles !== 'undefined') {
      const analyse = Controles.analyser(App.etat);
      const verification = Controles.verifierRapport(rapport, App.etat);
      rapport.controles = { analyse, verification, controleLe: new Date().toISOString() };
      rapport.fraicheur = new Date().toISOString();
    }
    return rapport;
  }

  function construireBrut(cle, params = {}) {
    const aujourdhui = params.date || U.todayISO();
    // Période par défaut : l'année scolaire en cours. Un rapport ne doit pas
    // masquer en silence les opérations d'un autre mois (régression corrigée).
    const anneeScolaire = (typeof App !== 'undefined' && App.etat && App.etat.annee) || {};
    const libelle = (typeof App !== 'undefined' && App.anneeLibelle) ? App.anneeLibelle() : '';
    const debutDefaut = anneeScolaire.dateDebut
      || (libelle ? `${libelle.slice(0, 4)}-10-01` : U.debutMois(aujourdhui));
    const finDefaut = anneeScolaire.dateFin
      || (libelle ? `${libelle.slice(5)}-07-31` : U.finMois(aujourdhui));
    const debut = params.debut || debutDefaut;
    const fin = params.fin || finDefaut;
    switch (cle) {
      case 'journalier': return journalier({ date: aujourdhui });
      case 'hebdomadaire': {
        const d = params.date || aujourdhui;
        return periodique({ cle, titre: 'Rapport hebdomadaire', sousTitre: 'Semaine du ' + U.fmtDate(U.debutSemaine(d)) + ' au ' + U.fmtDate(U.finSemaine(d)), debut: U.debutSemaine(d), fin: U.finSemaine(d) });
      }
      case 'mensuel': {
        const base = params.mois ? params.mois + '-01' : aujourdhui;
        return periodique({ cle, titre: 'Rapport mensuel', sousTitre: U.annee(String(base).slice(0, 7)), debut: U.debutMois(base), fin: U.finMois(base) });
      }
      case 'annuel': {
        const a = params.anneeCivile || aujourdhui.slice(0, 4);
        return evolution({ debut: `${a}-01-01`, fin: `${a}-12-31`, titre: `Rapport annuel ${a}` });
      }
      case 'scolaire': {
        const an = App.etat.annee;
        return periodique({
          cle, titre: 'Rapport de l’année scolaire', sousTitre: `Année scolaire ${App.anneeLibelle()}`,
          debut: (an && an.dateDebut) || `${App.anneeLibelle().slice(0, 4)}-10-01`,
          fin: (an && an.dateFin) || `${App.anneeLibelle().slice(5)}-07-31`
        });
      }
      case 'inscriptions-classe': return inscriptionsParClasse();
      case 'attendu-encaisse-reste': return attenduEncaisseReste();
      case 'depenses-detail': return depensesDetail({ debut, fin });
      case 'depenses-nature': return depensesParNature({ debut, fin });
      case 'caisse': return caisse({ debut, fin });
      case 'recettes-depenses': return recettesDepenses({ debut, fin });
      case 'cloture': return cloture({ debut, fin, observations: params.observations });
      default: throw new Error('Rapport inconnu : ' + cle);
    }
  }

  /**
   * Lignes de synthèse autorisées dans un document (1.7.2).
   * Le bas du tableau ne garde que les totaux et les signatures : les lignes
   * de synthèse purement descriptives ne sont plus imprimées. Seules les
   * alertes de données (pièces hors période, pièces d'une autre année) sont
   * conservées, car une donnée ne doit jamais être écartée en silence.
   */
  function resumeDocument(rapport) {
    return (rapport.resume || []).filter(r => r && r.alerte);
  }

  /* ---------------------- Sorties ---------------------- */
  function versExcel(rapport) {
    const aoa = [];
    aoa.push([rapport.titre]);
    (rapport.meta || []).forEach(m => aoa.push([m.label, m.valeur]));
    aoa.push([]);
    aoa.push(...(rapport.head || []));
    aoa.push(...(rapport.body || []));
    if (rapport.foot) aoa.push(...rapport.foot);
    const alertes = resumeDocument(rapport);
    if (alertes.length) {
      aoa.push([]);
      alertes.forEach(r => aoa.push([r.label, r.valeur]));
    }
    Export.excel({
      nom: rapport.titre,
      feuilles: [{
        nom: rapport.titre.substring(0, 28),
        titre: rapport.titre,
        aoa,
        largeurs: [42, 20, 20, 22, 22, 18, 18, 18]
      }]
    });
  }

  function versPDF(rapport) {
    Export.pdfDocument({
      titre: rapport.titre,
      sousTitre: rapport.sousTitre,
      meta: rapport.meta,
      head: rapport.head,
      body: rapport.body,
      foot: rapport.foot,
      resume: resumeDocument(rapport),
      signatures: true,
      roles: rapport.signatures,
      colonnesDroites: rapport.colonnesDroites,
      colonnesCentre: rapport.colonnesCentre,
      paysage: rapport.paysage,
      sousLignes: !!rapport.sousLignes,
      avantSignatures: null,   // plus de bloc de contrôle dans les rapports (1.7.2)
      nomFichier: rapport.titre
    });
  }

  /** Page A4 complète (HTML) d'un rapport — utilisée pour l'impression et les tests. */
  function pageHtml(rapport) {
    const e = App.etab ? App.etat.etablissement : (App.etat.etablissement || {});
    // L'en-tête est une liste de lignes (chaque ligne = tableau de libellés).
    // On tolère aussi une simple liste de libellés (une seule ligne).
    const headBrut = rapport.head || [];
    const head = headBrut.length && !Array.isArray(headBrut[0]) ? [headBrut] : headBrut;
    const body = rapport.body || [];
    const foot = rapport.foot || null;
    const signatures = rapport.signatures || ['Le Directeur', 'Le Gestionnaire financier', 'Le Président du CGE'];
    const html = `<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8">
      <title>${U.esc(rapport.titre)}</title>
      <style>
        @page { size: A4 ${rapport.paysage ? 'landscape' : 'portrait'}; margin: 12mm; }
        body { font-family: system-ui, Arial, sans-serif; font-size: 9.6pt; color: #14231b; margin: 0; }
        .entete { border-bottom: 2px solid #0b6b3a; padding-bottom: 6px; margin-bottom: 10px; }
        ${Entete.STYLE}
        h1 { font-size: 12.5pt; text-align:center; margin: 8px 0 2px; }
        h2 { font-size: 9.5pt; text-align:center; font-weight:600; color:#5c6b63; margin: 0 0 8px; }
        .meta { display:grid; grid-template-columns: repeat(2, 1fr); gap:2px 12px; font-size:8pt; color:#3c4b42; margin-bottom:8px; }
        .meta b { color:#14231b; }
        table { width:100%; border-collapse: collapse; font-size: 8.2pt; }
        th, td { border: 1px solid #cfd8d2; padding: 3.4px 5px; }
        th { background: #0b6b3a; color:#fff; text-align:left; font-size:7.8pt; }
        tfoot td { background:#eef3f0; font-weight:800; }
        tr.sous-ligne td { background:#fafcfa; color:#3c4b42; font-style: italic; font-size: 7.8pt; }
        .resume { margin-top: 10px; font-size: 8.6pt; }
        .resume.alerte { border-left: 2px solid #b3261e; padding-left: 6px; color:#7a2e28; }
        .resume div { padding: 2px 0; }
        .resume .fort { font-weight: 800; border-top: 1px solid #99a; margin-top:4px; padding-top:4px; }
        .sign { display:flex; gap: 12px; margin-top: 24px; }
        .sign div { flex:1; text-align:center; font-size:8pt; color:#3c4b42; }
        .sign div span { display:block; border-top: 1px solid #7a8a80; margin-top: 26px; padding-top: 4px; }
      </style></head><body>
      <div class="entete">${Entete.blocHtml({ etablissement: e })}</div>
      <h1>${U.esc(rapport.titre.toUpperCase())}</h1>
      <h2>${U.esc(rapport.sousTitre || '')}</h2>
      <div class="meta">${(rapport.meta || []).map(m => `<div><b>${U.esc(m.label)} :</b> ${U.esc(m.valeur)}</div>`).join('')}</div>
      <table><thead>${head.map(ligne => `<tr>${ligne.map(c => `<th>${U.esc(c)}</th>`).join('')}</tr>`).join('')}</thead>
      <tbody>${body.map(r => `<tr${r[0] === '' ? ' class="sous-ligne"' : ''}>${r.map(c => `<td>${U.esc(c)}</td>`).join('')}</tr>`).join('')}</tbody>
      ${foot ? `<tfoot>${foot.map(r => `<tr>${r.map(c => `<td>${U.esc(c)}</td>`).join('')}</tr>`).join('')}</tfoot>` : ''}</table>
      ${(function () {
        const alertes = resumeDocument(rapport);
        if (!alertes.length) return '';
        return `<div class="resume alerte">${alertes.map(r => `<div><b>${U.esc(r.label)} :</b> ${U.esc(r.valeur)}</div>`).join('')}</div>`;
      })()}
      <div class="sign">${signatures.map(s => `<div>${U.esc(s)}<span>Nom, date et signature</span></div>`).join('')}</div>
      </body></html>`;
    return html;
  }

  /** Impression A4 : construit la page dédiée puis lance l'impression. */
  function imprimer(rapport) {
    // Navigateur : impression dans une iframe (pas de fenêtre surgissante).
    // Android : dialogue d'impression du système via le greffon Documents.
    return Livraison.imprimerHtml(pageHtml(rapport), rapport.titre);
  }

  return { CATALOGUE, construire, versExcel, versPDF, pageHtml, imprimer, donnees, synthese, lignesJournal };
})();

/* Export global (accès depuis la console, les tests et les documents) */
if (typeof window !== 'undefined') {
  window.Doc = Doc;
}
