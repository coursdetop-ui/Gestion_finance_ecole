/* =========================================================================
   IMPORT DE LA LISTE DES DÉPENSES EFFECTUÉES DEPUIS UN FICHIER EXCEL
   (.xlsx, .xls, .csv). Fonctionne entièrement hors ligne : la lecture du
   classeur utilise SheetJS déjà embarqué (www/vendor/xlsx.full.min.js).

   Trois étapes, comme l'import des élèves :
     1. lireFichier()  → contenu du classeur sous forme de tableau de lignes
     2. analyser()     → contrôle ligne par ligne SANS rien écrire en base
                         (dates, natures, modes, montants, doublons)
     3. executer()     → écriture réelle après validation de l'aperçu

   Colonnes reconnues (ordre libre, accents et majuscules ignorés) :
     Date, Fournisseur / Bénéficiaire, Nature, Motif, Mode de paiement,
     N° facture / justificatif, Autorise par, Payeur, Observation,
     Désignation, Quantité, Prix unitaire, Montant, N° pièce.
   Le montant est calculé (quantité × prix unitaire) s'il n'est pas fourni.
   ========================================================================= */
const ImportDepenses = (function () {

  /* Libellés acceptés pour chaque champ (comparaison normalisée) */
  const ENTETES = {
    numero: ['numero', 'numero de piece', 'n de piece', 'n piece', 'piece', 'numero piece',
      'num piece', 'no piece', 'n interne', 'numero interne'],
    date: ['date', 'date de la depense', 'date depense', 'date de paiement', 'date paiement',
      'jour', 'date operation', 'date de l operation'],
    fournisseur: ['fournisseur', 'beneficiaire', 'fournisseur beneficiaire', 'fournisseur ou beneficiaire',
      'nom du fournisseur', 'commercant', 'prestataire', 'paye a'],
    nature: ['nature', 'nature generale', 'nature de la depense', 'categorie', 'type', 'rubrique',
      'poste', 'chapitre', 'nature depense'],
    motif: ['motif', 'motif de la depense', 'libelle', 'objet', 'description', 'intitule', 'designation generale'],
    mode: ['mode', 'mode de paiement', 'moyen de paiement', 'paiement', 'mode paiement'],
    refFacture: ['ref facture', 'reference facture', 'n facture', 'numero facture', 'no facture',
      'numero de facture', 'facture justificatif', 'justificatif', 'recu', 'n justificatif',
      'reference du justificatif', 'facture', 'reference', 'ref'],
    autorisePar: ['autorise par', 'personne ayant autorise', 'autorisation', 'autorise', 'visa', 'approuve par'],
    payeur: ['payeur', 'personne ayant effectue le paiement', 'paye par', 'caissier', 'remis par', 'agent'],
    observation: ['observation', 'observations', 'remarque', 'remarques', 'commentaire', 'note', 'notes'],
    designation: ['designation', 'article', 'articles', 'article ou service', 'detail', 'produit', 'prestation'],
    quantite: ['quantite', 'qte', 'nombre', 'quantites', 'qty'],
    prixUnitaire: ['prix unitaire', 'pu', 'prix', 'prix unitaire fcfa', 'prix u', 'tarif unitaire'],
    montant: ['montant', 'montant total', 'total', 'somme', 'montant fcfa', 'montant de la depense', 'prix total']
  };

  const MAX_LIGNES = 5000;

  /** Normalise un libellé : minuscules, sans accents, ponctuation → espaces. */
  function norm(v) {
    return String(v === null || v === undefined ? '' : v)
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  /** Champ correspondant à un libellé de colonne (ou null). */
  function champDe(libelle) {
    const n = norm(libelle);
    if (!n) return null;
    for (const [champ, alias] of Object.entries(ENTETES)) {
      if (alias.includes(n)) return champ;
    }
    for (const [champ, alias] of Object.entries(ENTETES)) {
      if (alias.some(a => a.length > 3 && (n.startsWith(a + ' ') || n.endsWith(' ' + a)))) return champ;
    }
    return null;
  }

  /* ---------------- Dates ---------------- */

  /**
   * Convertit une cellule en date ISO (AAAA-MM-JJ). Accepte :
   * AAAA-MM-JJ, JJ/MM/AAAA, JJ-MM-AAAA, JJ.MM.AAAA, JJ/MM/AA et les
   * numéros de série Excel. Renvoie null si la date est illisible.
   */
  function versDateISO(valeur) {
    if (valeur === null || valeur === undefined || valeur === '') return null;
    if (valeur instanceof Date && !isNaN(valeur)) {
      const j = String(valeur.getDate()).padStart(2, '0');
      const m = String(valeur.getMonth() + 1).padStart(2, '0');
      return `${valeur.getFullYear()}-${m}-${j}`;
    }
    const txt = String(valeur).trim();
    if (!txt) return null;
    // Numéro de série Excel (ex. 45566)
    if (/^\d{5}$/.test(txt)) {
      const ms = (Number(txt) - 25569) * 86400000;
      const d = new Date(ms);
      if (!isNaN(d)) {
        const j = String(d.getUTCDate()).padStart(2, '0');
        const m = String(d.getUTCMonth() + 1).padStart(2, '0');
        return `${d.getUTCFullYear()}-${m}-${j}`;
      }
    }
    let m = txt.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);           // AAAA-MM-JJ
    if (m) return isoValide(Number(m[1]), Number(m[2]), Number(m[3]));
    m = txt.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})/);            // JJ/MM/AAAA
    if (m) {
      let annee = Number(m[3]);
      if (annee < 100) annee += annee > 70 ? 1900 : 2000;
      return isoValide(annee, Number(m[2]), Number(m[1]));
    }
    // Formes écrites : « 12 novembre 2026 », « 12 nov 2026 »
    const moisFr = ['janvier', 'fevrier', 'mars', 'avril', 'mai', 'juin', 'juillet',
      'aout', 'septembre', 'octobre', 'novembre', 'decembre'];
    m = txt.replace(/er\b/gi, '').match(/^(\d{1,2})\s+([a-zéû]+)\.?\s+(\d{4})$/i);
    if (m) {
      const idx = moisFr.indexOf(norm(m[2]).slice(0, 4) === 'fevr' ? 'fevrier' : norm(m[2]));
      if (idx >= 0) return isoValide(Number(m[3]), idx + 1, Number(m[1]));
    }
    const d = new Date(txt);
    if (!isNaN(d)) return versDateISO(d);
    return null;
  }

  function isoValide(annee, mois, jour) {
    if (!annee || !mois || !jour) return null;
    if (mois < 1 || mois > 12 || jour < 1 || jour > 31 || annee < 1990 || annee > 2100) return null;
    const d = new Date(Date.UTC(annee, mois - 1, jour));
    if (d.getUTCMonth() !== mois - 1 || d.getUTCDate() !== jour) return null;   // 31/02 refusé
    return `${annee}-${String(mois).padStart(2, '0')}-${String(jour).padStart(2, '0')}`;
  }

  /* ---------------- 1. Lecture du classeur ---------------- */

  function lireAoA(donnees, { csv = false } = {}) {
    if (typeof XLSX === 'undefined') throw new Error('Bibliothèque Excel indisponible.');
    const wb = csv
      ? XLSX.read(String(donnees), { type: 'string', raw: false })
      : XLSX.read(new Uint8Array(donnees), { type: 'array', cellDates: true, raw: false });
    const feuilles = wb.SheetNames || [];
    let meilleure = null;
    feuilles.forEach(nomFeuille => {
      const aoa = XLSX.utils.sheet_to_json(wb.Sheets[nomFeuille], { header: 1, blankrows: true, defval: '', raw: false });
      const entete = detecterEntete(aoa);
      const score = entete ? entete.colonnes.length : 0;
      if (score && (!meilleure || score > meilleure.score)) meilleure = { aoa, score, nomFeuille };
    });
    if (!meilleure) {
      const aoa = feuilles.length
        ? XLSX.utils.sheet_to_json(wb.Sheets[feuilles[0]], { header: 1, blankrows: true, defval: '', raw: false })
        : [];
      return { aoa, feuille: feuilles[0] || null, enteteTrouvee: false };
    }
    return { aoa: meilleure.aoa, feuille: meilleure.nomFeuille, enteteTrouvee: true };
  }

  /** Lit un fichier choisi par l'utilisateur (input type=file). */
  function lireFichier(fichier) {
    return new Promise((res, rej) => {
      const csv = /\.csv$/i.test(fichier.name || '');
      const fr = new FileReader();
      fr.onerror = () => rej(fr.error || new Error('Lecture du fichier impossible.'));
      fr.onload = () => {
        try { res({ ...lireAoA(fr.result, { csv }), fichier: fichier.name }); }
        catch (e) { rej(e); }
      };
      if (csv) fr.readAsText(fichier, 'utf-8'); else fr.readAsArrayBuffer(fichier);
    });
  }

  /* ---------------- 2. Détection de l'en-tête ---------------- */

  /**
   * Repère la ligne d'en-tête et les index de colonnes (25 premières lignes).
   * Il faut au minimum une date, un fournisseur et un montant (ou un motif).
   */
  function detecterEntete(aoa) {
    const limite = Math.min(aoa.length, 25);
    let meilleure = null;
    for (let i = 0; i < limite; i++) {
      const ligne = aoa[i] || [];
      const colonnes = [];
      const vus = new Set();
      ligne.forEach((cellule, j) => {
        // « N° facture » et « Référence facture » désignent le justificatif,
        // jamais le numéro de pièce interne : les alias de `numero` ne les
        // contiennent pas, l'ambiguïté est donc évitée.
        const champ = champDe(cellule);
        if (champ && !vus.has(champ)) { vus.add(champ); colonnes.push({ champ, index: j, libelle: String(cellule).trim() }); }
      });
      const aMontant = vus.has('montant') || (vus.has('prixUnitaire'));
      const aDateOuMotif = vus.has('date') || vus.has('motif');
      if (!(vus.has('fournisseur') && aMontant && aDateOuMotif) && !(vus.has('motif') && aMontant && vus.size >= 2)) continue;
      const score = colonnes.length + (vus.has('montant') ? 1 : 0) + (vus.has('date') ? 1 : 0);
      if (!meilleure || score > meilleure.score) meilleure = { ligne: i, colonnes, score };
    }
    return meilleure;
  }

  /* ---------------- 3. Analyse (aucune écriture) ---------------- */

  /**
   * @param {Array<Array>} aoa  lignes brutes du classeur
   * @param {Object} options
   *   natures          : liste des natures autorisées (NATURES_DEPENSES)
   *   modes            : liste des modes de paiement autorisés
   *   depenses         : dépenses déjà enregistrées (détection des doublons)
   *   natureParDefaut  : nature imposée aux lignes sans nature reconnue
   *   dateParDefaut    : date appliquée aux lignes sans date lisible ('' = ligne en erreur)
   */
  function analyser(aoa, options = {}) {
    const natures = options.natures || (typeof NATURES_DEPENSES !== 'undefined' ? NATURES_DEPENSES : ['Autres dépenses']);
    const modes = options.modes || (typeof MODES_PAIEMENT !== 'undefined' ? MODES_PAIEMENT : ['Espèces']);
    const depenses = options.depenses || [];
    const natureParDefaut = options.natureParDefaut || 'Autres dépenses';
    const dateParDefaut = options.dateParDefaut || '';
    const auj = (typeof U !== 'undefined' && U.todayISO) ? U.todayISO() : new Date().toISOString().slice(0, 10);

    const resultat = {
      entetes: {}, ligneEntete: null, totalLignes: 0,
      valides: [], doublons: [], erreurs: [], avertissements: [],
      resume: {
        lignes: 0, valides: 0, doublons: 0, erreurs: 0, montantTotal: 0,
        parNature: {}, parMode: {}, naturesInconnues: [], modesInconnus: []
      }
    };
    if (!Array.isArray(aoa) || !aoa.length) {
      resultat.erreurs.push({ ligne: 0, message: 'Le fichier est vide.' });
      return finaliser(resultat);
    }
    const entete = detecterEntete(aoa);
    if (!entete) {
      resultat.erreurs.push({
        ligne: 0,
        message: 'En-tête introuvable : le fichier doit comporter au minimum une colonne « Fournisseur », une colonne « Montant » (ou « Prix unitaire ») et une colonne « Date » ou « Motif ». Utilisez le modèle fourni par l’application.'
      });
      return finaliser(resultat);
    }
    resultat.ligneEntete = entete.ligne + 1;
    const col = {};
    entete.colonnes.forEach(c => { col[c.champ] = c.index; resultat.entetes[c.champ] = c.libelle; });

    const chiffres = aoa.length - entete.ligne - 1;
    if (chiffres > MAX_LIGNES) {
      resultat.erreurs.push({ ligne: 0, message: `Fichier trop volumineux : ${chiffres} lignes (maximum ${MAX_LIGNES}). Découpez la liste en plusieurs fichiers.` });
      return finaliser(resultat);
    }

    // Correspondances tolérantes pour natures et modes (accents/casse)
    const natureParCle = new Map(natures.map(n => [norm(n), n]));
    const modeParCle = new Map(modes.map(m => [norm(m), m]));
    const naturesInconnues = new Set();
    const modesInconnus = new Set();
    const numerosExistants = new Set(depenses.map(d => norm(d.numero)).filter(Boolean));
    const dejaVus = new Map();

    for (let i = entete.ligne + 1; i < aoa.length; i++) {
      const ligne = aoa[i] || [];
      const numeroLigne = i + 1;
      const vide = ligne.every(v => String(v === null || v === undefined ? '' : v).trim() === '');
      if (vide) continue;
      const premier = norm(ligne[0]);
      if (/^(total|totaux|sous total|recapitulatif)/.test(premier)) continue;

      resultat.resume.lignes++;
      const brut = (champ) => (col[champ] === undefined ? '' : String(ligne[col[champ]] === null || ligne[col[champ]] === undefined ? '' : ligne[col[champ]]).trim());
      const contenu = ligne.map(v => String(v === null || v === undefined ? '' : v).trim()).filter(Boolean).join(' · ').slice(0, 120);

      // ---------- Fournisseur ----------
      const fournisseur = brut('fournisseur').slice(0, 90);
      if (!fournisseur) {
        resultat.erreurs.push({ ligne: numeroLigne, message: 'Fournisseur / bénéficiaire manquant.', contenu });
        continue;
      }

      // ---------- Date ----------
      let date = versDateISO(brut('date'));
      let dateImposee = false;
      if (!date && dateParDefaut) { date = dateParDefaut; dateImposee = true; }
      if (!date) {
        resultat.erreurs.push({
          ligne: numeroLigne,
          message: brut('date') ? `Date illisible : « ${brut('date').slice(0, 24)} » (utilisez JJ/MM/AAAA).` : 'Date manquante.',
          contenu
        });
        continue;
      }
      if (date > auj && !dateParDefaut) {
        resultat.erreurs.push({ ligne: numeroLigne, message: `La date ${date.split('-').reverse().join('/')} est postérieure à aujourd’hui.`, contenu });
        continue;
      }

      // ---------- Nature ----------
      let nature = natureParCle.get(norm(brut('nature'))) || null;
      if (!nature) {
        const saisie = brut('nature');
        if (saisie) naturesInconnues.add(saisie.slice(0, 40));
        nature = natureParDefaut;
      }

      // ---------- Mode de paiement ----------
      let mode = modeParCle.get(norm(brut('mode')));
      if (!mode) {
        const saisie = brut('mode');
        if (saisie) modesInconnus.add(saisie.slice(0, 30));
        mode = modes[0] || 'Espèces';
      }

      // ---------- Montant et lignes d'articles ----------
      const montantBrut = brut('montant');
      const quantite = Math.abs(Number(String(brut('quantite')).replace(/\s/g, '').replace(',', '.'))) || 0;
      const prixBrut = brut('prixUnitaire');
      let prixUnitaire = prixBrut ? (typeof U !== 'undefined' ? U.toMontant(prixBrut) : Number(prixBrut.replace(/[^\d.-]/g, ''))) : 0;
      let montant = montantBrut ? (typeof U !== 'undefined' ? U.toMontant(montantBrut) : Number(montantBrut.replace(/[^\d.-]/g, ''))) : 0;
      const designation = brut('designation').slice(0, 90) || brut('motif').slice(0, 90) || 'Article/service';
      let lignes = [];
      if (quantite > 0 && prixUnitaire > 0) {
        lignes = [{ designation, quantite, prixUnitaire }];
        if (!montant) montant = Math.round(quantite * prixUnitaire);
      } else if (montant > 0) {
        lignes = [{ designation, quantite: 1, prixUnitaire: montant }];
      }
      if (!montant || montant <= 0) {
        resultat.erreurs.push({ ligne: numeroLigne, message: 'Montant absent ou nul (indiquez un montant, ou une quantité et un prix unitaire).', contenu });
        continue;
      }

      // ---------- Doublons (date + fournisseur + montant + justificatif) ----------
      const cle = `${date}|${norm(fournisseur)}|${montant}`;
      if (dejaVus.has(cle)) {
        resultat.doublons.push({
          ligne: numeroLigne, date, fournisseur, montant,
          motif: `ligne déjà présente dans le fichier (ligne ${dejaVus.get(cle)})`
        });
        continue;
      }
      const refFacture = brut('refFacture').slice(0, 60);
      const doublon = typeof Calc !== 'undefined'
        ? Calc.doublonDepense(depenses, { date, montant, fournisseur, refFacture })
        : depenses.find(x => String(x.date) === date && Number(x.montant) === montant && norm(x.fournisseur) === norm(fournisseur));
      if (doublon) {
        resultat.doublons.push({
          ligne: numeroLigne, date, fournisseur, montant,
          motif: `dépense déjà enregistrée sous le n° ${doublon.numero}`, existantId: doublon.id
        });
        continue;
      }
      dejaVus.set(cle, numeroLigne);

      // ---------- Numéro de pièce fourni ----------
      let numeroFourni = brut('numero').slice(0, 40);
      if (numeroFourni && numerosExistants.has(norm(numeroFourni))) {
        resultat.avertissements.push({ ligne: numeroLigne, message: `Le n° de pièce « ${numeroFourni} » existe déjà : un nouveau numéro sera attribué automatiquement.` });
        numeroFourni = '';
      }

      const motif = brut('motif').slice(0, 140) || `Dépense importée — ${fournisseur}`;
      resultat.valides.push({
        ligne: numeroLigne, numero: numeroFourni, date, dateImposee,
        fournisseur, nature, motif, mode, refFacture,
        autorisePar: brut('autorisePar').slice(0, 90),
        payeur: brut('payeur').slice(0, 90),
        observation: brut('observation').slice(0, 200),
        lignes, montant
      });
    }

    resultat.resume.naturesInconnues = Array.from(naturesInconnues);
    resultat.resume.modesInconnus = Array.from(modesInconnus);
    if (resultat.resume.naturesInconnues.length) {
      resultat.avertissements.push({
        ligne: 0,
        message: `Nature(s) non reconnue(s) remplacée(s) par « ${natureParDefaut} » : ${resultat.resume.naturesInconnues.join(', ')}.`
      });
    }
    if (resultat.resume.modesInconnus.length) {
      resultat.avertissements.push({
        ligne: 0,
        message: `Mode(s) de paiement non reconnu(s) remplacé(s) par « ${modes[0] || 'Espèces'} » : ${resultat.resume.modesInconnus.join(', ')}.`
      });
    }
    return finaliser(resultat);
  }

  function finaliser(r) {
    r.resume.valides = r.valides.length;
    r.resume.doublons = r.doublons.length;
    r.resume.erreurs = r.erreurs.length;
    r.resume.montantTotal = r.valides.reduce((s, l) => s + (Number(l.montant) || 0), 0);
    r.resume.parNature = {};
    r.resume.parMode = {};
    r.valides.forEach(l => {
      r.resume.parNature[l.nature] = (r.resume.parNature[l.nature] || 0) + l.montant;
      r.resume.parMode[l.mode] = (r.resume.parMode[l.mode] || 0) + l.montant;
    });
    return r;
  }

  /* ---------------- 4. Écriture en base (après validation) ---------------- */

  /**
   * Enregistre les dépenses validées par l'analyse.
   * @param {Object} analyse  résultat de analyser()
   * @param {Object} options  { }
   */
  async function executer(analyse, options = {}) {
    if (!analyse || !analyse.valides.length) return { ajoutees: 0, montantTotal: 0, doublonsIgnores: 0 };
    if (typeof Auth !== 'undefined' && Auth.peut && !Auth.peut('ecriture')) {
      throw new Error('Votre rôle ne permet pas d’enregistrer des dépenses.');
    }
    const annee = App.etat.annee;
    if (!annee) throw new Error('Aucune année scolaire active.');

    const suffixe = App.anneeLibelle().replace('-', '');
    const aEcrire = [];
    let total = 0;
    for (const ligne of analyse.valides) {
      const numero = ligne.numero || await DB.prochainNumero('DEP', suffixe);
      aEcrire.push({
        id: U.uid('dep'),
        numero,
        anneeId: annee.id, anneeLibelle: App.anneeLibelle(),
        date: ligne.date,
        fournisseur: ligne.fournisseur,
        nature: ligne.nature,
        motif: ligne.motif,
        mode: ligne.mode,
        refFacture: ligne.refFacture || '',
        autorisePar: ligne.autorisePar || '',
        payeur: ligne.payeur || '',
        observation: ligne.observation || '',
        lignes: ligne.lignes,
        montant: ligne.montant,
        piece: null,
        statut: 'validee',
        creeLe: U.nowISO(),
        creePar: (typeof Auth !== 'undefined' && Auth.nomCourant) ? Auth.nomCourant() : 'Système',
        origine: 'import_excel',
        ligneFichier: ligne.ligne
      });
      total += ligne.montant;
    }

    if (aEcrire.length) await DB.ecrireLot('depenses', aEcrire);
    await DB.log('import_depenses', 'depenses', null, {
      ajoutees: aEcrire.length,
      montantTotal: total,
      doublonsIgnores: analyse.doublons.length,
      erreurs: analyse.erreurs.length,
      annee: App.anneeLibelle()
    });
    await App.recharger();
    return { ajoutees: aEcrire.length, montantTotal: total, doublonsIgnores: analyse.doublons.length };
  }

  /* ---------------- 5. Interface (modale) ---------------- */

  function apercuHTML(analyse) {
    const r = analyse.resume;
    const lignes = analyse.valides.slice(0, 60);
    const naturesTxt = Object.entries(r.parNature)
      .sort((a, b) => b[1] - a[1]).slice(0, 3)
      .map(([n, v]) => `${UI.esc(n)} : ${U.fcfa(v)}`).join(' · ');
    const tableau = lignes.length ? UI.tableau({
      compacte: true,
      colonnes: [
        { libelle: 'Ligne', classe: 'num', format: l => l.ligne },
        { libelle: 'Date', format: l => U.fmtDate(l.date) + (l.dateImposee ? ' <span class="puce puce-or" title="Date imposée">⚑</span>' : '') },
        { libelle: 'Fournisseur / motif', format: l => `<b>${UI.esc(l.fournisseur)}</b><br><span class="petit muet">${UI.esc(l.motif)}</span>` },
        { libelle: 'Nature', format: l => UI.esc(l.nature) },
        { libelle: 'Mode', format: l => UI.esc(l.mode) },
        { libelle: 'Montant', classe: 'num', format: l => `<b>${U.fcfa(l.montant)}</b>` }
      ],
      lignes
    }) : UI.vide('Aucune dépense exploitable dans ce fichier.', '⚠️');

    return `<div class="grille-kpi" style="grid-template-columns:repeat(2,minmax(0,1fr))">
        ${UI.kpi({ libelle: 'Dépenses à importer', valeur: U.nombre(r.valides), sous: `${r.lignes} ligne(s) lue(s)`, couleur: 'vert', icone: '🧮' })}
        ${UI.kpi({ libelle: 'Montant total importé', valeur: U.fcfa(r.montantTotal), sous: naturesTxt || '—', couleur: 'rouge', icone: '💸' })}
        ${UI.kpi({ libelle: 'Doublons ignorés', valeur: U.nombre(r.doublons), sous: 'dépenses déjà enregistrées', couleur: 'or', icone: '♻️' })}
        ${UI.kpi({ libelle: 'Lignes en erreur', valeur: U.nombre(r.erreurs), sous: 'non importées', couleur: r.erreurs ? 'rouge' : '', icone: '⛔' })}
      </div>
      ${analyse.avertissements.length ? `<div class="bandeau attention ecart-haut"><span class="ico">⚠️</span><div>
        ${analyse.avertissements.slice(0, 6).map(a => (a.ligne ? `ligne ${a.ligne} : ` : '') + UI.esc(a.message)).join('<br>')}
        ${analyse.avertissements.length > 6 ? '<br>…' : ''}</div></div>` : ''}
      ${analyse.doublons.length ? `<div class="bandeau info ecart-haut"><span class="ico">♻️</span><div>
        <b>${analyse.doublons.length} ligne(s) ignorée(s)</b> car la dépense existe déjà :
        ${analyse.doublons.slice(0, 6).map(d => `${U.fmtDate(d.date)} — ${UI.esc(d.fournisseur)} (${U.fcfa(d.montant)}, ligne ${d.ligne} : ${UI.esc(d.motif)})`).join(' ; ')}
        ${analyse.doublons.length > 6 ? ' …' : ''}</div></div>` : ''}
      ${analyse.erreurs.length ? `<div class="bandeau danger ecart-haut"><span class="ico">⛔</span><div>
        <b>${analyse.erreurs.length} ligne(s) en erreur</b> (ignorées) :
        ${analyse.erreurs.slice(0, 8).map(e => `ligne ${e.ligne} : ${UI.esc(e.message)}`).join(' ; ')}
        ${analyse.erreurs.length > 8 ? ' …' : ''}</div></div>` : ''}
      <h3 class="ecart-haut">Aperçu des dépenses à importer${analyse.valides.length > 60 ? ' (60 premières)' : ''}</h3>
      ${tableau}`;
  }

  function ouvrir() {
    if (!Auth.peut('ecriture')) return UI.toast('Votre rôle ne permet pas d’importer des dépenses.', 'erreur');
    if (!App.etat.annee) return UI.toast('Aucune année scolaire active.', 'erreur');
    let analyse = null;
    let fichierNom = '';

    const m = UI.modale({
      titre: '📥 Importer les dépenses effectuées (Excel)',
      taille: 'large',
      corps: `<div class="bandeau info"><span class="ico">📄</span><div>
          Formats acceptés : <b>Excel (.xlsx, .xls)</b> et <b>CSV</b>. Colonnes reconnues, dans n’importe quel ordre :
          <b>Date</b>, <b>Fournisseur</b>, <b>Nature</b>, <b>Motif</b>, <b>Mode de paiement</b>, <b>N° facture</b>,
          <b>Autorisé par</b>, <b>Payeur</b>, <b>Observation</b>, <b>Désignation</b>, <b>Quantité</b>, <b>Prix unitaire</b>, <b>Montant</b>.
          <b>Fournisseur</b> et <b>Montant</b> sont obligatoires. Chaque ligne du fichier devient une pièce de dépense ;
          les numéros de pièce sont attribués automatiquement. Rien n’est enregistré avant votre validation.</div></div>
        <div class="formulaire ecart-haut">
          <div class="champ large"><label>Fichier Excel ou CSV</label>
            <input type="file" id="i-fichier" accept=".xlsx,.xls,.csv"></div>
          <div class="champ"><label>Nature par défaut (si la colonne est vide ou inconnue)</label>
            <select id="i-nature-defaut">${NATURES_DEPENSES.map(n => `<option ${n === 'Autres dépenses' ? 'selected' : ''}>${UI.esc(n)}</option>`).join('')}</select></div>
          <div class="champ"><label>Date à appliquer aux lignes sans date lisible</label>
            <select id="i-date-defaut">
              <option value="">— Mettre la ligne en erreur (recommandé) —</option>
              <option value="${U.todayISO()}">Aujourd’hui (${U.fmtDate(U.todayISO())})</option>
            </select></div>
        </div>
        <div class="barre-boutons ecart-haut">
          <button class="btn btn-petit" id="i-modele" type="button">📥 Télécharger le modèle Excel</button>
          <button class="btn btn-petit" id="i-exemple" type="button">💡 Voir un exemple de colonnes</button>
        </div>
        <div id="i-exemple-zone"></div>
        <div id="i-apercu" class="ecart-haut"></div>`,
      pied: `<button class="btn" data-fermer>Annuler</button>
             <button class="btn btn-primaire" id="i-importer" disabled>Importer</button>`
    });

    const zone = m.querySelector('#i-apercu');
    const bouton = m.querySelector('#i-importer');
    const optionsAnalyse = () => ({
      natures: NATURES_DEPENSES,
      modes: MODES_PAIEMENT,
      depenses: App.etat.depenses,
      natureParDefaut: m.querySelector('#i-nature-defaut').value || 'Autres dépenses',
      dateParDefaut: m.querySelector('#i-date-defaut').value || ''
    });

    m.querySelector('#i-modele').onclick = () => modeleExcel();
    m.querySelector('#i-exemple').onclick = () => {
      const zoneExemple = m.querySelector('#i-exemple-zone');
      if (zoneExemple.innerHTML) { zoneExemple.innerHTML = ''; return; }
      const exemple = [
        { date: '05/10/2026', four: 'Librairie scolaire', nature: 'Fournitures scolaires', motif: 'Cahiers CI', mode: 'Espèces', des: 'Cahiers 96 p.', qte: '40', pu: '500', montant: '20 000' },
        { date: '12/10/2026', four: 'SENELEC', nature: 'Eau et électricité', motif: 'Facture octobre', mode: 'Virement', des: 'Électricité', qte: '1', pu: '45 000', montant: '45 000' },
        { date: '20/10/2026', four: 'Menuisier', nature: 'Entretien et réparations', motif: 'Réparation portes', mode: 'Wave', des: 'Réparation', qte: '3', pu: '7 500', montant: '(calculé)' }
      ];
      zoneExemple.innerHTML = `<p class="petit muet ecart-haut">Les intitulés sont reconnus quels que soient la casse et les accents ; l’ordre des colonnes est libre. Si le montant est absent, il est calculé (quantité × prix unitaire).</p>
        ${UI.tableau({
        compacte: true,
        colonnes: [
          { libelle: 'Date', format: l => UI.esc(l.date) },
          { libelle: 'Fournisseur', format: l => UI.esc(l.four) },
          { libelle: 'Nature', format: l => UI.esc(l.nature) },
          { libelle: 'Motif', format: l => UI.esc(l.motif) },
          { libelle: 'Mode', format: l => UI.esc(l.mode) },
          { libelle: 'Désignation', format: l => UI.esc(l.des) },
          { libelle: 'Qté', format: l => UI.esc(l.qte) },
          { libelle: 'P.U.', format: l => UI.esc(l.pu) },
          { libelle: 'Montant', format: l => UI.esc(l.montant) }
        ],
        lignes: exemple
      })}`;
    };

    const relancer = async () => {
      const champ = m.querySelector('#i-fichier');
      const fichier = champ.files && champ.files[0];
      if (!fichier) return;
      zone.innerHTML = '<p class="chargeur-ligne"><span class="chargeur"></span> Lecture du fichier…</p>';
      bouton.disabled = true;
      try {
        const lecture = await lireFichier(fichier);
        analyse = analyser(lecture.aoa, optionsAnalyse());
        zone.innerHTML = (lecture.feuille ? `<p class="petit muet">Feuille analysée : <b>${UI.esc(lecture.feuille)}</b>${analyse.ligneEntete ? ` · en-tête ligne ${analyse.ligneEntete}` : ''}</p>` : '')
          + apercuHTML(analyse);
        bouton.disabled = !analyse.valides.length;
        bouton.textContent = analyse.valides.length ? `Importer ${analyse.valides.length} dépense(s)` : 'Aucune dépense à importer';
      } catch (err) {
        console.error(err);
        zone.innerHTML = `<div class="bandeau danger"><span class="ico">⛔</span><div>Fichier illisible : ${UI.esc(err.message)}</div></div>`;
      }
    };

    m.querySelector('#i-fichier').onchange = relancer;
    m.querySelector('#i-nature-defaut').onchange = () => { if (analyse) relancer(); };
    m.querySelector('#i-date-defaut').onchange = () => { if (analyse) relancer(); };

    bouton.onclick = async () => {
      if (!analyse || !analyse.valides.length) return;
      bouton.disabled = true;
      bouton.innerHTML = '<span class="chargeur"></span> Importation…';
      try {
        const r = await executer(analyse);
        UI.fermerModale();
        UI.toast(`${r.ajoutees} dépense(s) importée(s) pour ${U.fcfa(r.montantTotal)}${r.doublonsIgnores ? ` · ${r.doublonsIgnores} doublon(s) ignoré(s)` : ''}.`, 'succes', 7000);
        App.rendre();
      } catch (err) {
        console.error(err);
        bouton.disabled = false;
        bouton.textContent = 'Réessayer l’importation';
        UI.toast('Importation impossible : ' + err.message, 'erreur', 6000);
      }
    };
    return m;
  }

  /* ---------------- 6. Modèle Excel prêt à remplir ---------------- */

  function modeleExcel() {
    Export.excel({
      nom: 'modele_liste_depenses',
      feuilles: [
        {
          nom: 'Dépenses',
          titre: 'Liste des dépenses effectuées à importer (une ligne par dépense)',
          aoa: [
            ['Date', 'Fournisseur', 'Nature', 'Motif', 'Mode de paiement', 'N° facture', 'Autorisé par', 'Payeur', 'Observation', 'Désignation', 'Quantité', 'Prix unitaire', 'Montant'],
            ['05/10/2026', 'Librairie scolaire', 'Fournitures scolaires', 'Achat de cahiers pour le CI', 'Espèces', 'F-2026-041', 'Le directeur', 'Le gestionnaire', '', 'Cahiers 96 pages', 40, 500, 20000],
            ['12/10/2026', 'SENELEC', 'Eau et électricité', 'Facture d’électricité d’octobre', 'Virement', 'SENE-1026', 'Le directeur', 'Le gestionnaire', 'Prélèvement automatique', 'Électricité', 1, 45000, 45000],
            ['20/10/2026', 'Menuisier du quartier', 'Entretien et réparations', 'Réparation des portes des classes', 'Wave', '', 'Le directeur', 'Le gestionnaire', '', 'Réparation de porte', 3, 7500, '']
          ],
          largeurs: [12, 24, 22, 32, 16, 14, 16, 16, 24, 22, 10, 12, 12]
        },
        {
          nom: 'Mode d’emploi',
          titre: 'Comment remplir et importer le fichier',
          aoa: [
            ['Colonne', 'Obligatoire', 'Ce qu’il faut saisir'],
            ['Date', 'oui*', 'Date de la dépense : JJ/MM/AAAA, AAAA-MM-JJ ou date Excel. *Facultatif si une date par défaut est choisie dans l’application. Une date future est refusée.'],
            ['Fournisseur', 'oui', 'Nom du fournisseur ou du bénéficiaire (librairie, SENELEC, menuisier, enseignant vacataire…).'],
            ['Nature', 'non', 'Doit correspondre à une nature existante : ' + (typeof NATURES_DEPENSES !== 'undefined' ? NATURES_DEPENSES.join(', ') : '') + '. Une nature vide ou inconnue prend la nature par défaut choisie dans l’application.'],
            ['Motif', 'non', 'Motif précis de la dépense. Vide, il est déduit de la désignation ou du fournisseur.'],
            ['Mode de paiement', 'non', 'Espèces, Wave, Orange Money, Virement ou Autre.'],
            ['N° facture', 'non', 'Numéro du justificatif fourni par le fournisseur.'],
            ['Autorisé par', 'non', 'Personne ayant autorisé la dépense.'],
            ['Payeur', 'non', 'Personne ayant effectué le paiement.'],
            ['Observation', 'non', 'Remarque libre (200 caractères maximum).'],
            ['Désignation', 'non', 'Article ou service de la ligne de dépense.'],
            ['Quantité', 'non', 'Quantité achetée. Avec le prix unitaire, elle calcule le montant.'],
            ['Prix unitaire', 'non', 'Prix d’une unité en FCFA.'],
            ['Montant', 'oui*', 'Montant total en FCFA. *Facultatif si quantité et prix unitaire sont renseignés : le montant est alors calculé.'],
            [],
            ['Remarques'],
            ['Les accents, majuscules et l’ordre des colonnes n’ont pas d’importance.'],
            ['Les séparateurs de milliers (espace, point, virgule) sont acceptés dans les montants.'],
            ['Les dépenses déjà enregistrées (même date, même fournisseur, même montant) sont ignorées.'],
            ['Les numéros de pièce sont attribués automatiquement ; une colonne « N° pièce » est acceptée si vous en avez déjà.'],
            ['L’importation est contrôlée : un aperçu est affiché avant tout enregistrement.']
          ],
          largeurs: [22, 14, 100]
        }
      ]
    });
  }

  return {
    norm, champDe, versDateISO, detecterEntete, lireAoA, lireFichier,
    analyser, executer, apercuHTML, ouvrir, modeleExcel, ENTETES
  };
})();

/* Export global (accès depuis la console, les tests et les documents) */
if (typeof window !== 'undefined') {
  window.ImportDepenses = ImportDepenses;
}
if (typeof module !== 'undefined' && module.exports) module.exports = ImportDepenses;
