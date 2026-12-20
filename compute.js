/* =========================================================================
   MOTEUR DE CALCUL FINANCIER — fonctions pures, sans DOM ni base de données.
   Ce fichier est testé automatiquement (tests/calculs.test.js) : ne jamais
   y faire dépendre un calcul d'une API distante.
   Règle d'or : seules les opérations validées ('validee') comptent.
   ========================================================================= */
(function (root) {
  'use strict';

  /**
   * Normalisation d'un statut : tolère les accents, les majuscules et les
   * variantes (« Annulée », « ANNULEE », « validée »…). Une opération dont le
   * statut est inconnu est traitée comme validée, jamais comme annulée.
   */
  function statutNormalise(op) {
    const brut = String((op && op.statut) || '').trim().toLowerCase()
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    if (!brut) return 'validee';
    if (/^(annul|supprim|rejete)/.test(brut)) return 'annulee';
    if (/^valid/.test(brut)) return 'validee';
    return brut;
  }
  const estValide = (op) => !!op && statutNormalise(op) !== 'annulee';
  const estAnnulee = (op) => !!op && statutNormalise(op) === 'annulee';

  /**
   * Convertit une date en AAAA-MM-JJ, quel que soit le format stocké
   * (JJ/MM/AAAA, AAAA-MM-JJ, horodatage ISO, objet Date, ou même année seule).
   * Renvoie '' si la date est illisible.
   */
  function dateISO(valeur) {
    if (valeur === null || valeur === undefined || valeur === '') return '';
    if (valeur instanceof Date && !isNaN(valeur)) {
      const p = (n) => String(n).padStart(2, '0');
      return `${valeur.getFullYear()}-${p(valeur.getMonth() + 1)}-${p(valeur.getDate())}`;
    }
    const s = String(valeur).trim();
    let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);                  // AAAA-MM-JJ (ou ISO complet)
    if (m) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
    m = s.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})/);            // JJ/MM/AAAA, JJ-MM-AAAA, JJ.MM.AAAA
    if (m) return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
    m = s.match(/^(\d{4})[\/.-](\d{1,2})[\/.-](\d{1,2})/);            // AAAA/MM/JJ
    if (m) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
    return '';
  }

  /* ---------------- Lignes de facture / dépense ---------------- */
  function totalLigne(ligne) {
    const q = Number(ligne && ligne.quantite) || 0;
    const pu = Number(ligne && ligne.prixUnitaire) || 0;
    return Math.round(q * pu);
  }
  function totalFacture(lignes) {
    return (lignes || []).reduce((s, l) => s + totalLigne(l), 0);
  }

  /* ---------------- Recettes ---------------- */
  /**
   * Montant d'une recette.
   * Règle : le montant ENREGISTRÉ fait foi (c'est celui qui figure sur le reçu et
   * qui a été validé par l'utilisateur). La quantité × le prix unitaire ne sert
   * que de valeur de remplacement lorsque le montant n'est pas renseigné.
   * Un écart entre les deux est signalé par `Controles` (rapports) et peut être
   * corrigé en un clic : aucun montant n'est modifié en silence.
   */
  function montantRecette(r) {
    const m = Number(r && r.montant);
    if (Number.isFinite(m) && m > 0) return Math.round(m);
    const q = Number(r && r.quantite) || 0;
    const pu = Number(r && r.prixUnitaire) || 0;
    if (q > 0 && pu > 0) return Math.round(q * pu);
    return 0;
  }

  /** Montant calculé à partir de la quantité et du prix unitaire (0 si incomplet). */
  function montantQuantite(r) {
    const q = Number(r && r.quantite) || 0;
    const pu = Number(r && r.prixUnitaire) || 0;
    return (q > 0 && pu > 0) ? Math.round(q * pu) : 0;
  }

  /** Vrai si l'élève compte encore dans les effectifs (non retiré de l'école). */
  function estActif(eleve) { return !eleve || eleve.actif !== false; }

  /* ---------------- Totaux généraux ---------------- */
  function totalRecettes(recettes) {
    return (recettes || []).filter(estValide).reduce((s, r) => s + montantRecette(r), 0);
  }
  function totalDepenses(depenses) {
    return (depenses || []).filter(estValide).reduce((s, d) => s + (Number(d.montant) || 0), 0);
  }
  function soldeDisponible(soldeInitial, recettes, depenses) {
    return (Number(soldeInitial) || 0) + totalRecettes(recettes) - totalDepenses(depenses);
  }

  /* ---------------- Inscriptions ---------------- */
  /** Montant attendu d'un élève (exonération => 0). */
  function attenduEleve(eleve, montantUnitaireDefaut) {
    if (!eleve) return 0;
    if (eleve.exonere) return 0;
    const m = Number(eleve.montantAttendu);
    return Number.isFinite(m) && eleve.montantAttendu !== null && eleve.montantAttendu !== undefined && eleve.montantAttendu !== ''
      ? Math.round(m)
      : Math.round(Number(montantUnitaireDefaut) || 0);
  }
  function paiementsEleve(paiements, eleveId) {
    return (paiements || []).filter(p => p.eleveId === eleveId && estValide(p));
  }
  function encaisseEleve(paiements, eleveId) {
    return paiementsEleve(paiements, eleveId).reduce((s, p) => s + (Number(p.montant) || 0), 0);
  }
  function resteEleve(eleve, paiements, montantUnitaireDefaut) {
    return Math.max(0, attenduEleve(eleve, montantUnitaireDefaut) - encaisseEleve(paiements, eleve.id));
  }
  /**
   * Synthèse d'une classe.
   * attendu = Σ montants attendus des élèves non exonérés (+ contributions exceptionnelles)
   * encaisse = Σ paiements validés
   */
  /**
   * Synthèse d'une classe.
   * attendu   = Σ montants attendus des élèves NON RETIRÉS de la classe
   * encaisse  = Σ paiements validés des élèves de la classe, rattachés à l'ÉLÈVE
   *             (un élève changé de classe en 1.6.2 emporte ses encaissements :
   *              le champ historique `paiement.classeId` ne sert plus au calcul)
   *             + paiements orphelins dont l'élève n'existe plus, rattachés à
   *               leur classe d'origine pour ne rien perdre.
   */
  function syntheseClasse(classe, eleves, paiements) {
    const liste = (eleves || []).filter(e => e.classeId === classe.id && estActif(e));
    const ids = new Set(liste.map(e => e.id));
    const tousEleves = eleves || [];
    const pay = (paiements || []).filter(p => estValide(p) && (
      ids.has(p.eleveId) ||
      (!tousEleves.some(e => e.id === p.eleveId) && p.classeId === classe.id)
    ));
    const attendu = liste.reduce((s, e) => s + attenduEleve(e, classe.montantUnitaire), 0);
    const encaisse = pay.reduce((s, p) => s + (Number(p.montant) || 0), 0);
    const exoneres = liste.filter(e => e.exonere).length;
    const soldees = liste.filter(e => resteEleve(e, paiements, classe.montantUnitaire) === 0 && attenduEleve(e, classe.montantUnitaire) > 0).length;
    return {
      classeId: classe.id,
      nom: classe.nom,
      effectif: liste.length,
      exoneres,
      soldees,
      montantUnitaire: Number(classe.montantUnitaire) || 0,
      attendu,
      attenduTheorique: liste.filter(e => !e.exonere).length * (Number(classe.montantUnitaire) || 0),
      encaisse,
      reste: Math.max(0, attendu - encaisse),
      taux: attendu > 0 ? Math.min(100, Math.round((encaisse / attendu) * 100)) : 0
    };
  }

  /* ---------------- Regroupements pour le tableau de bord ---------------- */
  function parCategorie(recettes) {
    const map = new Map();
    (recettes || []).filter(estValide).forEach(r => {
      const k = r.categorie || 'Autres recettes';
      map.set(k, (map.get(k) || 0) + montantRecette(r));
    });
    return [...map.entries()].map(([label, valeur]) => ({ label, valeur })).sort((a, b) => b.valeur - a.valeur);
  }
  function parNature(depenses) {
    const map = new Map();
    (depenses || []).filter(estValide).forEach(d => {
      const k = d.nature || 'Autres dépenses';
      map.set(k, (map.get(k) || 0) + (Number(d.montant) || 0));
    });
    return [...map.entries()].map(([label, valeur]) => ({ label, valeur })).sort((a, b) => b.valeur - a.valeur);
  }
  function parClasse(recettes, classes) {
    const map = new Map();
    (recettes || []).filter(estValide).forEach(r => {
      if (!r.classeId) return;
      const c = (classes || []).find(x => x.id === r.classeId);
      const k = c ? c.nom : 'Classe inconnue';
      map.set(k, (map.get(k) || 0) + montantRecette(r));
    });
    const ordre = (classes || []).map(c => c.nom);
    return [...map.entries()].map(([label, valeur]) => ({ label, valeur }))
      .sort((a, b) => ordre.indexOf(a.label) - ordre.indexOf(b.label));
  }
  function parModePaiement(liste) {
    const map = new Map();
    (liste || []).filter(estValide).forEach(x => {
      const k = x.mode || 'Espèces';
      const estRecette = x && (x.categorie !== undefined || x.source !== undefined);
      map.set(k, (map.get(k) || 0) + (estRecette ? montantRecette(x) : (Number(x && x.montant) || 0)));
    });
    return [...map.entries()].map(([label, valeur]) => ({ label, valeur })).sort((a, b) => b.valeur - a.valeur);
  }

  /**
   * Évolution mensuelle : renvoie une entrée par mois de la période (même sans
   * opération), avec recettes, dépenses et solde cumulé.
   */
  function evolutionMensuelle(recettes, depenses, soldeInitial, moisDebut, moisFin) {
    const cles = [];
    if (moisDebut && moisFin) {
      let [a, m] = moisDebut.split('-').map(Number);
      const [af, mf] = moisFin.split('-').map(Number);
      while (a < af || (a === af && m <= mf)) {
        cles.push(`${a}-${String(m).padStart(2, '0')}`);
        m++; if (m > 12) { m = 1; a++; }
        if (cles.length > 240) break;
      }
    } else {
      const set = new Set();
      [...(recettes || []), ...(depenses || [])].forEach(o => { if (o.date) set.add(String(o.date).slice(0, 7)); });
      cles.push(...[...set].sort());
    }
    let cumul = Number(soldeInitial) || 0;
    return cles.map(mois => {
      const rec = (recettes || []).filter(r => estValide(r) && String(r.date).slice(0, 7) === mois)
        .reduce((s, r) => s + montantRecette(r), 0);
      const dep = (depenses || []).filter(d => estValide(d) && String(d.date).slice(0, 7) === mois)
        .reduce((s, d) => s + (Number(d.montant) || 0), 0);
      cumul += rec - dep;
      return { mois, recettes: rec, depenses: dep, solde: cumul };
    });
  }

  /* ---------------- Journal de caisse ---------------- */
  /**
   * Fusionne recettes + dépenses en écritures de caisse triées chronologiquement,
   * avec solde progressif recalculé depuis le solde initial.
   * (Les encaissements d'inscription existent en tant que recettes liées :
   *  aucune double comptabilisation.)
   */
  function ecrituresCaisse(recettes, depenses, soldeInitial) {
    const lignes = [];
    (recettes || []).forEach(r => {
      lignes.push({
        date: r.date, numero: r.numero, libelle: r.source || r.libelle || r.categorie,
        categorie: r.categorie, classeId: r.classeId || null, nature: 'recette',
        recette: estValide(r) ? montantRecette(r) : 0,
        depense: 0, montantBrut: montantRecette(r), mode: r.mode, statut: r.statut || 'validee',
        utilisateur: r.creePar || '—', ref: r, origine: r.origine || 'manuel', id: r.id
      });
    });
    (depenses || []).forEach(d => {
      lignes.push({
        date: d.date, numero: d.numero, libelle: d.motif || d.fournisseur,
        categorie: d.nature, classeId: null, nature: 'depense',
        recette: 0, depense: estValide(d) ? (Number(d.montant) || 0) : 0,
        montantBrut: Number(d.montant) || 0, mode: d.mode, statut: d.statut || 'validee',
        utilisateur: d.creePar || '—', ref: d, origine: 'depense', id: d.id
      });
    });
    lignes.sort((a, b) => {
      // Comparaison sur la date normalisée : les formats mélangés (JJ/MM/AAAA,
      // horodatage ISO…) restent dans l'ordre chronologique.
      const c = (dateISO(a.date) || String(a.date)).localeCompare(dateISO(b.date) || String(b.date));
      if (c !== 0) return c;
      return String(a.numero).localeCompare(String(b.numero));
    });
    let solde = Number(soldeInitial) || 0;
    lignes.forEach(l => {
      if (l.statut !== 'annulee') solde += l.recette - l.depense;
      l.solde = solde;
      l.annulee = l.statut === 'annulee';
    });
    return lignes;
  }

  /* ---------------- Période / rapports ---------------- */
  /**
   * Appartenance à une période. Les dates sont comparées sous forme AAAA-MM-JJ
   * (formats mélangés tolérés). Une opération sans date lisible n'est jamais
   * écartée : elle reste visible et signalée (voir Calc.dateISO).
   */
  function dansPeriode(date, debut, fin) {
    const d = dateISO(date);
    if (!d) return true;                       // date illisible : jamais masquée
    const d0 = dateISO(debut), d1 = dateISO(fin);
    if (d0 && d < d0) return false;
    if (d1 && d > d1) return false;
    return true;
  }
  function filtrerPeriode(liste, debut, fin) {
    return (liste || []).filter(x => dansPeriode(x.date, debut, fin));
  }
  /** Solde de début = solde initial + opérations validées avant la date de début. */
  function soldeDebut(recettes, depenses, soldeInitial, debut) {
    const r = (recettes || []).filter(x => estValide(x) && String(x.date).slice(0, 10) < debut)
      .reduce((s, x) => s + montantRecette(x), 0);
    const d = (depenses || []).filter(x => estValide(x) && String(x.date).slice(0, 10) < debut)
      .reduce((s, x) => s + (Number(x.montant) || 0), 0);
    return (Number(soldeInitial) || 0) + r - d;
  }
  function synthesePeriode(recettes, depenses, soldeInitial, debut, fin) {
    const rec = filtrerPeriode(recettes, debut, fin).filter(estValide);
    const dep = filtrerPeriode(depenses, debut, fin).filter(estValide);
    const debutSolde = soldeDebut(recettes, depenses, soldeInitial, debut);
    const tr = totalRecettes(rec);
    const td = totalDepenses(dep);
    return {
      debut, fin,
      recettes: tr, depenses: td,
      soldeDebut: debutSolde,
      soldeFin: debutSolde + tr - td,
      nbRecettes: rec.length, nbDepenses: dep.length,
      listeRecettes: rec, listeDepenses: dep
    };
  }

  /* ---------------- Contrôles (doubles saisies) ---------------- */
  /** Détecte un doublon probable de dépense (même justificatif + montant + date). */
  function doublonDepense(depenses, d) {
    return (depenses || []).find(x =>
      x.id !== d.id && estValide(x) &&
      String(x.date) === String(d.date) &&
      Number(x.montant) === Number(d.montant) &&
      String(x.fournisseur || '').trim().toLowerCase() === String(d.fournisseur || '').trim().toLowerCase() &&
      (!x.refFacture || !d.refFacture || String(x.refFacture).trim().toLowerCase() === String(d.refFacture).trim().toLowerCase())
    );
  }
  function doublonRecette(recettes, r) {
    return (recettes || []).find(x =>
      x.id !== r.id && estValide(x) &&
      String(x.date) === String(r.date) &&
      montantRecette(x) === montantRecette(r) &&
      String(x.categorie) === String(r.categorie) &&
      String(x.source || '').trim().toLowerCase() === String(r.source || '').trim().toLowerCase()
    );
  }
  /** Un élève ne peut pas être encaissé deux fois le même jour du même montant. */
  function doublonPaiement(paiements, p) {
    return (paiements || []).find(x =>
      x.id !== p.id && estValide(x) &&
      x.eleveId === p.eleveId && String(x.date) === String(p.date) &&
      Number(x.montant) === Number(p.montant)
    );
  }

  const Calc = {
    estValide, estAnnulee, estActif, statutNormalise, dateISO, totalLigne, totalFacture, montantRecette, montantQuantite,
    totalRecettes, totalDepenses, soldeDisponible,
    attenduEleve, paiementsEleve, encaisseEleve, resteEleve, syntheseClasse,
    parCategorie, parNature, parClasse, parModePaiement, evolutionMensuelle,
    ecrituresCaisse, dansPeriode, filtrerPeriode, soldeDebut, synthesePeriode,
    doublonDepense, doublonRecette, doublonPaiement
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = Calc;
  else root.Calc = Calc;
})(typeof globalThis !== 'undefined' ? globalThis : this);
