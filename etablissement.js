/* ===================== ÉTABLISSEMENT ===================== */
const ModEtablissement = {
  titre: 'Établissement',
  sous: 'Identité de l’école, année scolaire, solde initial et paramètres des documents',

  async render(el) {
    const e = App.etat.etablissement;
    const an = App.etat.annee || {};
    const t = App.totaux();
    const lectureSeule = !Auth.peut('parametres');
    const dis = lectureSeule ? 'disabled' : '';

    el.innerHTML = UI.entetePage('Établissement',
      'Ces informations apparaissent sur le tableau de bord, les reçus, les factures et tous les rapports',
      lectureSeule ? '<span class="puce puce-or">Consultation seule (rôle non administrateur)</span>' : '')
      + `<div class="grille-kpi">
        ${UI.kpi({ libelle: 'Année scolaire active', valeur: App.anneeLibelle(), sous: `${U.fmtDate(an.dateDebut)} → ${U.fmtDate(an.dateFin)}`, couleur: 'bleu', icone: '📅' })}
        ${UI.kpi({ libelle: 'Solde initial', valeur: U.fcfa(t.soldeInitial), sous: 'Caisse à l’ouverture', couleur: 'or', icone: '🏦' })}
        ${UI.kpi({ libelle: 'Solde disponible', valeur: U.fcfa(t.solde), sous: 'Après toutes les opérations validées', couleur: 'vert', icone: '💵' })}
        ${UI.kpi({ libelle: 'Devise', valeur: 'FCFA', sous: 'Franc CFA (XOF) — sans décimales', couleur: 'bleu', icone: '🇸🇳' })}
      </div>

      <div class="grille-2 ecart-haut">
        <div class="carte">
          <div class="carte-titre"><h2>🏫 Identité de l’établissement</h2></div>
          <div class="carte-corps">
            <div class="formulaire" style="grid-template-columns:1fr">
              <div class="champ"><label>Nom de l’école <span class="req">*</span></label>
                <input id="e-nom" value="${UI.esc(e.nom || '')}" ${dis} placeholder="ex. École élémentaire Amadou Top"></div>
              <div class="champ"><label>Code de l’établissement</label>
                <input id="e-code" value="${UI.esc(e.code || '')}" ${dis} placeholder="ex. 12345"></div>
              <div class="champ"><label>Inspection / Circonscription de rattachement</label>
                <input id="e-inspection" value="${UI.esc(e.inspection || '')}" ${dis} placeholder="ex. IEF Dakar-Plateau"></div>
              <div class="champ"><label>Commune</label><input id="e-commune" value="${UI.esc(e.commune || '')}" ${dis}></div>
              <div class="champ"><label>Département</label><input id="e-departement" value="${UI.esc(e.departement || '')}" ${dis}></div>
              <div class="champ"><label>Région</label><input id="e-region" value="${UI.esc(e.region || '')}" ${dis}></div>
              <div class="champ"><label>Adresse (facultatif)</label><input id="e-adresse" value="${UI.esc(e.adresse || '')}" ${dis}></div>
              <div class="champ"><label>Téléphone (facultatif)</label><input id="e-telephone" type="tel" value="${UI.esc(e.telephone || '')}" ${dis}></div>
              <div class="champ"><label>Nom du directeur</label><input id="e-directeur" value="${UI.esc(e.directeur || '')}" ${dis}></div>
              <div class="champ"><label>Nom du gestionnaire financier</label><input id="e-gestionnaire" value="${UI.esc(e.gestionnaire || '')}" ${dis}></div>
              <div class="champ"><label>Devise</label><input value="Franc CFA (FCFA)" readonly></div>
              <div class="champ"><label>Logo de l’école (facultatif)</label>
                <input type="file" id="e-logo" accept="image/*" ${dis}>
                <small class="aide">Image PNG/JPG : elle apparaîtra sur les documents. <a href="#" id="e-logo-suppr">Retirer le logo</a></small></div>
            </div>
            ${e.logo ? `<div class="ecart-haut texte-centre"><img src="${e.logo}" alt="Logo" style="max-height:80px;border:1px solid var(--bord);border-radius:8px;padding:6px;background:#fff"></div>` : ''}
            ${!lectureSeule ? `<button class="btn btn-primaire ecart-haut" id="btn-save-etab" style="width:100%">💾 Enregistrer l’identité de l’école</button>` : ''}
          </div>
        </div>

        <div class="carte">
          <div class="carte-titre"><h2>📅 Année scolaire et solde initial</h2></div>
          <div class="carte-corps">
            <div class="formulaire" style="grid-template-columns:1fr">
              <div class="champ"><label>Libellé de l’année scolaire active</label>
                <input id="a-libelle" value="${UI.esc(an.libelle || '')}" ${dis} placeholder="2026-2027"></div>
              <div class="champ"><label>Date de début</label><input id="a-debut" type="date" value="${an.dateDebut || ''}" ${dis}></div>
              <div class="champ"><label>Date de fin</label><input id="a-fin" type="date" value="${an.dateFin || ''}" ${dis}></div>
              <div class="champ champ-montant"><label>Solde initial de caisse (FCFA)</label>
                <input id="a-solde" type="number" step="1" value="${an.soldeInitial ?? 0}" ${dis}>
                <small class="aide">Solde disponible à l’ouverture de cette année scolaire. Il entre dans le calcul du solde disponible.</small></div>
            </div>
            ${!lectureSeule ? `<button class="btn btn-primaire ecart-haut" id="btn-save-annee" style="width:100%">💾 Enregistrer l’année scolaire</button>` : ''}
            <div class="sep"></div>
            <h3>Années scolaires enregistrées</h3>
            ${UI.tableau({
      compacte: true, cartesMobile: false,
      colonnes: [
        { libelle: 'Année', format: a => `<b>${UI.esc(a.libelle)}</b> ${a.active ? '<span class="puce puce-vert">Active</span>' : ''}` },
        { libelle: 'Solde initial', classe: 'num', format: a => U.fcfa(a.soldeInitial) },
        { libelle: 'Période', format: a => `${U.fmtDate(a.dateDebut)} → ${U.fmtDate(a.dateFin)}` }
      ],
      lignes: App.etat.annees
    })}
            <div class="barre-boutons ecart-haut">
              <button class="btn btn-petit" id="btn-gerer-annees">📅 Gérer / créer une année scolaire</button>
            </div>
            <div class="bandeau info ecart-haut"><span class="ico">🔒</span><div>
              Le changement d’année scolaire n’efface jamais les données : chaque opération reste archivée
              et consultable en réactivant son année.
            </div></div>
          </div>
        </div>
      </div>

      <div class="carte ecart-haut">
        <div class="carte-titre"><h2>🧾 Paramètres des reçus et des documents</h2></div>
        <div class="carte-corps">
          <div class="formulaire">
            <div class="champ large"><label>Mention portée sur les reçus d’encaissement</label>
              <textarea id="e-preambule" ${dis}>${UI.esc(e.preambuleRecu || '')}</textarea></div>
            <div class="champ large"><label>Pied de page des documents générés</label>
              <input id="e-pied" value="${UI.esc(e.piedDocuments || '')}" ${dis}></div>
            <div class="champ large"><div class="bandeau info"><span class="ico">ℹ️</span><div>
              Le pied de page légal suivant est ajouté automatiquement à tous les PDF et à l’application :
              <b>${UI.esc(APP.copyright)}</b> — Développé par ${UI.esc(APP.developpeur)} — Support : ${UI.esc(APP.support)}.
              Il est défini de façon centralisée (fichier <span class="mono">js/config.js</span>).
            </div></div></div>
          </div>
          ${!lectureSeule ? `<button class="btn btn-primaire" id="btn-save-docs">💾 Enregistrer les paramètres des documents</button>` : ''}
        </div>
      </div>`;

    const gererLogo = async () => {
      const f = UI.$('#e-logo').files[0];
      if (!f) return e.logo;
      if (!f.type.startsWith('image/')) { UI.toast('Choisissez une image PNG ou JPG.', 'erreur'); throw new Error('type'); }
      const dataUrl = await U.lireFichier(f, 'dataurl');
      return await this.redimensionner(dataUrl, 320);
    };

    if (!lectureSeule) {
      UI.$('#btn-save-etab').onclick = async () => {
        const nom = UI.$('#e-nom').value.trim();
        if (!nom) return UI.toast('Le nom de l’école est obligatoire.', 'erreur');
        const nouveau = {
          ...e,
          nom,
          code: UI.$('#e-code').value.trim(),
          inspection: UI.$('#e-inspection').value.trim(),
          commune: UI.$('#e-commune').value.trim(),
          departement: UI.$('#e-departement').value.trim(),
          region: UI.$('#e-region').value.trim(),
          adresse: UI.$('#e-adresse').value.trim(),
          telephone: UI.$('#e-telephone').value.trim(),
          directeur: UI.$('#e-directeur').value.trim(),
          gestionnaire: UI.$('#e-gestionnaire').value.trim(),
          devise: 'FCFA',
          logo: e.logo || ''
        };
        try {
          const logo = await gererLogo();
          nouveau.logo = logo || '';
        } catch (err) { return; }
        await DB.setParam('etablissement', nouveau);
        await DB.log('parametres', 'etablissement', null, { nom, code: nouveau.code });
        await App.recharger();
        UI.toast('Informations de l’établissement enregistrées.', 'succes');
        App.rendre();
      };
      const sl = UI.$('#e-logo-suppr');
      if (sl) sl.onclick = async (ev) => {
        ev.preventDefault();
        const o = { ...e, logo: '' };
        await DB.setParam('etablissement', o);
        await App.recharger();
        UI.toast('Logo retiré.', 'info');
        App.rendre();
      };
      UI.$('#btn-save-annee').onclick = async () => {
        const lib = UI.$('#a-libelle').value.trim();
        if (!/^\d{4}-\d{4}$/.test(lib)) return UI.toast('Libellé attendu au format AAAA-AAAA (ex. 2026-2027).', 'erreur');
        const annee = { ...an, libelle: lib, dateDebut: UI.$('#a-debut').value, dateFin: UI.$('#a-fin').value, soldeInitial: U.toMontant(UI.$('#a-solde').value) };
        await DB.ecrire('annees', annee);
        await DB.log('parametres', 'annee', annee.id, { libelle: lib, soldeInitial: annee.soldeInitial });
        await App.recharger();
        UI.toast('Année scolaire mise à jour.', 'succes');
        App.rendre();
      };
      UI.$('#btn-save-docs').onclick = async () => {
        const o = { ...e, preambuleRecu: UI.$('#e-preambule').value.trim(), piedDocuments: UI.$('#e-pied').value.trim() };
        await DB.setParam('etablissement', o);
        await App.recharger();
        UI.toast('Paramètres des documents enregistrés.', 'succes');
      };
    }
    UI.$('#btn-gerer-annees').onclick = () => App.ouvrirGestionAnnees();
  },

  /** Redimensionne un logo pour limiter le poids stocké. */
  redimensionner(dataUrl, maxSize) {
    return new Promise((res) => {
      const img = new Image();
      img.onload = () => {
        const ratio = Math.min(1, maxSize / Math.max(img.width, img.height));
        const c = document.createElement('canvas');
        c.width = Math.round(img.width * ratio); c.height = Math.round(img.height * ratio);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        res(c.toDataURL('image/png'));
      };
      img.onerror = () => res(dataUrl);
      img.src = dataUrl;
    });
  }
};

/* Export global (accès depuis la console, les tests et les documents) */
if (typeof window !== 'undefined') {
  window.ModEtablissement = ModEtablissement;
}
