/* =========================================================================
   CONTRÔLE DES DONNÉES ET COHÉRENCE DES RAPPORTS
   ---------------------------------------------------------------------------
   Deux responsabilités :

   1. analyser(etat)      → passe en revue TOUTES les données de l'année active
      et signale les anomalies qui faussent les calculs des rapports :
      montant d'une dépense différent de la somme de ses lignes, recette dont
      le montant ne correspond pas à quantité × prix unitaire, encaissement
      rattaché à une autre classe que celle de l'élève (changement de classe),
      élève retiré encore compté, opération hors période, doublons, trop-perçu,
      numéros de pièce en double, montants vides ou négatifs…

   2. verifierRapport(rapport) → recalcule indépendamment les totaux du rapport
      qui vient d'être produit et compare : total des lignes = pied de tableau,
      solde de fin = solde de début + recettes − dépenses, parts = 100 %.
      Le rapport porte alors un verdict affiché dans l'aperçu, le PDF, l'Excel
      et l'impression.

   Les corrections automatiques (corriger) ne touchent JAMAIS un montant sans
   que l'anomalie soit explicite : chaque correction est enregistrée dans le
   journal des modifications avec les valeurs avant/après.
   ========================================================================= */
const Controles = (function () {

  const arr = (x) => (Array.isArray(x) ? x : []);
  const num = (x) => Number(x) || 0;
  const fmt = (v) => (typeof U !== 'undefined' ? U.fcfa(v) : `${Math.round(v)} F`);
  // Les dates sont normalisées comme dans les rapports (1.7.2) : JJ/MM/AAAA,
  // JJ-MM-AAAA, AAAA/MM/JJ et ISO horodaté donnent la même clé AAAA-MM-JJ.
  const iso = (d) => (typeof Calc !== 'undefined' && Calc.dateISO) ? Calc.dateISO(d) : String(d || '').slice(0, 10);
  const norm = (v) => String(v === null || v === undefined ? '' : v).trim().toLowerCase();

  /* Gravités : 'erreur' (calcul faussé), 'alerte' (à vérifier), 'info' (conseil) */
  const GRAVITES = { erreur: 3, alerte: 2, info: 1 };

  /**
   * Analyse complète de l'état.
   * @param {Object} etat  App.etat ({recettes, depenses, paiements, eleves, classes, annee})
   * @param {Object} options { debut, fin } pour ne contrôler qu'une période
   * @returns {{anomalies: Array, resume: Object}}
   */
  function analyser(etat, options = {}) {
    const e = etat || {};
    const recettes = arr(e.recettes);
    const depenses = arr(e.depenses);
    const paiements = arr(e.paiements);
    const eleves = arr(e.eleves);
    const classes = arr(e.classes);
    const annee = e.annee || {};
    const debutAnnee = iso(annee.dateDebut);
    const finAnnee = iso(annee.dateFin);
    const auj = (typeof U !== 'undefined' && U.todayISO) ? U.todayISO() : new Date().toISOString().slice(0, 10);
    const anomalies = [];

    const ajouter = (a) => {
      anomalies.push({
        gravite: 'alerte',
        categorie: 'donnees',
        ecran: '',
        lien: '',
        correction: null,
        ...a,
        id: a.id || `${a.code}:${a.cible || anomalies.length}`
      });
    };
    const horsPeriode = (d) => {
      const x = iso(d);
      if (options.debut && x && x < options.debut) return true;
      if (options.fin && x && x > options.fin) return true;
      return false;
    };

    /* ---------- 1. Dépenses ---------- */
    const numerosDep = new Map();
    depenses.forEach(d => {
      const ref = d.numero || '(sans numéro)';
      const lien = '#/depenses';
      if (d.statut !== 'annulee') {
        const totalLignes = Calc.totalFacture(d.lignes || []);
        const montant = num(d.montant);
        if (arr(d.lignes).length && totalLignes > 0 && Math.abs(totalLignes - montant) >= 1) {
          ajouter({
            code: 'depense_montant_lignes', gravite: 'erreur', cible: d.id, ecran: 'Dépenses et factures', lien,
            titre: `Dépense ${ref} : montant incohérent`,
            message: `Le montant enregistré (${fmt(montant)}) ne correspond pas à la somme des lignes (${fmt(totalLignes)}), soit un écart de ${fmt(montant - totalLignes)}. Les rapports utilisent le montant enregistré.`,
            correction: { action: 'recalculer_montant_depense', libelle: 'Aligner le montant sur les lignes', valeur: totalLignes },
            donnees: { avant: montant, apres: totalLignes }
          });
        }
        if (!montant || montant <= 0) {
          ajouter({
            code: 'depense_sans_montant', gravite: 'erreur', cible: d.id, ecran: 'Dépenses et factures', lien,
            titre: `Dépense ${ref} : montant absent`,
            message: `La dépense « ${d.fournisseur || '—'} » n’a pas de montant positif : elle est comptée pour 0 F dans les totaux.`,
            correction: arr(d.lignes).length ? { action: 'recalculer_montant_depense', libelle: 'Calculer depuis les lignes', valeur: Calc.totalFacture(d.lignes) } : null
          });
        }
        if (!norm(d.nature)) {
          ajouter({
            code: 'depense_sans_nature', gravite: 'alerte', cible: d.id, ecran: 'Dépenses et factures', lien,
            titre: `Dépense ${ref} : nature absente`,
            message: 'La répartition des dépenses par nature classe cette pièce dans « Autres dépenses ».'
          });
        }
      }
      if (!iso(d.date)) {
        ajouter({
          code: 'operation_sans_date', gravite: 'erreur', cible: d.id, ecran: 'Dépenses et factures', lien,
          titre: `Dépense ${ref} : date absente`,
          message: 'Sans date, la pièce ne peut pas être classée dans une période : elle est présentée dans les rapports et pèse sur le solde. Renseignez sa date pour la classer correctement.'
        });
      } else if (d.statut !== 'annulee') {
        if (iso(d.date) > auj) {
          ajouter({
            code: 'date_future', gravite: 'alerte', cible: d.id, ecran: 'Dépenses et factures', lien,
            titre: `Dépense ${ref} : date future`,
            message: `La dépense est datée du ${iso(d.date).split('-').reverse().join('/')}, après aujourd’hui : elle apparaît dans les rapports des périodes à venir.`
          });
        }
        if ((debutAnnee && iso(d.date) < debutAnnee) || (finAnnee && iso(d.date) > finAnnee)) {
          ajouter({
            code: 'hors_annee', gravite: 'alerte', cible: d.id, ecran: 'Dépenses et factures', lien,
            titre: `Dépense ${ref} : hors année scolaire`,
            message: `Datée du ${iso(d.date).split('-').reverse().join('/')}, elle est enregistrée dans l’année ${annee.libelle || ''} mais sort de la période ${debutAnnee || '?'} → ${finAnnee || '?'} : les rapports de l’année ne la retiennent pas.`
          });
        }
        if (horsPeriode(d.date)) return;
      }
      const cle = norm(d.numero);
      if (cle) numerosDep.set(cle, (numerosDep.get(cle) || 0) + 1);
    });
    numerosDep.forEach((n, numero) => {
      if (n > 1) {
        ajouter({
          code: 'numero_double', gravite: 'erreur', cible: numero, ecran: 'Dépenses et factures', lien: '#/depenses',
          titre: `N° de pièce « ${numero} » attribué ${n} fois`,
          message: 'Deux dépenses portent le même numéro : le rapprochement avec les justificatifs devient ambigu.'
        });
      }
    });

    /* ---------- 2. Recettes ---------- */
    recettes.forEach(r => {
      const ref = r.numero || '(sans numéro)';
      const lien = '#/recettes';
      if (r.statut !== 'annulee') {
        const montant = num(r.montant);
        const parQuantite = Calc.montantQuantite(r);
        if (parQuantite > 0 && Math.abs(parQuantite - montant) >= 1) {
          ajouter({
            code: 'recette_montant_quantite', gravite: 'erreur', cible: r.id, ecran: 'Autres recettes', lien,
            titre: `Recette ${ref} : montant et quantité × prix incohérents`,
            message: `Le montant enregistré est ${fmt(montant)} alors que ${num(r.quantite)} × ${fmt(num(r.prixUnitaire))} donne ${fmt(parQuantite)} (écart de ${fmt(montant - parQuantite)}). Le montant enregistré est utilisé dans les rapports.`,
            correction: { action: 'aligner_recette', libelle: 'Aligner le montant sur quantité × prix', valeur: parQuantite },
            donnees: { avant: montant, apres: parQuantite }
          });
        }
        if (!montant || montant <= 0) {
          ajouter({
            code: 'recette_sans_montant', gravite: 'erreur', cible: r.id, ecran: 'Autres recettes', lien,
            titre: `Recette ${ref} : montant absent`,
            message: `La recette « ${r.source || '—'} » n’a pas de montant positif : elle est comptée pour 0 F.`
          });
        }
        if (!norm(r.categorie)) {
          ajouter({
            code: 'recette_sans_categorie', gravite: 'alerte', cible: r.id, ecran: 'Autres recettes', lien,
            titre: `Recette ${ref} : catégorie absente`,
            message: 'La répartition des recettes par catégorie la classe dans « Autres recettes ».'
          });
        }
      }
      if (!iso(r.date)) {
        ajouter({
          code: 'operation_sans_date', gravite: 'erreur', cible: r.id, ecran: 'Autres recettes', lien,
          titre: `Recette ${ref} : date absente`,
          message: 'Une opération sans date est exclue des rapports de période tout en pesant sur le solde.'
        });
      } else if (r.statut !== 'annulee') {
        if (iso(r.date) > auj) {
          ajouter({
            code: 'date_future', gravite: 'alerte', cible: r.id, ecran: 'Autres recettes', lien,
            titre: `Recette ${ref} : date future`,
            message: 'La recette est datée après aujourd’hui : elle apparaîtra dans les rapports des périodes à venir.'
          });
        }
        if ((debutAnnee && iso(r.date) < debutAnnee) || (finAnnee && iso(r.date) > finAnnee)) {
          ajouter({
            code: 'hors_annee', gravite: 'alerte', cible: r.id, ecran: 'Autres recettes', lien,
            titre: `Recette ${ref} : hors année scolaire`,
            message: 'Sa date sort de la période de l’année scolaire active : les rapports de l’année ne la retiennent pas.'
          });
        }
        if (horsPeriode(r.date)) return;
      }
    });

    /* ---------- 3. Inscriptions et encaissements ---------- */
    const parEleve = new Map(eleves.map(x => [x.id, x]));
    const parClasse = new Map(classes.map(c => [c.id, c]));
    paiements.forEach(pt => {
      if (pt.statut === 'annulee') return;
      const eleve = parEleve.get(pt.eleveId);
      if (!eleve) {
        ajouter({
          code: 'paiement_orphelin', gravite: 'erreur', cible: pt.id, ecran: 'Inscriptions', lien: '#/inscriptions',
          titre: `Encaissement ${pt.numeroRecu || ''} sans élève`,
          message: `Cet encaissement de ${fmt(pt.montant)} référence un élève absent de l’année : il pèse sur les totaux mais dans aucun effectif. Le rapprochement avec les recettes devient impossible.`
        });
        return;
      }
      if (pt.classeId && pt.classeId !== eleve.classeId) {
        const cl = parClasse.get(pt.classeId), ce = parClasse.get(eleve.classeId);
        ajouter({
          code: 'paiement_classe', gravite: 'alerte', cible: pt.id, ecran: 'Inscriptions', lien: '#/inscriptions',
          titre: `Encaissement ${pt.numeroRecu || ''} : classe incohérente`,
          message: `L’encaissement porte la classe ${cl ? cl.nom : '?'} alors que l’élève ${eleve.prenom} ${eleve.nom} est en ${ce ? ce.nom : '?'} (changement de classe). Les rapports rattachent l’encaissement à l’élève ; le champ historique peut être aligné.`,
          correction: { action: 'aligner_classe_paiement', libelle: 'Aligner sur la classe actuelle de l’élève', valeur: eleve.classeId }
        });
      }
      const recLignes = recettes.filter(r => r.paiementId === pt.id || r.id === pt.recetteId);
      if (recLignes.length && arr(recLignes).some(r => num(r.montant) !== num(pt.montant))) {
        ajouter({
          code: 'paiement_recette_ecart', gravite: 'erreur', cible: pt.id, ecran: 'Inscriptions', lien: '#/inscriptions',
          titre: `Encaissement ${pt.numeroRecu || ''} : recette liée différente`,
          message: `La recette enregistrée ne porte pas le même montant que l’encaissement (${fmt(pt.montant)}) : le total de caisse et le total des inscriptions divergent.`
        });
      }
    });

    // Trop-perçu : un seul signalement par élève (et non un par encaissement)
    eleves.forEach(eleve => {
      if (eleve.actif === false) return;
      const attendu = Calc.attenduEleve(eleve, (parClasse.get(eleve.classeId) || {}).montantUnitaire || 0);
      if (attendu <= 0) return;
      const encaisse = Calc.encaisseEleve(paiements, eleve.id);
      if (encaisse > attendu) {
        ajouter({
          code: 'trop_percu', gravite: 'alerte', cible: eleve.id, ecran: 'Inscriptions', lien: '#/inscriptions',
          titre: `Trop-perçu : ${eleve.prenom} ${eleve.nom}`,
          message: `${fmt(encaisse)} encaissés pour ${fmt(attendu)} attendus (${fmt(encaisse - attendu)} de trop). Le reste à percevoir est ramené à 0 : vérifiez s’il s’agit d’une contribution exceptionnelle ou d’une double saisie.`
        });
      }
    });

    /* ---------- 4. Élèves et classes ---------- */
    eleves.forEach(el => {
      if (!parClasse.has(el.classeId)) {
        ajouter({
          code: 'eleve_sans_classe', gravite: 'erreur', cible: el.id, ecran: 'Classes et élèves', lien: '#/classes',
          titre: `Élève sans classe : ${el.prenom} ${el.nom}`,
          message: 'Il est absent de tous les rapports par classe alors que ses encaissements éventuels comptent dans la caisse.'
        });
      }
      if (el.actif === false && Calc.encaisseEleve(paiements, el.id) > 0) {
        ajouter({
          code: 'eleve_retire_encaisse', gravite: 'info', cible: el.id, ecran: 'Inscriptions', lien: '#/inscriptions',
          titre: `Élève retiré mais encaissé : ${el.prenom} ${el.nom}`,
          message: `${fmt(Calc.encaisseEleve(paiements, el.id))} d’encaissements sont conservés : ils restent dans les totaux de caisse et dans l’historique, mais l’élève ne figure plus dans les effectifs.`
        });
      }
      if (!el.exonere && num(el.montantAttendu) < 0) {
        ajouter({
          code: 'montant_negatif', gravite: 'erreur', cible: el.id, ecran: 'Classes et élèves', lien: '#/classes',
          titre: `Montant attendu négatif : ${el.prenom} ${el.nom}`,
          message: 'Un montant attendu négatif fausse le total attendu de sa classe.'
        });
      }
    });

    /* ---------- 5. Doublons probables ---------- */
    const vusDep = new Map();
    depenses.filter(d => d.statut !== 'annulee').forEach(d => {
      const cle = `${iso(d.date)}|${norm(d.fournisseur)}|${num(d.montant)}`;
      if (vusDep.has(cle) && num(d.montant) > 0) {
        ajouter({
          code: 'doublon_depense', gravite: 'alerte', cible: d.id, ecran: 'Dépenses et factures', lien: '#/depenses',
          titre: `Double saisie probable : ${d.numero} / ${vusDep.get(cle).numero}`,
          message: `Même date, même fournisseur et même montant (${fmt(d.montant)}). Annulez la pièce en double si nécessaire.`
        });
      } else vusDep.set(cle, d);
    });
    const vusRec = new Map();
    recettes.filter(r => r.statut !== 'annulee' && r.origine !== 'paiement').forEach(r => {
      const cle = `${iso(r.date)}|${norm(r.source)}|${num(r.montant)}`;
      if (vusRec.has(cle) && num(r.montant) > 0) {
        ajouter({
          code: 'doublon_recette', gravite: 'alerte', cible: r.id, ecran: 'Autres recettes', lien: '#/recettes',
          titre: `Double saisie probable : ${r.numero} / ${vusRec.get(cle).numero}`,
          message: `Même date, même source et même montant (${fmt(r.montant)}).`
        });
      } else vusRec.set(cle, r);
    });

    /* ---------- 6. Rapprochement inscriptions ↔ recettes ---------- */
    const totalPaiements = paiements.filter(p => p.statut !== 'annulee').reduce((s, p) => s + num(p.montant), 0);
    const recettesInscription = recettes.filter(r => r.statut !== 'annulee' && (r.origine === 'paiement' || r.paiementId))
      .reduce((s, r) => s + num(r.montant), 0);
    if (recettesInscription > 0 && Math.abs(totalPaiements - recettesInscription) > 0) {
      ajouter({
        code: 'rapprochement_inscriptions', gravite: 'alerte', cible: 'inscriptions', ecran: 'Inscriptions', lien: '#/inscriptions',
        titre: 'Rapprochement inscriptions / recettes',
        message: `Encaissements d’inscription : ${fmt(totalPaiements)} · recettes correspondantes : ${fmt(recettesInscription)} · écart ${fmt(totalPaiements - recettesInscription)}. Un encaissement sans recette (ou l’inverse) déséquilibre le rapport de caisse.`
      });
    }

    // Dédoublonnage : une même anomalie (code + cible + libellé) n'est signalée qu'une fois
    const uniques = [];
    anomalies.forEach(a => {
      if (!uniques.some(x => x.code === a.code && String(x.cible) === String(a.cible) && x.titre === a.titre)) uniques.push(a);
    });
    anomalies.length = 0;
    uniques.forEach(a => anomalies.push(a));

    const resume = {
      total: anomalies.length,
      erreurs: anomalies.filter(a => a.gravite === 'erreur').length,
      alertes: anomalies.filter(a => a.gravite === 'alerte').length,
      infos: anomalies.filter(a => a.gravite === 'info').length,
      corrigeables: anomalies.filter(a => a.correction).length,
      ok: anomalies.filter(a => a.gravite === 'erreur').length === 0
    };
    anomalies.sort((a, b) => (GRAVITES[b.gravite] || 0) - (GRAVITES[a.gravite] || 0));
    return { anomalies, resume, controleLe: new Date().toISOString() };
  }

  /* ---------------------------------------------------------------------
     2. Vérification arithmétique d'un rapport déjà construit
     --------------------------------------------------------------------- */

  /** Convertit « 1 234 F » ou « 1234 » en nombre. */
  function nb(v) {
    if (typeof v === 'number') return Math.round(v);
    const t = String(v === null || v === undefined ? '' : v).replace(/[^\d,-]/g, '').replace(',', '.');
    if (!t || t === '-') return 0;
    const n = Number(t);
    return Number.isFinite(n) ? Math.round(n) : 0;
  }

  /**
   * Contrôle un rapport : total des lignes vs pied de tableau, solde de fin
   * recalculé, cohérence de la synthèse. Renvoie { verdict, ecarts, lignes }.
   */
  function verifierRapport(rapport, etat) {
    const ecarts = [];
    const ok = [];
    if (!rapport) return { verdict: 'indisponible', ecarts, ok };
    const e = etat || (typeof App !== 'undefined' ? App.etat : {}) || {};
    const foot = arr(rapport.foot)[0] || [];
    const body = arr(rapport.body);

    // a) Somme des colonnes numériques (Recette / Dépense / Montant) = pied
    const entetes = arr(arr(rapport.head)[0]).map(x => norm(x));
    const colMontant = entetes.findIndex(t => /^(montant|recettes?|dépenses?|depenses?)$/.test(t));
    if (foot.length && colMontant >= 0 && body.length) {
      // Seules les lignes de détail comptent : on écarte les en-têtes de rubrique
      // (« RECETTES », « DÉPENSES ») et les lignes de synthèse (total, résultat, solde).
      const corps = body.filter(l => {
        const libelle = String(l[0] || '').trim();
        return libelle && !/total|totaux|résultat|resultat|solde|^recettes?$|^d[ée]penses?$/i.test(libelle);
      });
      const somme = corps.reduce((s, l) => s + nb(l[colMontant]), 0);
      const pied = foot.find(c => /total|totaux/i.test(String(c || ''))) ? nb(foot[colMontant]) : null;
      if (pied !== null && !corps.length) {
        ok.push({ code: 'pied_vs_lignes', message: `Total du pied : ${fmt(pied)} (rapport de synthèse, aucune ligne de détail).` });
      } else if (pied !== null && Math.abs(somme - pied) > 0) {
        ecarts.push({
          code: 'pied_vs_lignes',
          message: `Total du pied (${fmt(pied)}) ≠ somme des lignes détaillées (${fmt(somme)}).`
        });
      } else if (pied !== null) {
        ok.push({ code: 'pied_vs_lignes', message: `Total du pied = somme des lignes (${fmt(pied)}).` });
      }
    }

    // b) Solde de fin = solde de début + recettes − dépenses (recalcul indépendant)
    const s = rapport.synthese || null;
    if (s) {
      const attendu = nb(s.soldeDebut) + nb(s.recettes) - nb(s.depenses);
      if (Math.abs(attendu - nb(s.soldeFin)) > 0) {
        ecarts.push({
          code: 'solde_fin',
          message: `Solde de fin annoncé ${fmt(nb(s.soldeFin))} alors que le recalcul (recettes − dépenses imputées au solde contrôlé) donne ${fmt(attendu)}.`
        });
      } else {
        ok.push({ code: 'solde_fin', message: `Solde de fin vérifié : ${fmt(attendu)} (recettes − dépenses imputées au solde contrôlé).` });
      }
    }

    // c) Parts en pourcentage : la somme doit rester proche de 100 %
    if (entetes.includes('part') && body.length) {
      const iPct = entetes.indexOf('part');
      // Un rapport peut contenir plusieurs rubriques (recettes, dépenses) : les parts
      // se totalisent à 100 % à l'intérieur de chaque rubrique, pas sur tout le tableau.
      const rubriques = [];
      let courante = null;
      body.forEach(l => {
        const libelle = String(l[0] || '').trim();
        const vide = l.slice(1).every(c => String(c === null || c === undefined ? '' : c).trim() === '');
        if (libelle && vide) { courante = { titre: libelle, parts: [] }; rubriques.push(courante); return; }
        if (courante && nb(l[iPct]) > 0) courante.parts.push(nb(l[iPct]));
      });
      if (!rubriques.length) {
        const parts = body.map(l => nb(l[iPct])).filter(v => v > 0);
        if (parts.length > 1) rubriques.push({ titre: 'rapport', parts });
      }
      rubriques.filter(r => r.parts.length > 1).forEach(r => {
        const somme = r.parts.reduce((a, b) => a + b, 0);
        if (Math.abs(somme - 100) > 1) {
          ecarts.push({ code: 'parts', message: `Rubrique « ${r.titre} » : la somme des parts est ${somme} % (arrondis), les pourcentages ne totalisent pas 100 %.` });
        } else ok.push({ code: 'parts', message: `Rubrique « ${r.titre} » : somme des parts ${somme} %.` });
      });
    }

    // d) Rapprochement avec les données sources quand le rapport porte sur toute l'année
    if (rapport.portee === 'annee' && e.recettes) {
      const tRec = Calc.totalRecettes(e.recettes);
      const tDep = Calc.totalDepenses(e.depenses || []);
      const piedRec = foot.length && entetes.includes('recettes') ? nb(foot[entetes.indexOf('recettes')]) : null;
      const piedDep = foot.length && (entetes.includes('dépenses') || entetes.indexOf('depenses') >= 0)
        ? nb(foot[entetes.indexOf('dépenses') >= 0 ? entetes.indexOf('dépenses') : entetes.indexOf('depenses')]) : null;
      if (piedRec !== null && Math.abs(piedRec - tRec) > 0) {
        ecarts.push({ code: 'source_recettes', message: `Recettes du rapport ${fmt(piedRec)} ≠ total des recettes enregistrées ${fmt(tRec)}.` });
      }
      if (piedDep !== null && Math.abs(piedDep - tDep) > 0) {
        ecarts.push({ code: 'source_depenses', message: `Dépenses du rapport ${fmt(piedDep)} ≠ total des dépenses enregistrées ${fmt(tDep)}.` });
      }
    }

    const verdict = ecarts.length ? 'ecart' : 'ok';
    return { verdict, ecarts, ok, verifieLe: new Date().toISOString() };
  }

  /* ---------------------------------------------------------------------
     3. Corrections assistées (toujours journalisées)
     --------------------------------------------------------------------- */

  const ACTIONS = {
    recalculer_montant_depense: 'Montant de dépense recalculé depuis ses lignes',
    aligner_recette: 'Montant de recette aligné sur quantité × prix unitaire',
    aligner_classe_paiement: 'Classe de l’encaissement alignée sur celle de l’élève'
  };

  /**
   * Applique une correction. Renvoie { fait: bool, message }.
   * @param {Object} anomalie  entrée renvoyée par analyser()
   */
  async function corriger(anomalie) {
    if (!anomalie || !anomalie.correction) return { fait: false, message: 'Aucune correction automatique pour cette anomalie.' };
    if (typeof Auth !== 'undefined' && Auth.peut && !Auth.peut('ecriture')) {
      return { fait: false, message: 'Votre rôle ne permet pas de modifier les données.' };
    }
    const { action, valeur } = anomalie.correction;
    try {
      if (action === 'recalculer_montant_depense') {
        const d = App.etat.depenses.find(x => x.id === anomalie.cible);
        if (!d) return { fait: false, message: 'Dépense introuvable.' };
        const avant = num(d.montant);
        const apres = Number.isFinite(valeur) && valeur > 0 ? Math.round(valeur) : Calc.totalFacture(d.lignes || []);
        if (!apres) return { fait: false, message: 'Les lignes de cette dépense ne permettent pas de calculer un montant.' };
        await DB.ecrire('depenses', {
          ...d, montant: apres, modifieLe: U.nowISO(), modifiePar: Auth.nomCourant(),
          historique: [...(d.historique || []), {
            modifieLe: U.nowISO(), modifiePar: Auth.nomCourant(),
            motif: 'Contrôle des données : montant aligné sur les lignes',
            avant: { montant: avant }, apres: { montant: apres }
          }]
        });
        await DB.log('correction_controle', 'depense', d.id, { numero: d.numero, action, avant, apres });
      } else if (action === 'aligner_recette') {
        const r = App.etat.recettes.find(x => x.id === anomalie.cible);
        if (!r) return { fait: false, message: 'Recette introuvable.' };
        const avant = num(r.montant);
        await DB.ecrire('recettes', {
          ...r, montant: Math.round(valeur), modifieLe: U.nowISO(), modifiePar: Auth.nomCourant(),
          historique: [...(r.historique || []), {
            modifieLe: U.nowISO(), modifiePar: Auth.nomCourant(),
            motif: 'Contrôle des données : montant aligné sur quantité × prix unitaire',
            avant: { montant: avant }, apres: { montant: Math.round(valeur) }
          }]
        });
        await DB.log('correction_controle', 'recette', r.id, { numero: r.numero, action, avant, apres: Math.round(valeur) });
      } else if (action === 'aligner_classe_paiement') {
        const p = App.etat.paiements.find(x => x.id === anomalie.cible);
        if (!p) return { fait: false, message: 'Encaissement introuvable.' };
        const avant = p.classeId;
        await DB.ecrire('paiements', { ...p, classeId: valeur, modifieLe: U.nowISO(), modifiePar: Auth.nomCourant() });
        // La recette liée suit la même classe
        const rec = App.etat.recettes.find(x => x.paiementId === p.id || x.id === p.recetteId);
        if (rec && rec.classeId !== valeur) await DB.ecrire('recettes', { ...rec, classeId: valeur });
        await DB.log('correction_controle', 'paiement', p.id, { numeroRecu: p.numeroRecu, action, avant, apres: valeur });
      } else {
        return { fait: false, message: 'Correction non reconnue.' };
      }
      await App.recharger();
      return { fait: true, message: ACTIONS[action] || 'Correction appliquée.' };
    } catch (err) {
      console.error(err);
      return { fait: false, message: err.message || 'La correction a échoué.' };
    }
  }

  /** Applique d'un coup toutes les corrections automatiques de la liste. */
  async function corrigerTout(anomalies) {
    const corrigeables = arr(anomalies).filter(a => a.correction);
    let faites = 0;
    const echecs = [];
    for (const a of corrigeables) {
      const r = await corriger(a);
      if (r.fait) faites++; else echecs.push(`${a.titre} : ${r.message}`);
    }
    if (faites) await App.recharger();
    return { faites, echecs, restantes: corrigeables.length - faites };
  }

  /* ---------------------------------------------------------------------
     4. Rendu HTML (utilisé par l'écran Rapports et les documents)
     --------------------------------------------------------------------- */

  const ICONES = { erreur: '⛔', alerte: '⚠️', info: 'ℹ️' };
  const LIBELLES = { erreur: 'Erreur de données', alerte: 'À vérifier', info: 'Information' };

  /** Bloc HTML des anomalies (aperçu écran). */
  function html(analyse, { compact = false, avecActions = true } = {}) {
    if (!analyse || !analyse.anomalies.length) {
      return `<div class="bandeau succes"><span class="ico">✅</span><div>
        <b>Aucune anomalie détectée</b> : les données de l’année sont cohérentes avec les calculs des rapports.</div></div>`;
    }
    const r = analyse.resume;
    const liste = compact ? analyse.anomalies.filter(a => a.gravite !== 'info').slice(0, 8) : analyse.anomalies;
    return `<div class="bandeau ${r.erreurs ? 'danger' : 'attention'} ecart-bas"><span class="ico">${r.erreurs ? '⛔' : '⚠️'}</span><div>
        <b>${r.total} anomalie(s) détectée(s)</b> — ${r.erreurs} erreur(s) de calcul, ${r.alertes} point(s) à vérifier, ${r.infos} information(s).
        ${r.corrigeables ? `<br>${r.corrigeables} anomalie(s) peuvent être corrigées automatiquement, sans perdre l’historique.` : ''}</div></div>
      <div class="liste-anomalies">
      ${liste.map(a => `<div class="anomalie gravite-${a.gravite}">
          <div class="anomalie-entete">
            <span class="puce puce-${a.gravite === 'erreur' ? 'rouge' : (a.gravite === 'alerte' ? 'or' : 'gris')}">${ICONES[a.gravite]} ${LIBELLES[a.gravite]}</span>
            <b>${UI.esc(a.titre)}</b>
          </div>
          <div class="petit">${UI.esc(a.message)}</div>
          <div class="barre-boutons ecart-haut" style="margin-top:6px">
            ${a.lien ? `<a class="btn btn-petit" href="${a.lien}" data-aller="${UI.esc(a.ecran)}">Ouvrir ${UI.esc(a.ecran || 'l’écran')}</a>` : ''}
            ${avecActions && a.correction ? `<button class="btn btn-petit btn-primaire" data-corriger="${UI.esc(a.id)}">🔧 ${UI.esc(a.correction.libelle)}</button>` : ''}
          </div>
        </div>`).join('')}
      </div>
      ${compact && analyse.anomalies.length > liste.length ? `<p class="petit muet">… ${analyse.anomalies.length - liste.length} autre(s) anomalie(s) affichée(s) dans l’écran Rapports.</p>` : ''}`;
  }

  /** Lignes de texte pour les documents (PDF / Excel / impression). */
  function lignesDocument(rapport) {
    const c = rapport && rapport.controles;
    if (!c) return [];
    const lignes = [];
    if (c.verification) {
      lignes.push([c.verification.verdict === 'ok'
        ? 'Contrôle arithmétique du rapport : conforme'
        : 'Contrôle arithmétique du rapport : ÉCART DÉTECTÉ']);
      c.verification.ecarts.forEach(x => lignes.push(['   ⛔ ' + x.message]));
      c.verification.ok.slice(0, 3).forEach(x => lignes.push(['   ✔ ' + x.message]));
    }
    if (c.analyse && c.analyse.resume.total) {
      const r = c.analyse.resume;
      lignes.push([`Données à vérifier : ${r.erreurs} erreur(s), ${r.alertes} alerte(s), ${r.infos} information(s)`]);
      c.analyse.anomalies.slice(0, 6).forEach(a => lignes.push([`   ${ICONES[a.gravite]} ${a.titre} — ${a.message}`]));
      if (c.analyse.anomalies.length > 6) lignes.push([`   … ${c.analyse.anomalies.length - 6} autre(s) anomalie(s), voir l’écran Rapports`]);
    } else if (c.analyse) {
      lignes.push(['Données contrôlées : aucune anomalie détectée']);
    }
    return lignes;
  }

  return { analyser, verifierRapport, corriger, corrigerTout, html, lignesDocument, nb, GRAVITES, LIBELLES, ACTIONS };
})();

/* Export global (accès depuis la console, les tests et les documents) */
if (typeof window !== 'undefined') {
  window.Controles = Controles;
}
if (typeof module !== 'undefined' && module.exports) module.exports = Controles;
