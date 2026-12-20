/* ============ INSCRIPTIONS ET ENCAISSEMENTS (avec reçus numérotés) ============ */
const ModInscriptions = {
  titre: 'Inscriptions et encaissements',
  sous: 'Paiements par élève, paiements partiels, exonérations et reçus',

  async render(el) {
    const e = App.etat;
    const eleves = e.eleves.filter(x => x.actif !== false);
    const syntheses = e.classes.map(c => Calc.syntheseClasse(c, eleves, e.paiements));
    const tot = syntheses.reduce((a, s) => ({ attendu: a.attendu + s.attendu, encaisse: a.encaisse + s.encaisse, reste: a.reste + s.reste, effectif: a.effectif + s.effectif }), { attendu: 0, encaisse: 0, reste: 0, effectif: 0 });

    // Filtres — le masquage des élèves soldés est mémorisé dans les préférences
    if (!this.filtre) {
      this.filtre = {
        classeId: '', recherche: '', statut: '', mode: '', tri: '',
        masquerSoldes: !!(e.parametres && e.parametres.masquerElevesSoldes)
      };
    }
    const f = this.filtre;
    // Liens directs depuis le tableau de bord : #/inscriptions?statut=reste&classe=ID
    const paramsLien = new URLSearchParams(location.hash.split('?')[1] || '');
    if (paramsLien.get('statut')) f.statut = paramsLien.get('statut');
    if (paramsLien.get('classe')) f.classeId = paramsLien.get('classe');
    let liste = eleves.slice();
    if (f.classeId) liste = liste.filter(x => x.classeId === f.classeId);
    if (f.recherche) {
      const q = f.recherche.toLowerCase();
      liste = liste.filter(x => `${x.prenom} ${x.nom}`.toLowerCase().includes(q) || String(x.numeroOrdre) === q);
    }
    const enrichis = liste.map(x => {
      const classe = e.classes.find(c => c.id === x.classeId);
      const att = Calc.attenduEleve(x, classe ? classe.montantUnitaire : 0);
      const enc = Calc.encaisseEleve(e.paiements, x.id);
      return { ...x, classeNom: classe ? classe.nom : '—', attendu: att, encaisse: enc, reste: Math.max(0, att - enc) };
    }).sort((a, b) => String(a.classeNom).localeCompare(String(b.classeNom)) || (a.numeroOrdre || 999) - (b.numeroOrdre || 999));
    let affiches = enrichis;
    if (f.statut === 'reste') affiches = affiches.filter(x => x.reste > 0);
    if (f.statut === 'impaye') affiches = affiches.filter(x => x.encaisse === 0 && x.attendu > 0);
    if (f.statut === 'partiel') affiches = affiches.filter(x => x.encaisse > 0 && x.encaisse < x.attendu);
    if (f.statut === 'solde') affiches = affiches.filter(x => x.attendu > 0 && x.encaisse >= x.attendu);
    if (f.statut === 'exonere') affiches = affiches.filter(x => x.exonere);
    // Masquage des élèves qui n'ont plus rien à payer (soldés ou exonérés)
    const restants = affiches.length;
    if (f.masquerSoldes) affiches = affiches.filter(x => x.reste > 0);
    const masques = restants - affiches.length;

    // Tri d'affichage : par défaut classe puis numéro d'ordre ; « reste
    // décroissant » met en tête les plus gros restes à percevoir.
    const tris = {
      resteDesc: (a, b) => b.reste - a.reste || String(a.classeNom).localeCompare(String(b.classeNom)),
      resteAsc: (a, b) => a.reste - b.reste || String(a.classeNom).localeCompare(String(b.classeNom)),
      nom: (a, b) => `${a.nom} ${a.prenom}`.localeCompare(`${b.nom} ${b.prenom}`),
      classe: (a, b) => String(a.classeNom).localeCompare(String(b.classeNom)) || (a.numeroOrdre || 999) - (b.numeroOrdre || 999)
    };
    if (tris[f.tri]) affiches = affiches.slice().sort(tris[f.tri]);

    // Totaux des seules lignes affichées (utile pour isoler les restes à percevoir)
    const sousTotaux = affiches.reduce((a, x) => ({
      attendu: a.attendu + x.attendu, encaisse: a.encaisse + x.encaisse, reste: a.reste + x.reste
    }), { attendu: 0, encaisse: 0, reste: 0 });
    const filtreRestes = (f.statut === 'reste' || f.masquerSoldes);

    const peutEcrire = Auth.peut('ecriture');
    const paiementsRecents = e.paiements.slice().sort((a, b) => String(b.date).localeCompare(String(a.date)) || String(b.creeLe || '').localeCompare(String(a.creeLe || ''))).slice(0, 25);

    el.innerHTML = UI.entetePage('Inscriptions et encaissements',
      `Année ${App.anneeLibelle()} · ${tot.effectif} élève(s) · ${U.fcfa(tot.encaisse)} encaissés sur ${U.fcfa(tot.attendu)} attendus`,
      `${peutEcrire ? `<button class="btn btn-primaire" id="btn-encaisser">➕ Nouvel encaissement</button>` : ''}
       <button class="btn" id="btn-etat-inscriptions">📄 État des inscriptions (PDF)</button>
       ${peutEcrire ? `<button class="btn" id="btn-importer-eleves">📥 Importer des élèves (Excel)</button>` : ''}
       <button class="btn" id="btn-modele">📄 Modèle Excel des élèves</button>`)
      + `<div class="grille-kpi">
        ${UI.kpi({ libelle: 'Montant attendu', valeur: U.fcfa(tot.attendu), sous: `${tot.effectif} élèves inscrits`, couleur: 'bleu', icone: '🎯' })}
        ${UI.kpi({ libelle: 'Montant encaissé', valeur: U.fcfa(tot.encaisse), sous: `${tot.attendu ? Math.round(tot.encaisse / tot.attendu * 100) : 0} % du montant attendu`, couleur: 'vert', icone: '✅' })}
        ${UI.kpi({ libelle: 'Reste à percevoir', valeur: U.fcfa(tot.reste), sous: `${enrichis.filter(x => x.reste > 0).length} élève(s) concerné(s)`, couleur: 'rouge', icone: '⏳' })}
        ${UI.kpi({ libelle: 'Encaissements validés', valeur: U.nombre(e.paiements.filter(Calc.estValide).length), sous: `dont ${e.paiements.filter(Calc.estAnnulee).length} annulé(s)`, couleur: 'or', icone: '🧾' })}
      </div>

      <div class="carte ecart-haut">
        <div class="carte-titre"><h2>🔎 Rechercher un élève</h2></div>
        <div class="carte-corps">
          <div class="filtres">
            <div class="champ"><label>Classe</label>
              <select id="f-classe"><option value="">Toutes les classes</option>
              ${e.classes.map(c => `<option value="${c.id}" ${f.classeId === c.id ? 'selected' : ''}>${UI.esc(c.nom)}</option>`).join('')}</select></div>
            <div class="champ"><label>Recherche (nom ou n° d’ordre)</label>
              <input id="f-recherche" value="${UI.esc(f.recherche)}" placeholder="ex. Diop ou 12"></div>
            <div class="champ"><label>Situation</label>
              <select id="f-statut">
                <option value="">Toutes</option>
                <option value="reste" ${f.statut === 'reste' ? 'selected' : ''}>⏳ Reste à percevoir (non soldés)</option>
                <option value="impaye" ${f.statut === 'impaye' ? 'selected' : ''}>Impayé</option>
                <option value="partiel" ${f.statut === 'partiel' ? 'selected' : ''}>Partiellement payé</option>
                <option value="solde" ${f.statut === 'solde' ? 'selected' : ''}>Soldé</option>
                <option value="exonere" ${f.statut === 'exonere' ? 'selected' : ''}>Exonéré</option>
              </select></div>
            <div class="champ"><label>Trier par</label>
              <select id="f-tri">
                <option value="" ${!f.tri ? 'selected' : ''}>Classe et numéro d’ordre</option>
                <option value="resteDesc" ${f.tri === 'resteDesc' ? 'selected' : ''}>Reste à percevoir (décroissant)</option>
                <option value="resteAsc" ${f.tri === 'resteAsc' ? 'selected' : ''}>Reste à percevoir (croissant)</option>
                <option value="nom" ${f.tri === 'nom' ? 'selected' : ''}>Nom de l’élève (A → Z)</option>
              </select></div>
            <div class="champ"><button class="btn" id="btn-reinit-filtres">Réinitialiser</button></div>
            <div class="champ large">
              <label class="case" title="N’afficher que les élèves qui doivent encore payer">
                <input type="checkbox" id="f-masquer-soldes" ${f.masquerSoldes ? 'checked' : ''}>
                🙈 Masquer les élèves encaissés (soldés et exonérés) — n’afficher que les non soldés
              </label>
              ${f.masquerSoldes ? `<small class="aide">${masques} élève(s) masqué(s) sur ${enrichis.length}. Ce choix est mémorisé.</small>` : ''}
            </div>
          </div>
        </div>
      </div>

      ${filtreRestes ? `<div class="bandeau ${sousTotaux.reste > 0 ? 'attention' : 'succes'} ecart-haut"><span class="ico">⏳</span><div>
        <b>${U.nombre(affiches.length)} élève(s)</b> ${f.statut === 'reste' ? 'avec un reste à percevoir' : 'affiché(s)'}
        · <b>${U.fcfa(sousTotaux.reste)}</b> restent à percevoir
        (attendu ${U.fcfa(sousTotaux.attendu)} − encaissé ${U.fcfa(sousTotaux.encaisse)}).
      </div></div>` : ''}

      <div class="carte ecart-haut">
        <div class="carte-titre"><h2>Élèves ${f.masquerSoldes ? 'à encaisser' : ''} (${affiches.length})</h2>
          <div class="outils">
            ${f.masquerSoldes ? `<span class="puce puce-vert">${masques} masqué(s)</span>` : ''}
            <span class="puce puce-gris">Paiements partiels autorisés</span></div></div>
        <div class="carte-corps serre">
          ${UI.tableau({
      videMsg: f.masquerSoldes
        ? 'Aucun élève en attente de paiement : tous les élèves affichés sont soldés. Décochez « Masquer les élèves encaissés » pour les revoir.'
        : 'Aucun élève ne correspond au filtre. Ajoutez des élèves dans « Classes et élèves ».',
      colonnes: [
        { libelle: 'N°', classe: 'num', format: x => x.numeroOrdre || '—' },
        { libelle: 'Élève', format: x => `<b>${UI.esc(x.prenom)} ${UI.esc(x.nom)}</b>${x.exonere ? ' <span class="puce puce-or">Exonéré</span>' : ''}` },
        { libelle: 'Classe', format: x => UI.esc(x.classeNom) },
        { libelle: 'Attendu', classe: 'num', format: x => U.fcfa(x.attendu) },
        { libelle: 'Payé', classe: 'num', format: x => `<span class="recette-texte">${U.fcfa(x.encaisse)}</span>` },
        { libelle: 'Reste', classe: 'num', format: x => `<span class="${x.reste > 0 ? 'depense-texte' : 'muet'}">${U.fcfa(x.reste)}</span>` },
        {
          libelle: 'Situation', format: x => {
            if (x.attendu === 0) return '<span class="puce puce-or">Exonéré</span>';
            if (x.encaisse >= x.attendu) return '<span class="puce puce-vert">Soldé</span>';
            if (x.encaisse > 0) return '<span class="puce puce-bleu">Partiel</span>';
            return '<span class="puce puce-rouge">Impayé</span>';
          }
        },
        {
          libelle: 'Actions', classe: 'actions-cell', format: x => {
            // Le bouton « Encaisser » disparaît dès que la contribution est
            // entièrement réglée : plus aucune saisie en double n'est possible.
            const solde = x.reste <= 0;
            const encaisser = (peutEcrire && !solde)
              ? `<button class="btn btn-petit btn-primaire" data-payer="${x.id}">💵 Encaisser</button>`
              : '';
            const marque = (solde && x.attendu > 0)
              ? '<span class="puce puce-vert" title="Contribution entièrement réglée">✔ Soldé</span>'
              : '';
            const fiche = peutEcrire
              ? `<button class="btn btn-petit btn-ico" data-fiche="${x.id}" title="Modifier l'élève ou changer de classe">🔀</button>`
              : '';
            const exo = Auth.peut('ecriture')
              ? `<button class="btn btn-petit btn-ico" data-exo="${x.id}" title="Exonération">🚫</button>`
              : '';
            return `${encaisser}${fiche}${marque}${exo}`;
          }
        }
      ],
      lignes: affiches,
      pied: affiches.length
        ? `<tr><td colspan="3">TOTAL AFFICHÉ (${U.nombre(affiches.length)} élève(s))</td>
             <td class="num">${U.fcfa(sousTotaux.attendu)}</td>
             <td class="num recette-texte">${U.fcfa(sousTotaux.encaisse)}</td>
             <td class="num depense-texte">${U.fcfa(sousTotaux.reste)}</td>
             <td colspan="2"></td></tr>`
        : ''
    })}
        </div>
      </div>

      <div class="carte ecart-haut">
        <div class="carte-titre"><h2>Derniers encaissements</h2>
          <div class="outils"><a class="btn btn-petit" href="#/journal">Voir tout le journal</a></div></div>
        <div class="carte-corps serre">
          ${UI.tableau({
      compacte: true,
      videMsg: 'Aucun encaissement enregistré pour cette année.',
      colonnes: [
        { libelle: 'Date', format: p => U.fmtDate(p.date) },
        { libelle: 'N° reçu', format: p => `<span class="mono petit">${UI.esc(p.numeroRecu)}</span>` },
        { libelle: 'Élève', format: p => { const x = e.eleves.find(y => y.id === p.eleveId); return x ? UI.esc(`${x.prenom} ${x.nom}`) : '—'; } },
        { libelle: 'Classe', format: p => UI.esc(App.classeNom(p.classeId)) },
        { libelle: 'Montant', classe: 'num', format: p => `<span class="recette-texte">${U.fcfa(p.montant)}</span>` },
        { libelle: 'Mode', format: p => UI.esc(p.mode || 'Espèces') },
        { libelle: 'Statut', format: p => UI.puceStatut(p.statut) },
        {
          libelle: 'Actions', classe: 'actions-cell', format: p => `
            <button class="btn btn-petit btn-ico" data-recu="${p.id}" title="Reçu PDF">🖨️</button>
            ${Auth.peut('annulation') && p.statut !== 'annulee' ? `<button class="btn btn-petit btn-ico btn-danger-doux" data-annuler-p="${p.id}" title="Annuler">✖</button>` : ''}`
        }
      ],
      lignes: paiementsRecents,
      classeLigne: p => p.statut === 'annulee' ? 'ligne-annulee' : ''
    })}
        </div>
      </div>`;

    /* ---------- Événements ---------- */
    const reRender = () => App.rendre();
    UI.$('#f-classe').onchange = (ev) => { this.filtre.classeId = ev.target.value; reRender(); };
    UI.$('#f-statut').onchange = (ev) => {
      this.filtre.statut = ev.target.value;
      if (ev.target.value === 'reste' && !this.filtre.tri) this.filtre.tri = 'resteDesc';
      reRender();
    };
    UI.$('#f-tri').onchange = (ev) => { this.filtre.tri = ev.target.value; reRender(); };
    UI.$('#f-recherche').oninput = UI.debounce((ev) => { this.filtre.recherche = ev.target.value; reRender(); }, 320);
    UI.$('#btn-reinit-filtres').onclick = async () => {
      this.filtre = { classeId: '', recherche: '', statut: '', mode: '', tri: '', masquerSoldes: false };
      await App.enregistrerPreference('masquerElevesSoldes', false);
      reRender();
    };
    UI.$('#f-masquer-soldes').onchange = async (ev) => {
      this.filtre.masquerSoldes = ev.target.checked;
      await App.enregistrerPreference('masquerElevesSoldes', ev.target.checked);
      UI.toast(ev.target.checked
        ? 'Seuls les élèves non soldés sont désormais affichés.'
        : 'Tous les élèves sont de nouveau affichés.', 'info');
      reRender();
    };
    const bi = UI.$('#btn-importer-eleves');
    if (bi) bi.onclick = () => ImportEleves.ouvrir();
    const bp = UI.$('#btn-encaisser');
    if (bp) bp.onclick = () => this.formEncaissement(null);
    UI.$('#btn-etat-inscriptions').onclick = () => Doc.versPDF(Doc.construire('inscriptions-classe'));
    UI.$('#btn-modele').onclick = () => this.modeleExcel();

    el.querySelectorAll('[data-payer]').forEach(b => b.onclick = () => this.formEncaissement(b.dataset.payer));
    el.querySelectorAll('[data-fiche]').forEach(b => b.onclick = () => {
      const e = App.etat.eleves.find(x => x.id === b.dataset.fiche);
      if (e) ModClasses.formEleve(e.classeId, e.id);
    });
    el.querySelectorAll('[data-exo]').forEach(b => b.onclick = () => this.formExoneration(b.dataset.exo));
    el.querySelectorAll('[data-recu]').forEach(b => b.onclick = () => {
      const p = App.etat.paiements.find(x => x.id === b.dataset.recu);
      Export.recuPDF(p, App.etat.eleves.find(x => x.id === p.eleveId), App.classe(p.classeId));
    });
    el.querySelectorAll('[data-annuler-p]').forEach(b => b.onclick = () => this.annulerPaiement(b.dataset.annulerP));

    // Lien direct depuis une autre page : #/inscriptions?eleve=ID
    const params = new URLSearchParams(location.hash.split('?')[1] || '');
    if (params.get('eleve')) {
      const id = params.get('eleve');
      history.replaceState(null, '', '#/inscriptions');
      setTimeout(() => this.formEncaissement(id), 200);
    }
  },

  /* ---------------- Encaissement ---------------- */
  async formEncaissement(eleveId) {
    if (!Auth.peut('ecriture')) return UI.toast('Votre rôle ne permet pas la saisie d’encaissements.', 'erreur');
    const e = App.etat;
    const eleves = e.eleves.filter(x => x.actif !== false);
    if (!eleves.length) return UI.toast('Aucun élève enregistré. Créez d’abord les élèves dans « Classes et élèves ».', 'erreur');
    const eleve = eleveId ? eleves.find(x => x.id === eleveId) : null;
    const classe = eleve ? e.classes.find(c => c.id === eleve.classeId) : null;
    const reste = eleve ? Calc.resteEleve(eleve, e.paiements, classe.montantUnitaire) : 0;

    const m = UI.modale({
      titre: '💵 Nouvel encaissement',
      corps: `<div class="bandeau info ecart-bas"><span class="ico">🧾</span><div>Un numéro de reçu est généré automatiquement. Un reçu imprimable est disponible immédiatement après validation.</div></div>
      <div class="formulaire">
        <div class="champ"><label>Classe <span class="req">*</span></label>
          <select id="e-classe">${UI.options(e.classes.filter(c => c.active !== false), classe ? classe.id : '', { vide: '— Choisir une classe —', valeur: c => c.id, libelle: c => c.nom })}</select></div>
        <div class="champ"><label>Élève <span class="req">*</span></label>
          <select id="e-eleve">${this.optionsEleves(classe ? classe.id : '', eleve ? eleve.id : '')}</select></div>
        <div class="champ"><label>Date de l’encaissement <span class="req">*</span></label>
          <input id="e-date" type="date" value="${U.todayISO()}" max="${U.todayISO()}"></div>
        <div class="champ"><label>Type de paiement</label>
          <select id="e-type">
            <option value="contribution">Contribution scolaire (inscription)</option>
            <option value="partiel">Paiement partiel</option>
            <option value="exceptionnelle">Contribution exceptionnelle</option>
          </select></div>
        <div class="champ champ-montant"><label>Montant encaissé (FCFA) <span class="req">*</span></label>
          <input id="e-montant" type="number" min="1" step="1" value="${reste > 0 ? reste : ''}">
          <small class="aide" id="e-aide">${eleve ? `Reste à payer pour cet élève : <b>${U.fcfa(reste)}</b>` : 'Sélectionnez un élève pour voir le reste à payer.'}</small></div>
        <div class="champ"><label>Mode de paiement <span class="req">*</span></label>
          <select id="e-mode">${MODES_PAIEMENT.map(x => `<option value="${x}">${x}</option>`).join('')}</select></div>
        <div class="champ"><label>Référence / n° transaction</label>
          <input id="e-ref" placeholder="ex. transaction Wave, reçu papier"></div>
        <div class="champ large"><label>Observations</label>
          <textarea id="e-obs" placeholder="facultatif"></textarea></div>
      </div>
      <div id="e-alertes" class="ecart-haut"></div>
      <div class="barre-boutons ecart-haut">
        <button type="button" class="btn btn-petit" id="e-solder">Solder le reste</button>
        <button type="button" class="btn btn-petit" id="e-brouillon-recu">Aperçu du prochain n° de reçu</button>
      </div>`,
      pied: `<button class="btn" data-fermer>Annuler</button>
             <button class="btn btn-primaire" id="e-valider">Enregistrer et générer le reçu</button>`,
      taille: 'large'
    });

    const majEleve = () => {
      const cid = UI.$('#e-classe').value;
      UI.$('#e-eleve').innerHTML = this.optionsEleves(cid, '');
      majInfos();
    };
    const eleveCourant = () => eleves.find(x => x.id === UI.$('#e-eleve').value) || null;
    const majInfos = () => {
      const el2 = eleveCourant();
      const c = el2 ? App.etat.classes.find(x => x.id === el2.classeId) : null;
      if (!el2) { UI.$('#e-aide').innerHTML = 'Sélectionnez un élève pour voir le reste à payer.'; return; }
      const r = Calc.resteEleve(el2, App.etat.paiements, c ? c.montantUnitaire : 0);
      const att = Calc.attenduEleve(el2, c ? c.montantUnitaire : 0);
      const enc = Calc.encaisseEleve(App.etat.paiements, el2.id);
      UI.$('#e-aide').innerHTML = `Attendu : <b>${U.fcfa(att)}</b> · Déjà payé : <b>${U.fcfa(enc)}</b> · Reste : <b>${U.fcfa(r)}</b>`;
      const alerte = UI.$('#e-alertes');
      if (el2.exonere) alerte.innerHTML = `<div class="bandeau attention"><span class="ico">🚫</span><div>Cet élève est exonéré. Un encaissement reste possible au titre d’une contribution exceptionnelle.</div></div>`;
      else if (r === 0) alerte.innerHTML = `<div class="bandeau succes"><span class="ico">✅</span><div>Cet élève a déjà soldé sa contribution. Tout nouveau versement doit être saisi comme <b>contribution exceptionnelle</b>.</div></div>`;
      else alerte.innerHTML = '';
    };
    UI.$('#e-classe').onchange = majEleve;
    UI.$('#e-eleve').onchange = majInfos;
    UI.$('#e-solder').onclick = () => {
      const el2 = eleveCourant();
      if (!el2) return;
      const c = App.etat.classes.find(x => x.id === el2.classeId);
      UI.$('#e-montant').value = Calc.resteEleve(el2, App.etat.paiements, c.montantUnitaire);
      UI.$('#e-type').value = 'contribution';
    };
    UI.$('#e-brouillon-recu').onclick = async () => {
      const compteur = await DB.lire('compteurs', `num_REC${App.anneeLibelle().replace('-', '')}`);
      const suivant = (compteur ? compteur.valeur : 0) + 1;
      UI.toast(`Prochain numéro de reçu : REC${App.anneeLibelle().replace('-', '')}-${U.seq(suivant)}`, 'info');
    };
    majInfos();

    UI.$('#e-valider').onclick = async () => {
      const btn = UI.$('#e-valider');
      if (btn.disabled) return;
      const el2 = eleveCourant();
      const c = el2 ? App.etat.classes.find(x => x.id === el2.classeId) : null;
      const montant = U.toMontant(UI.$('#e-montant').value);
      const date = UI.$('#e-date').value;
      const type = UI.$('#e-type').value;
      if (!el2) return UI.toast('Sélectionnez un élève.', 'erreur');
      if (!montant || montant <= 0) return UI.toast('Saisissez un montant supérieur à zéro.', 'erreur');
      if (!date) return UI.toast('La date est obligatoire.', 'erreur');
      if (date > U.todayISO()) return UI.toast('La date ne peut pas être postérieure à aujourd’hui.', 'erreur');

      const resteActuel = Calc.resteEleve(el2, App.etat.paiements, c.montantUnitaire);
      // Protection contre les doubles soumissions / doubles encaissements
      const doublon = Calc.doublonPaiement(App.etat.paiements, { eleveId: el2.id, date, montant });
      if (doublon) {
        const ok = await UI.confirmer({
          titre: 'Double encaissement possible', danger: true, texteOk: 'Enregistrer quand même',
          message: `Un paiement de <b>${U.fcfa(montant)}</b> existe déjà pour cet élève à la date du ${U.fmtDate(date)} (reçu ${UI.esc(doublon.numeroRecu)}).`,
          details: '<br><br>Vérifiez le reçu papier avant de continuer : il s’agit peut-être d’une double saisie.'
        });
        if (!ok) return;
        await DB.log('alerte_doublon_paiement', 'paiement', doublon.id, { eleve: el2.id, montant });
      }
      if (montant > resteActuel && type !== 'exceptionnelle') {
        const ok = await UI.confirmer({
          titre: 'Montant supérieur au reste à payer',
          message: `Le montant saisi (${U.fcfa(montant)}) dépasse le reste à payer (${U.fcfa(resteActuel)}).`,
          details: '<br><br>S’agit-il d’une contribution exceptionnelle ? Elle sera enregistrée en surplus.',
          texteOk: 'Continuer'
        });
        if (!ok) return;
      }

      btn.disabled = true; btn.innerHTML = '<span class="chargeur"></span> Enregistrement…';
      try {
        const suffixe = App.anneeLibelle().replace('-', '');
        const numero = await DB.prochainNumero('REC', suffixe);
        const id = U.uid('pay');
        const paiement = {
          id, numeroRecu: numero, eleveId: el2.id, classeId: el2.classeId,
          anneeId: e.annee.id, anneeLibelle: App.anneeLibelle(),
          date, montant, mode: UI.$('#e-mode').value, type,
          reference: UI.$('#e-ref').value.trim(),
          observation: UI.$('#e-obs').value.trim(),
          statut: 'validee', creeLe: U.nowISO(), creePar: Auth.nomCourant(),
          recuGenere: true
        };
        const recette = {
          id: U.uid('rec'), numero,
          date, categorie: 'Inscriptions et contributions scolaires',
          source: `${el2.prenom} ${el2.nom} (${c.nom})`,
          classeId: el2.classeId, eleveId: el2.id, paiementId: id,
          montant, mode: paiement.mode, reference: paiement.reference,
          observation: paiement.observation,
          anneeId: e.annee.id, anneeLibelle: App.anneeLibelle(),
          statut: 'validee', origine: 'inscription', creeLe: U.nowISO(), creePar: Auth.nomCourant()
        };
        await DB.ecrire('paiements', paiement);
        await DB.ecrire('recettes', recette);
        await DB.log('encaissement', 'paiement', id, {
          eleve: `${el2.prenom} ${el2.nom}`, classe: c.nom, montant, numero, type
        });
        await App.recharger();
        UI.fermerModale();
        UI.toast(`Encaissement enregistré — reçu ${numero}`, 'succes', 5000);
        // Animation de validation (1.7.0) : coche animée, montant compté,
        // confettis très courts. Aucune attente imposée à l'utilisateur.
        if (typeof Anim !== 'undefined') {
          Anim.validation({
            titre: 'Encaissement enregistré',
            montant,
            sous: `${UI.esc(el2.prenom)} ${UI.esc(el2.nom)} · ${UI.esc(c.nom)} · reçu ${UI.esc(numero)}`,
            type: 'succes', duree: 2300
          });
          Anim.confettis({ nombre: 30, duree: 1300 });
        }
        const m2 = UI.modale({
          titre: '✅ Encaissement enregistré',
          taille: 'etroite',
          corps: `<div class="bandeau succes"><span class="ico">🧾</span><div>
              <b>${U.fcfa(montant)}</b> encaissés auprès de <b>${UI.esc(el2.prenom)} ${UI.esc(el2.nom)}</b> (${UI.esc(c.nom)}).<br>
              Reçu n° <b>${UI.esc(numero)}</b> · ${U.fmtDate(date)} · ${UI.esc(paiement.mode)}</div></div>
            <p class="petit muet ecart-haut">Nouveau solde de caisse : <b>${U.fcfa(App.totaux().solde)}</b></p>
            <div class="recu-genere" role="status"><span class="recu-coche" aria-hidden="true">✓</span>
              <b>Reçu généré</b> — prêt à imprimer, en PDF ou à partager.</div>`,
          pied: `<button class="btn" data-fermer>Fermer</button>
                 <button class="btn" id="btn-partager-recu">📤 Partager</button>
                 <button class="btn btn-primaire" id="btn-imprimer-recu">🖨️ Imprimer / PDF</button>`
        });
        // Apparition en fondu du reçu + coche « Reçu généré »
        if (typeof Anim !== 'undefined') {
          const carte = m2.closest('.modale') || m2;
          Anim.transition(carte, 'zoom');
          const cg = m2.querySelector('.recu-genere');
          if (cg) cg.classList.add('anim-apparition');
        }
        m2.querySelector('#btn-imprimer-recu').onclick = () => Export.recuPDF(paiement, el2, c);
        const bp = m2.querySelector('#btn-partager-recu');
        if (bp) bp.onclick = async () => {
          try {
            await Export.recuPDF(paiement, el2, c, { partager: true });
          } catch (e) {
            UI.toast('Partage indisponible sur cet appareil : le PDF a été téléchargé.', 'info', 5000);
          }
        };
        App.rendre();
      } catch (err) {
        console.error(err);
        btn.disabled = false; btn.textContent = 'Enregistrer et générer le reçu';
        UI.toast('Erreur lors de l’enregistrement : ' + err.message, 'erreur');
      }
    };
  },

  optionsEleves(classeId, selection) {
    const e = App.etat;
    const eleves = e.eleves.filter(x => x.actif !== false && (!classeId || x.classeId === classeId))
      .sort((a, b) => (a.numeroOrdre || 999) - (b.numeroOrdre || 999));
    if (!eleves.length) return '<option value="">Aucun élève dans cette classe</option>';
    return `<option value="">— Choisir un élève —</option>` + eleves.map(x => {
      const c = e.classes.find(y => y.id === x.classeId);
      const r = Calc.resteEleve(x, e.paiements, c ? c.montantUnitaire : 0);
      return `<option value="${x.id}" ${selection === x.id ? 'selected' : ''}>${UI.esc((x.numeroOrdre ? x.numeroOrdre + '. ' : '') + x.prenom + ' ' + x.nom)}${classeId ? '' : ' — ' + UI.esc(c ? c.nom : '')} — reste ${U.fcfa(r)}</option>`;
    }).join('');
  },

  /* ---------------- Exonération ---------------- */
  async formExoneration(eleveId) {
    const eleve = App.etat.eleves.find(x => x.id === eleveId);
    if (!eleve) return;
    const c = App.classe(eleve.classeId);
    const ok = await UI.confirmer({
      titre: eleve.exonere ? 'Annuler l’exonération' : 'Accorder une exonération',
      message: `${eleve.exonere ? 'Réactiver' : 'Exonérer'} <b>${UI.esc(eleve.prenom)} ${UI.esc(eleve.nom)}</b> (${UI.esc(c ? c.nom : '')}) ?`,
      details: `<br><br>${eleve.exonere ? 'L’élève redeviendra redevable du tarif de la classe.' : 'Le montant attendu passera à 0. Cette décision est enregistrée dans le journal des modifications.'}`,
      texteOk: eleve.exonere ? 'Réactiver' : 'Exonérer'
    });
    if (!ok) return;
    eleve.exonere = !eleve.exonere;
    eleve.exonereLe = eleve.exonere ? U.nowISO() : null;
    await DB.ecrire('eleves', eleve);
    await DB.log(eleve.exonere ? 'exoneration' : 'fin_exoneration', 'eleve', eleve.id, { nom: `${eleve.prenom} ${eleve.nom}` });
    await App.recharger();
    UI.toast(eleve.exonere ? 'Exonération enregistrée.' : 'Exonération annulée.', 'info');
    App.rendre();
  },

  /* ---------------- Annulation d'un encaissement ---------------- */
  async annulerPaiement(id) {
    if (!(await App.gardeSensible())) return;
    const p = App.etat.paiements.find(x => x.id === id);
    if (!p) return;
    const motif = await UI.saisir({
      titre: 'Annuler un encaissement',
      label: `Motif de l’annulation du reçu ${p.numeroRecu} (${U.fcfa(p.montant)})`,
      texteOk: 'Annuler l’opération'
    });
    if (motif === null) return;
    if (!motif.trim()) return UI.toast('Le motif est obligatoire pour la traçabilité.', 'erreur');
    p.statut = 'annulee';
    p.annuleLe = U.nowISO(); p.annulePar = Auth.nomCourant(); p.motifAnnulation = motif.trim();
    await DB.ecrire('paiements', p);
    const recette = App.etat.recettes.find(r => r.paiementId === p.id);
    if (recette) {
      recette.statut = 'annulee';
      recette.annuleLe = p.annuleLe; recette.annulePar = p.annulePar; recette.motifAnnulation = motif.trim();
      await DB.ecrire('recettes', recette);
    }
    await DB.log('annulation_encaissement', 'paiement', p.id, { numero: p.numeroRecu, montant: p.montant, motif: motif.trim() });
    await App.recharger();
    UI.toast('Encaissement annulé. L’opération reste visible dans l’historique et n’est plus comptabilisée.', 'info', 5000);
    App.rendre();
  },

  /* ---------------- Modèle Excel d'import de liste d'élèves ---------------- */
  modeleExcel() {
    ImportEleves.modeleExcel();
  }
};

/* Export global (accès depuis la console, les tests et les documents) */
if (typeof window !== 'undefined') {
  window.ModInscriptions = ModInscriptions;
}
