/* =========================================================================
   DOCUMENTS — génération PDF (jsPDF + AutoTable) et Excel (SheetJS)
   Bibliothèques embarquées dans www/vendor : fonctionnement hors ligne total.
   Chaque document porte l'en-tête de l'établissement, la période, la date de
   génération, les totaux, les signatures et le pied de page légal (APP.copyright).
   ========================================================================= */
const Export = (function () {
  const VERT = [11, 107, 58];
  const GRIS = [92, 107, 99];
  const ROUGE = [179, 38, 30];

  /**
   * Les polices standard de jsPDF (Helvetica/Courier, encodage WinAnsi) ne
   * savent pas afficher certains caractères typographiques : ils seraient
   * purement supprimés du PDF (« — » devenait un espace). On les remplace par
   * un équivalent visuel afin que le copyright et les textes restent lisibles
   * et identiques à l'écran.
   */
  const EQUIVALENTS = {
    '\u2014': '-', '\u2013': '-', '\u2012': '-', '\u2015': '-',
    '\u2019': "'", '\u2018': "'", '\u201C': '"', '\u201D': '"',
    '\u2026': '...', '\u0153': 'oe', '\u0152': 'OE', '\u20AC': 'EUR',
    '\u202F': ' ', '\u00A0': ' ', '\u2009': ' ', '\u2022': '-'
  };
  function txt(valeur) {
    return String(valeur === null || valeur === undefined ? '' : valeur)
      .replace(/[\u2012\u2013\u2014\u2015\u2018\u2019\u201C\u201D\u2026\u0153\u0152\u20AC\u202F\u00A0\u2009\u2022]/g,
        (c) => EQUIVALENTS[c] || c);
  }

  function etab() {
    const e = (window.App && App.etat && App.etat.etablissement) || {};
    return {
      nom: e.nom || 'École',
      code: e.code || '',
      inspection: e.inspection || '',
      commune: e.commune || '',
      departement: e.departement || '',
      region: e.region || '',
      directeur: e.directeur || '',
      gestionnaire: e.gestionnaire || '',
      telephone: e.telephone || '',
      adresse: e.adresse || '',
      logo: e.logo || '',
      anneeScolaire: (window.App && App.etat && App.etat.annee && App.etat.annee.libelle) || e.anneeScolaire || ''
    };
  }
  function nomFichier(base, ext) {
    return `${U.slug(base)}_${U.todayISO()}.${ext}`;
  }

  /* =========================== PDF =========================== */
  function nouveauDoc({ paysage = false } = {}) {
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: paysage ? 'landscape' : 'portrait' });
    // Métadonnées du document
    doc.setProperties({
      title: `${APP.nom} — ${APP.version}`,
      subject: 'Document financier scolaire',
      author: APP.developpeur,
      creator: `${APP.nom} v${APP.version}`
    });
    return doc;
  }

  /**
   * En-tête officiel de l'établissement — A4 portrait (210 mm).
   * Disposition : [drapeau du Sénégal] à gauche, emblème du Ministère à droite,
   * informations administratives et NOM DE L'ÉCOLE au centre (gros et gras).
   */
  function entete(doc, titre, sousTitre = '', meta = []) {
    const e = etab();
    const L = doc.internal.pageSize.getWidth();
    const marge = 14;
    const H_IMAGE = 17;          // hauteur commune des deux images (mm)
    const L_DRAPEAU = 25.5;      // drapeau 3:2
    const L_LOGO = 24;           // emblème presque carré
    let y = 12;

    // ---- Images de part et d'autre ----
    const img = (window.Entete && Entete.images()) || {};
    if (img.drapeau) {
      try { doc.addImage(img.drapeau, 'PNG', marge, y, L_DRAPEAU, H_IMAGE, undefined, 'FAST'); }
      catch (err) { /* image illisible : on continue sans */ }
    }
    if (img.logo) {
      try { doc.addImage(img.logo, 'PNG', L - marge - L_LOGO, y, L_LOGO, H_IMAGE, undefined, 'FAST'); }
      catch (err) { /* idem */ }
    }

    // ---- Bloc central ----
    const centre = L / 2;
    const largeurCentre = L - 2 * marge - 2 * (L_DRAPEAU + 4);
    const xCentre = centre - largeurCentre / 2;
    let yTexte = y + 4.2;

    doc.setFont('helvetica', 'bold'); doc.setFontSize(9.2); doc.setTextColor(...VERT);
    doc.text('RÉPUBLIQUE DU SÉNÉGAL', centre, yTexte, { align: 'center' });
    yTexte += 4;

    doc.setFont('helvetica', 'normal'); doc.setFontSize(7.4); doc.setTextColor(...GRIS);
    doc.text(txt('Ministère de l’Éducation nationale'), centre, yTexte, { align: 'center' });
    yTexte += 6;

    // Nom de l'école : gros et gras, réduit automatiquement s'il est très long
    let tailleNom = 15;
    doc.setFont('helvetica', 'bold');
    let lignesNom = [];
    do {
      doc.setFontSize(tailleNom);
      lignesNom = doc.splitTextToSize(txt(String(e.nom || 'École').toUpperCase()), largeurCentre);
      if (lignesNom.length > 2 && tailleNom > 9) tailleNom -= 0.5;
      else break;
    } while (tailleNom > 9);
    doc.setTextColor(20, 35, 27);
    lignesNom.slice(0, 3).forEach((ligne, i) => {
      doc.text(ligne, centre, yTexte + i * (tailleNom * 0.42), { align: 'center' });
    });
    yTexte += (lignesNom.slice(0, 3).length - 1) * (tailleNom * 0.42) + 5;

    // Informations administratives
    const lignesEtab = [];
    if (e.code) lignesEtab.push(`Code : ${e.code}`);
    if (e.inspection) lignesEtab.push(`Inspection : ${e.inspection}`);
    if (e.commune || e.departement || e.region) {
      lignesEtab.push([e.commune, e.departement, e.region].filter(Boolean).join(' / '));
    }
    if (e.telephone) lignesEtab.push(`Tél. : ${e.telephone}`);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(7.4); doc.setTextColor(...GRIS);
    if (lignesEtab.length) {
      const infos = doc.splitTextToSize(txt(lignesEtab.join('  ·  ')), largeurCentre);
      infos.slice(0, 2).forEach((ligne, i) => doc.text(ligne, centre, yTexte + i * 3.6, { align: 'center' }));
      yTexte += (Math.min(infos.length, 2) - 1) * 3.6 + 2;
    }

    y = Math.max(yTexte + 2, y + H_IMAGE + 2);
    doc.setDrawColor(...VERT); doc.setLineWidth(0.6);
    doc.line(marge, y, L - marge, y);
    y += 7;

    // ---- Titre du document ----
    doc.setFont('helvetica', 'bold'); doc.setFontSize(13.5); doc.setTextColor(20, 35, 27);
    doc.text(txt(titre.toUpperCase()), centre, y, { align: 'center', maxWidth: L - 2 * marge });
    y += 5.5;
    if (sousTitre) {
      doc.setFont('helvetica', 'normal'); doc.setFontSize(9.5); doc.setTextColor(...GRIS);
      doc.text(txt(sousTitre), centre, y, { align: 'center' });
      y += 5;
    }

    // ---- Métadonnées sur deux colonnes ----
    if (meta.length) {
      doc.setFontSize(8.6); doc.setTextColor(...GRIS);
      const colW = (L - 2 * marge) / 2;
      meta.forEach((m, i) => {
        const x = marge + (i % 2) * colW;
        const yy = y + Math.floor(i / 2) * 4.4;
        const etiquette = txt(`${m.label} :`);
        doc.setFont('helvetica', 'bold');
        doc.text(etiquette, x, yy);
        const largeurEtiquette = doc.getTextWidth(etiquette);
        doc.setFont('helvetica', 'normal');
        doc.text(txt(String(m.valeur || '—')), x + largeurEtiquette + 1.6, yy);
      });
      y += Math.ceil(meta.length / 2) * 4.4 + 1.5;
    }
    doc.setDrawColor(219, 227, 222); doc.setLineWidth(0.2);
    doc.line(marge, y, L - marge, y);
    return { y: y + 4, marge, largeur: L - 2 * marge, pageL: L };
  }

  /**
   * Numérotation des pages (1.7.2).
   * Le bas des documents ne porte plus que les signatures : plus de mention
   * de copyright, « Développé par… » ni « Généré le… ». Seul le numéro de page
   * est conservé, et uniquement quand le document compte plusieurs pages.
   */
  function piedDePage(doc) {
    const pages = doc.internal.getNumberOfPages();
    if (pages < 2) return;
    const L = doc.internal.pageSize.getWidth();
    const H = doc.internal.pageSize.getHeight();
    for (let i = 1; i <= pages; i++) {
      doc.setPage(i);
      doc.setFont('helvetica', 'normal'); doc.setFontSize(7.4); doc.setTextColor(...GRIS);
      doc.text(`Page ${i}/${pages}`, L - 14, H - 10, { align: 'right' });
    }
  }

  function blocSignatures(doc, y, roles) {
    const L = doc.internal.pageSize.getWidth();
    const H = doc.internal.pageSize.getHeight();
    const liste = roles && roles.length ? roles : ['Le Directeur', 'Le Gestionnaire financier', 'Le Président du CGE'];
    if (y + 34 > H - 18) { doc.addPage(); y = 24; }
    const largeur = (L - 28) / liste.length;
    doc.setFontSize(8.4); doc.setTextColor(...GRIS); doc.setFont('helvetica', 'normal');
    liste.forEach((r, i) => {
      const x = 14 + i * largeur;
      doc.text(r, x + largeur / 2, y, { align: 'center' });
      doc.setDrawColor(150, 165, 157);
      doc.line(x + 6, y + 16, x + largeur - 6, y + 16);
      doc.setFontSize(7); doc.text('Nom, date et signature', x + largeur / 2, y + 19.5, { align: 'center' });
      doc.setFontSize(8.4);
    });
    return y + 26;
  }

  /** Normalise chaque cellule de tableau (aucun caractère perdu dans le PDF). */
  const normaliserCellules = {
    didParseCell: (data) => {
      if (typeof data.cell.raw === 'string') data.cell.text = [txt(data.cell.raw)];
      else if (typeof data.cell.raw === 'number') data.cell.text = [String(data.cell.raw)];
    }
  };

  const stylesTable = {
    theme: 'grid',
    didParseCell: normaliserCellules.didParseCell,
    styles: { font: 'helvetica', fontSize: 8.4, cellPadding: 1.7, overflow: 'linebreak', textColor: [30, 45, 36], lineColor: [219, 227, 222], lineWidth: 0.15 },
    headStyles: { fillColor: VERT, textColor: [255, 255, 255], fontStyle: 'bold', fontSize: 8.2, halign: 'left' },
    footStyles: { fillColor: [240, 245, 242], textColor: [20, 35, 27], fontStyle: 'bold', fontSize: 8.4 },
    alternateRowStyles: { fillColor: [250, 252, 251] },
    margin: { left: 14, right: 14 }
  };

  /**
   * Document PDF tabulaire générique.
   * options : { titre, sousTitre, meta, head, body, foot, apresTableau, signatures, paysage,
   *             colonnesDroites:[index], nomFichier }
   */
  function pdfDocument(o) {
    const doc = nouveauDoc({ paysage: !!o.paysage });
    let { y, marge, largeur, pageL } = entete(doc, o.titre, o.sousTitre, o.meta || []);
    if (o.intro) {
      doc.setFontSize(8.8); doc.setTextColor(60, 75, 66); doc.setFont('helvetica', 'normal');
      const lignes = doc.splitTextToSize(o.intro, largeur);
      doc.text(txt(lignes), marge, y); y += lignes.length * 4.2 + 2;
    }
    const columnStyles = {};
    (o.colonnesDroites || []).forEach(i => { columnStyles[i] = { halign: 'right' }; });
    (o.colonnesCentre || []).forEach(i => { columnStyles[i] = { halign: 'center' }; });

    doc.autoTable({
      ...stylesTable,
      head: o.head,
      body: o.body,
      foot: o.foot,
      startY: y,
      columnStyles,
      // Lignes de détail (dépenses) : sans numéro de pièce → gris italique
      didParseCell: o.sousLignes ? (data) => {
        if (data.section !== 'body') return;
        const brut = data.row && data.row.raw ? data.row.raw : [];
        if (String(brut[0] === undefined || brut[0] === null ? '' : brut[0]).trim() === '') {
          data.cell.styles.fontStyle = 'italic';
          data.cell.styles.textColor = [92, 107, 99];
          data.cell.styles.fontSize = 7.6;
        }
      } : undefined,
      didDrawPage: (data) => { /* marges gérées globalement */ },
      margin: { left: 14, right: 14, top: 14, bottom: 20 }
    });
    y = doc.lastAutoTable.finalY + 6;

    if (o.resume && o.resume.length) {
      doc.setFontSize(9); doc.setTextColor(20, 35, 27);
      const H = doc.internal.pageSize.getHeight();
      if (y + o.resume.length * 5.4 + 6 > H - 20) { doc.addPage(); y = 22; }
      o.resume.forEach(r => {
        doc.setFont('helvetica', 'bold');
        doc.text(txt(`${r.label} :`), 14, y);
        doc.setFont('helvetica', r.fort ? 'bold' : 'normal');
        doc.text(txt(String(r.valeur)), 14 + 62, y);
        y += 5.4;
      });
      y += 2;
    }
    if (o.avantSignatures) { y = o.avantSignatures(doc, y) || y; }
    if (o.apresTableau) { y = o.apresTableau(doc, y) || y; }
    if (o.signatures) {
      y = blocSignatures(doc, y + 8, o.roles);
    }
    piedDePage(doc);
    Livraison.pdf(doc, nomFichier(o.nomFichier || o.titre, 'pdf'), o.titre || 'Document PDF');
    return doc;
  }

  /* ---------------- Reçu d'encaissement ---------------- */
  function recuPDF(paiement, eleve, classe, options = {}) {
    const doc = nouveauDoc();
    const L = doc.internal.pageSize.getWidth();
    let { y } = entete(doc, 'Reçu d’encaissement', `N° ${paiement.numeroRecu}`, [
      { label: 'Date', valeur: U.fmtDate(paiement.date) },
      { label: 'Année scolaire', valeur: paiement.anneeLibelle || etab().anneeScolaire },
      { label: 'Mode de paiement', valeur: paiement.mode || 'Espèces' },
      { label: 'Reçu par', valeur: paiement.creePar || '—' }
    ]);
    doc.autoTable({
      ...stylesTable, startY: y,
      head: [['Désignation', 'Détail']],
      body: [
        ['Élève', `${eleve ? eleve.prenom + ' ' + eleve.nom : '—'}${eleve && eleve.numeroOrdre ? ' (n° ' + eleve.numeroOrdre + ')' : ''}`],
        ['Classe', classe ? classe.nom : '—'],
        ['Montant attendu', U.fcfaLong(eleve ? Calc.attenduEleve(eleve, classe ? classe.montantUnitaire : 0) : 0)],
        ['Montant encaissé', U.fcfaLong(paiement.montant)],
        ['Type de paiement', paiement.type === 'exceptionnelle' ? 'Contribution exceptionnelle' : (paiement.type === 'partiel' ? 'Paiement partiel' : 'Contribution scolaire')],
        ['Référence externe', paiement.reference || '—'],
        ['Observation', paiement.observation || '—']
      ],
      columnStyles: { 1: { fontStyle: 'bold' } }
    });
    y = doc.lastAutoTable.finalY + 8;
    doc.setDrawColor(...VERT); doc.setLineWidth(0.4);
    doc.roundedRect(14, y, L - 28, 22, 2, 2);
    doc.setFont('helvetica', 'bold'); doc.setFontSize(10); doc.setTextColor(...VERT);
    doc.text('MONTANT REÇU', 20, y + 8);
    doc.setFontSize(15); doc.text(U.fcfaLong(paiement.montant), L - 20, y + 14, { align: 'right' });
    y += 30;
    doc.setFont('helvetica', 'italic'); doc.setFontSize(8.4); doc.setTextColor(...GRIS);
    doc.text(txt('Ce reçu est établi en un seul original. Il ne vaut qu’accompagné du cachet de l’établissement.'), 14, y);
    y += 6;
    doc.setFont('helvetica', 'normal');
    doc.text(txt('Signature de l’encaissant'), 40, y + 12, { align: 'center' });
    doc.text(txt('Cachet de l’école'), L - 40, y + 12, { align: 'center' });
    doc.setDrawColor(150, 165, 157);
    doc.line(18, y + 10, 62, y + 10); doc.line(L - 62, y + 10, L - 18, y + 10);
    piedDePage(doc);
    const nomRecu = nomFichier(`recu_${paiement.numeroRecu}`, 'pdf');
    if (options && options.partager && Livraison.partager) {
      // Partage direct du PDF (1.7.0) : feuille de partage Android / navigateur
      let blob = null;
      try { blob = doc.output('blob'); } catch (e) { blob = new Blob([doc.output('arraybuffer')], { type: 'application/pdf' }); }
      Livraison.partager(blob, nomRecu, 'application/pdf', `Reçu ${paiement.numeroRecu}`);
    } else {
      Livraison.pdf(doc, nomRecu, `Reçu ${paiement.numeroRecu}`);
    }
    return doc;
  }

  /* ---------------- Facture / bon de dépense ---------------- */
  function facturePDF(depense, lignes) {
    const doc = nouveauDoc();
    const L = doc.internal.pageSize.getWidth();
    const e = etab();
    const { y: y0 } = entete(doc, 'Bon de dépense / Facture', `Pièce n° ${depense.numero}`, [
      { label: 'Date de la dépense', valeur: U.fmtDate(depense.date) },
      { label: 'Nature', valeur: depense.nature },
      { label: 'Fournisseur / Bénéficiaire', valeur: depense.fournisseur },
      { label: 'Mode de paiement', valeur: depense.mode },
      { label: 'Réf. facture / justificatif', valeur: depense.refFacture || '—' },
      { label: 'Année scolaire', valeur: depense.anneeLibelle || e.anneeScolaire }
    ]);
    let y = y0;
    doc.setFontSize(9); doc.setTextColor(20, 35, 27);
    doc.setFont('helvetica', 'bold'); doc.text('Motif : ', 14, y);
    doc.setFont('helvetica', 'normal');
    const motif = doc.splitTextToSize(depense.motif || '—', L - 45);
    doc.text(txt(motif), 28, y); y += motif.length * 4.4 + 2;

    const body = (lignes || []).map((l, i) => [
      String(i + 1).padStart(2, '0'),
      l.designation,
      U.nombre(l.quantite),
      U.fcfaLong(l.prixUnitaire),
      U.fcfaLong(Calc.totalLigne(l))
    ]);
    doc.autoTable({
      ...stylesTable, startY: y,
      head: [['N°', 'Désignation', 'Quantité', 'Prix unitaire', 'Prix total']],
      body: body.length ? body : [['—', 'Aucune ligne détaillée', '', '', U.fcfaLong(depense.montant)]],
      foot: [['', 'TOTAL GÉNÉRAL', '', '', U.fcfaLong(depense.montant)]],
      columnStyles: { 0: { halign: 'center', cellWidth: 12 }, 2: { halign: 'right', cellWidth: 22 }, 3: { halign: 'right', cellWidth: 32 }, 4: { halign: 'right', cellWidth: 32, fontStyle: 'bold' } }
    });
    y = doc.lastAutoTable.finalY + 7;

    doc.setFontSize(8.6); doc.setTextColor(...GRIS); doc.setFont('helvetica', 'normal');
    const details = [
      `Autorisé par : ${depense.autorisePar || '—'}`,
      `Payé par : ${depense.payeur || '—'}`,
      `Saisi par : ${depense.creePar || '—'}`,
      `Observations : ${depense.observation || '—'}`
    ];
    details.forEach(t => { doc.text(doc.splitTextToSize(t, L - 28), 14, y); y += 4.4; });
    if (depense.statut === 'annulee') {
      doc.setTextColor(...ROUGE); doc.setFont('helvetica', 'bold'); doc.setFontSize(11);
      doc.text('*** DÉPENSE ANNULÉE — DOCUMENT NON VALABLE ***', L / 2, y + 4, { align: 'center' });
      y += 10;
    }
    y = blocSignatures(doc, y + 6, ['Le Directeur', 'Le Gestionnaire financier', 'Le Fournisseur / Bénéficiaire']);
    piedDePage(doc);
    Livraison.pdf(doc, nomFichier(`depense_${depense.numero}`, 'pdf'), `Bon de dépense ${depense.numero}`);
    return doc;
  }

  /** Justificatif-photo (facultatif) : affiché dans l'application (aucune fenêtre surgissante). */
  function ouvrirPiece(dataUrl, nom) {
    return Livraison.apercuImage(dataUrl, nom);
  }

  /* =========================== EXCEL =========================== */
  /**
   * feuilles : [{ nom, aoa:[[...]], largeurs:[...] , titre? }]
   */
  function excel({ nom, feuilles }) {
    const wb = XLSX.utils.book_new();
    feuilles.forEach(f => {
      const aoa = [];
      const e = etab();
      aoa.push(['RÉPUBLIQUE DU SÉNÉGAL — Ministère de l’Éducation nationale']);
      aoa.push([String(e.nom || 'École').toUpperCase()]);
      if (e.code || e.inspection || e.commune) {
        aoa.push([txt([e.code ? 'Code : ' + e.code : '', e.inspection, [e.commune, e.departement, e.region].filter(Boolean).join(' / ')].filter(Boolean).join('  ·  '))]);
      }
      aoa.push([`${f.titre || f.nom} — Année scolaire ${e.anneeScolaire || '—'}`]);
      aoa.push([`Généré le ${U.fmtDate(U.todayISO())} — ${APP.nom} v${APP.version}`]);
      aoa.push([]);
      aoa.push(...(f.aoa || []));
      const ws = XLSX.utils.aoa_to_sheet(aoa);
      ws['!cols'] = (f.largeurs || []).map(w => ({ wch: w })) || undefined;
      ws['!freeze'] = { xSplit: 0, ySplit: 5 };
      XLSX.utils.book_append_sheet(wb, ws, String(f.nom).slice(0, 31));
    });
    // Feuille d'informations légales
    const info = XLSX.utils.aoa_to_sheet([
      [APP.nom], ['Version', APP.version], ['Date de version', APP.dateVersion],
      ['Développé par', APP.developpeur], ['Support', APP.support], ['Copyright', APP.copyright]
    ]);
    XLSX.utils.book_append_sheet(wb, info, 'À propos');
    Livraison.classeur(wb, nomFichier(nom || 'export', 'xlsx'), 'Classeur Excel');
  }

  return { etab, txt, pdfDocument, recuPDF, facturePDF, excel, nomFichier, nouveauDoc, entete, blocSignatures, piedDePage, stylesTable, ouvrirPiece };
})();

/* Export global (accès depuis la console, les tests et les documents) */
if (typeof window !== 'undefined') {
  window.Export = Export;
}
