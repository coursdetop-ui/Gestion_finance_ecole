/* ===================== SAUVEGARDE ET RESTAURATION ===================== */
const ModSauvegarde = {
  titre: 'Sauvegarde et restauration',
  sous: 'Exportation complète, restauration contrôlée et migration des données',
  _derniereRestauration: null,

  async render(el) {
    const p = App.etat.parametres;
    const stats = {
      annees: (await DB.tout('annees')).length,
      classes: (await DB.tout('classes')).length,
      eleves: (await DB.tout('eleves')).length,
      paiements: (await DB.tout('paiements')).length,
      recettes: (await DB.tout('recettes')).length,
      depenses: (await DB.tout('depenses')).length,
      journal: (await DB.tout('journal')).length
    };
    const secours = await DB.param('sauvegarde_secours');
    const taille = await this.estimerTaille();

    el.innerHTML = UI.entetePage('Sauvegarde et restauration',
      'Protégez vos données financières : une sauvegarde régulière est indispensable',
      `<button class="btn btn-primaire" id="btn-exporter-json">💾 Exporter la sauvegarde complète (JSON)</button>
       <button class="btn" id="btn-importer">📥 Restaurer une sauvegarde</button>`)
      + `<div class="grille-kpi">
        ${UI.kpi({ libelle: 'Dernière sauvegarde', valeur: p.derniereSauvegarde ? U.fmtDate(p.derniereSauvegarde.slice(0, 10)) : 'Jamais', sous: p.derniereSauvegarde ? U.fmtDateHeure(p.derniereSauvegarde) : 'Exportez dès maintenant', couleur: p.derniereSauvegarde ? 'vert' : 'rouge', icone: '💾' })}
        ${UI.kpi({ libelle: 'Recettes enregistrées', valeur: U.nombre(stats.recettes), sous: `${stats.paiements} encaissement(s) d’élèves`, couleur: 'bleu', icone: '💰' })}
        ${UI.kpi({ libelle: 'Dépenses enregistrées', valeur: U.nombre(stats.depenses), sous: `${stats.journal} entrée(s) de journal`, couleur: 'rouge', icone: '🧮' })}
        ${UI.kpi({ libelle: 'Volume des données', valeur: U.tailleLisible(taille), sous: `${stats.annees} année(s) · ${stats.classes} classe(s) · ${stats.eleves} élève(s)`, couleur: 'or', icone: '📦' })}
      </div>

      <div class="carte ecart-haut">
        <div class="carte-titre"><h2>💾 Exportation complète</h2></div>
        <div class="carte-corps">
          <p class="petit muet">Le fichier JSON contient : établissement, années scolaires, classes, élèves, paiements et reçus,
            recettes, dépenses et lignes de facture, paramètres, utilisateurs (PIN hachés) et journal des modifications.
            Il permet une restauration intégrale.</p>
          <div class="barre-boutons">
            <button class="btn btn-primaire" id="btn-export-json2">💾 Télécharger la sauvegarde JSON</button>
            <button class="btn" id="btn-export-tout-xlsx">📊 Exporter toutes les données en Excel</button>
            <button class="btn" id="btn-backup-rapports">📄 Exporter les rapports principaux (PDF)</button>
          </div>
          <div class="bandeau attention ecart-haut"><span class="ico">🔒</span><div>
            Conservez ce fichier en lieu sûr (clé USB, espace de stockage personnel, e-mail).
            Il contient des données financières sensibles : ne le partagez pas.
          </div></div>
        </div>
      </div>

      ${await this.carteAuto()}

      ${await this.carteSync()}

      ${await this.carteEnLigne()}

      <div class="carte ecart-haut">
        <div class="carte-titre"><h2>📥 Restauration contrôlée</h2></div>
        <div class="carte-corps">
          <div class="bandeau danger ecart-bas"><span class="ico">⚠️</span><div>
            La restauration <b>remplace toutes les données actuelles</b>. Une copie de sécurité est créée automatiquement avant l’opération.
            Vérifiez la structure et la version du fichier avant de confirmer.
          </div></div>
          <div class="champ"><label>Fichier de sauvegarde (.json)</label>
            <input type="file" id="fichier-restauration" accept=".json,application/json"></div>
          <div id="zone-controle" class="ecart-haut"></div>
          ${secours ? `<div class="ecart-haut">
            <h3>Copie de sécurité interne</h3>
            <p class="petit muet">Créée le ${U.fmtDateHeure(secours.le)} avant une restauration ou une opération sensible.</p>
            <div class="barre-boutons">
              <button class="btn btn-petit" id="btn-telecharger-secours">⬇️ Télécharger cette copie</button>
              <button class="btn btn-petit btn-danger-doux" id="btn-restaurer-secours">↩️ Revenir à cette copie</button>
            </div></div>` : ''}
        </div>
      </div>

      <div class="carte ecart-haut">
        <div class="carte-titre"><h2>⏰ Rappels automatiques</h2></div>
        <div class="carte-corps">
          <div class="formulaire">
            <div class="champ"><label>Me rappeler de sauvegarder tous les… (jours)</label>
              <input id="p-rappel" type="number" min="0" max="90" value="${p.rappelSauvegardeJours || 0}">
              <small class="aide">0 = pas de rappel. Le rappel s’affiche sur le tableau de bord.</small></div>
            <div class="champ"><label>&nbsp;</label><button class="btn btn-primaire" id="btn-save-rappel">Enregistrer le réglage</button></div>
          </div>
          <div class="bandeau info ecart-haut"><span class="ico">💡</span><div>
            Astuce : avant une clôture, un changement d’année scolaire ou une mise à jour de l’application,
            exportez systématiquement une sauvegarde et conservez-la hors de l’appareil.
          </div></div>
        </div>
      </div>

      <div class="carte ecart-haut">
        <div class="carte-titre"><h2>🗂️ Maintenance (administrateur)</h2></div>
        <div class="carte-corps">
          <p class="petit muet">Ces actions sont irréversibles. Une sauvegarde de sécurité est créée automatiquement avant chacune d’elles.</p>
          <div class="barre-boutons">
            <button class="btn btn-petit" id="btn-lancer-migration">🔄 Vérifier et migrer la base locale</button>
            <button class="btn btn-petit" id="btn-purge-journal">🧹 Purger le journal d’audit (garder 1 an)</button>
            <button class="btn btn-petit btn-danger-doux" id="btn-effacer-tout">🗑️ Effacer toutes les données</button>
          </div>
        </div>
      </div>

      <div class="bandeau info ecart-haut"><span class="ico">🇸🇳</span><div>
        <b>Version du schéma local :</b> ${DB.VERSION} · <b>Version logiciel :</b> ${APP.version}
        · <b>Format de sauvegarde :</b> ${APP.formatSauvegarde} v${APP.versionSauvegarde}<br>
        Lors d’une mise à jour de l’application, les données sont conservées et migrées automatiquement
        (aucune donnée financière n’est effacée).
      </div></div>`;

    /* ---------- Export ---------- */
    const exporter = async () => {
      const donnees = await DB.exporterTout();
      const paquet = {
        format: APP.formatSauvegarde,
        versionSauvegarde: APP.versionSauvegarde,
        schemaVersion: DB.VERSION,
        versionLogiciel: APP.version,
        dateExport: U.nowISO(),
        etablissement: (await DB.param('etablissement') || {}).nom || '',
        anneeActive: App.anneeLibelle(),
        compteurs: Object.fromEntries(donnees.compteurs.map(c => [c.cle, c.valeur])),
        donnees
      };
      const json = JSON.stringify(paquet);
      paquet.empreinte = await U.sha256(json);
      const contenu = JSON.stringify(paquet, null, 1);
      Livraison.telecharger(contenu, `sauvegarde_gfe_${U.slug(App.etat.etablissement.nom || 'ecole')}_${U.todayISO()}.json`, 'application/json');
      App.etat.parametres.derniereSauvegarde = U.nowISO();
      await DB.setParam('app', App.etat.parametres);
      await DB.log('sauvegarde', 'app', null, { taille: contenu.length, version: APP.version });
      UI.toast('Sauvegarde exportée. Conservez le fichier en lieu sûr.', 'succes', 6000);
      App.rendre();
    };
    UI.$('#btn-exporter-json').onclick = exporter;
    UI.$('#btn-export-json2').onclick = exporter;

    UI.$('#btn-export-tout-xlsx').onclick = () => {
      const e = App.etat;
      Export.excel({
        nom: 'export_complet_donnees',
        feuilles: [
          {
            nom: 'Recettes', titre: 'Recettes', aoa: [['Date', 'N° pièce', 'Catégorie', 'Source', 'Classe', 'Montant', 'Mode', 'Statut', 'Année']]
              .concat(e.recettes.map(r => [U.fmtDate(r.date), r.numero, r.categorie, r.source, r.classeId ? App.classeNom(r.classeId) : '', Calc.montantRecette(r), r.mode, r.statut || 'validee', r.anneeLibelle]))
          },
          {
            nom: 'Dépenses', titre: 'Dépenses', aoa: [['Date', 'N° pièce', 'Fournisseur', 'Nature', 'Motif', 'Montant', 'Mode', 'Statut', 'Année']]
              .concat(e.depenses.map(d => [U.fmtDate(d.date), d.numero, d.fournisseur, d.nature, d.motif, d.montant, d.mode, d.statut || 'validee', d.anneeLibelle]))
          },
          {
            nom: 'Élèves', titre: 'Élèves', aoa: [['Classe', 'N° ordre', 'Prénom', 'Nom', 'Attendu', 'Payé', 'Reste', 'Exonéré', 'Année']]
              .concat(e.eleves.filter(x => x.actif !== false).map(x => {
                const c = App.classe(x.classeId);
                const att = Calc.attenduEleve(x, c ? c.montantUnitaire : 0);
                const enc = Calc.encaisseEleve(e.paiements, x.id);
                return [c ? c.nom : '', x.numeroOrdre || '', x.prenom, x.nom, att, enc, Math.max(0, att - enc), x.exonere ? 'Oui' : 'Non', x.anneeLibelle];
              }))
          },
          {
            nom: 'Paiements', titre: 'Paiements et reçus', aoa: [['Date', 'N° reçu', 'Élève', 'Classe', 'Montant', 'Mode', 'Type', 'Statut', 'Saisi par']]
              .concat(e.paiements.map(p => {
                const x = e.eleves.find(y => y.id === p.eleveId);
                return [U.fmtDate(p.date), p.numeroRecu, x ? `${x.prenom} ${x.nom}` : '', App.classeNom(p.classeId), p.montant, p.mode, p.type || '', p.statut, p.creePar];
              }))
          }
        ]
      });
    };

    UI.$('#btn-backup-rapports').onclick = async () => {
      const ok = await UI.confirmer({
        titre: 'Exporter les rapports principaux',
        message: 'Générer et télécharger les rapports de caisse, des inscriptions et des dépenses en PDF ?',
        texteOk: 'Générer'
      });
      if (!ok) return;
      const an = App.etat.annee || {};
      Doc.versPDF(Doc.construire('caisse', { debut: an.dateDebut || '2000-01-01', fin: an.dateFin || U.todayISO() }));
      setTimeout(() => Doc.versPDF(Doc.construire('inscriptions-classe')), 700);
      setTimeout(() => Doc.versPDF(Doc.construire('depenses-detail', { debut: an.dateDebut || '2000-01-01', fin: an.dateFin || U.todayISO() })), 1400);
      setTimeout(() => Doc.versPDF(Doc.construire('cloture', { debut: an.dateDebut || '2000-01-01', fin: an.dateFin || U.todayISO() })), 2100);
    };

    /* ---------- Restauration ---------- */
    UI.$('#fichier-restauration').onchange = async (ev) => {
      const fichier = ev.target.files[0];
      const zone = UI.$('#zone-controle');
      if (!fichier) { zone.innerHTML = ''; return; }
      let paquet;
      try {
        const txt = await U.lireFichier(fichier);
        paquet = JSON.parse(txt);
      } catch (err) {
        zone.innerHTML = `<div class="bandeau danger"><span class="ico">⛔</span><div>Fichier illisible : ce n’est pas un fichier JSON valide.</div></div>`;
        return;
      }
      const controles = [];
      const ok = (b, txt) => `<li>${b ? '✅' : '⛔'} ${txt}</li>`;
      const formatOk = paquet.format === APP.formatSauvegarde;
      const versionOk = Number(paquet.versionSauvegarde) <= APP.versionSauvegarde;
      const schemaOk = paquet.donnees && typeof paquet.donnees === 'object';
      const donneesOk = schemaOk && ['recettes', 'depenses', 'classes', 'eleves'].every(k => Array.isArray(paquet.donnees[k]));
      let empreinteOk = null;
      if (paquet.empreinte) {
        const copie = { ...paquet };
        delete copie.empreinte;
        empreinteOk = (await U.sha256(JSON.stringify(copie))) === paquet.empreinte;
      }
      controles.push(ok(formatOk, `Format de sauvegarde reconnu (${UI.esc(String(paquet.format || 'inconnu'))})`));
      controles.push(ok(versionOk, `Version de sauvegarde ${UI.esc(String(paquet.versionSauvegarde || '?'))} (application : ${APP.versionSauvegarde})`));
      controles.push(ok(schemaOk, 'Structure des données présente'));
      controles.push(ok(donneesOk, 'Tables principales présentes (recettes, dépenses, classes, élèves)'));
      if (empreinteOk !== null) controles.push(ok(empreinteOk, empreinteOk ? 'Empreinte d’intégrité vérifiée' : 'Empreinte d’intégrité différente (fichier modifié ?)'));

      const bloquant = !formatOk || !donneesOk || !versionOk;
      zone.innerHTML = `<div class="bandeau ${bloquant ? 'danger' : (empreinteOk === false ? 'attention' : 'succes')}">
        <span class="ico">${bloquant ? '⛔' : '✅'}</span>
        <div><b>Contrôle du fichier</b><ul class="petit" style="margin:6px 0 0 14px">${controles.join('')}</ul>
        <div class="petit" style="margin-top:6px">
          Établissement : <b>${UI.esc(paquet.etablissement || '—')}</b> · Année : ${UI.esc(paquet.anneeActive || '—')}
          · Exporté le ${paquet.dateExport ? U.fmtDateHeure(paquet.dateExport) : '—'}<br>
          Contenu : ${(paquet.donnees && paquet.donnees.recettes ? paquet.donnees.recettes.length : 0)} recettes,
          ${(paquet.donnees && paquet.donnees.depenses ? paquet.donnees.depenses.length : 0)} dépenses,
          ${(paquet.donnees && paquet.donnees.eleves ? paquet.donnees.eleves.length : 0)} élèves,
          ${(paquet.donnees && paquet.donnees.paiements ? paquet.donnees.paiements.length : 0)} paiements.
        </div></div></div>
        <div class="barre-boutons ecart-haut">
          <button class="btn btn-danger" id="btn-confirmer-restauration" ${bloquant ? 'disabled' : ''}>Remplacer les données actuelles</button>
        </div>`;

      const bc = UI.$('#btn-confirmer-restauration');
      if (bc) bc.onclick = async () => {
        const okConfirm = await UI.confirmer({
          titre: 'Remplacer toutes les données ?', danger: true, texteOk: 'Oui, restaurer',
          message: `Les données actuelles seront remplacées par le contenu de la sauvegarde du ${paquet.dateExport ? U.fmtDate(paquet.dateExport.slice(0, 10)) : '—'}.`,
          details: '<br><br>Une copie de sécurité des données actuelles est créée automatiquement avant la restauration.'
        });
        if (!okConfirm) return;
        try {
          // 1) Copie de sécurité
          const actuel = await DB.exporterTout();
          await DB.setParam('sauvegarde_secours', { le: U.nowISO(), donnees: actuel });
          // 2) Migration éventuelle
          const migrees = await this.migrer(paquet.donnees);
          // 3) Import
          await DB.importerTout(migrees, { remplacer: true });
          await DB.log('restauration', 'app', null, { fichier: fichier.name, version: paquet.versionSauvegarde });
          await App.recharger();
          UI.toast('Restauration terminée. Vérifiez les totaux affichés.', 'succes', 7000);
          App.rendre();
        } catch (err) {
          console.error(err);
          UI.toast('Échec de la restauration : ' + err.message, 'erreur', 8000);
        }
      };
    };

    const secours2 = await DB.param('sauvegarde_secours');
    if (secours2) {
      const bt = UI.$('#btn-telecharger-secours');
      if (bt) bt.onclick = () => {
        Livraison.telecharger(JSON.stringify(secours2, null, 1), `copie_secours_${U.slug((secours2.le || '').slice(0, 10))}.json`, 'application/json');
      };
      const br = UI.$('#btn-restaurer-secours');
      if (br) br.onclick = async () => {
        const ok = await UI.confirmer({
          titre: 'Revenir à la copie de sécurité', danger: true, texteOk: 'Restaurer',
          message: `Restaurer les données telles qu’elles étaient le ${U.fmtDateHeure(secours2.le)} ?`,
          details: '<br><br>Les données actuelles seront remplacées.'
        });
        if (!ok) return;
        const migrees = await this.migrer(secours2.donnees);
        await DB.importerTout(migrees, { remplacer: true });
        await DB.log('restauration', 'app', null, { source: 'copie_secours', le: secours2.le });
        await App.recharger();
        UI.toast('Copie de sécurité restaurée.', 'succes');
        App.rendre();
      };
    }

    this.brancherAuto();
    this.brancherSync();
    this.brancherEnLigne();

    /* ---------- Réglages de rappel ---------- */
    UI.$('#btn-save-rappel').onclick = async () => {
      App.etat.parametres.rappelSauvegardeJours = Math.max(0, Number(UI.$('#p-rappel').value) || 0);
      await DB.setParam('app', App.etat.parametres);
      UI.toast('Réglage de rappel enregistré.', 'succes');
    };

    /* ---------- Maintenance ---------- */
    UI.$('#btn-lancer-migration').onclick = async () => {
      const ok = await UI.confirmer({
        titre: 'Migration de la base locale',
        message: `Vérifier et migrer la base locale vers le schéma ${DB.VERSION} ?`,
        details: '<br><br>Aucune donnée n’est supprimée : seules les structures manquantes sont ajoutées.'
      });
      if (!ok) return;
      await DB.ouvrir();
      await DB.log('migration', 'app', null, { schema: DB.VERSION });
      UI.toast(`Base locale conforme au schéma v${DB.VERSION}.`, 'succes');
      App.rendre();
    };

    UI.$('#btn-purge-journal').onclick = async () => {
      if (!Auth.peut('utilisateurs')) return UI.toast('Action réservée à l’administrateur.', 'erreur');
      const ok = await UI.confirmer({
        titre: 'Purger le journal d’audit', danger: true, texteOk: 'Purger',
        message: 'Supprimer les entrées du journal d’audit de plus d’un an ?',
        details: '<br><br>Les opérations financières ne sont pas concernées : seul l’historique technique est réduit.'
      });
      if (!ok) return;
      const limite = new Date(Date.now() - 365 * 86400000).toISOString();
      const entrees = await DB.tout('journal');
      const gardees = entrees.filter(j => String(j.ts) >= limite);
      await DB.importerTout({ journal: gardees }, { remplacer: false });
      // suppression effective des anciennes
      const db = await DB.ouvrir();
      const t = db.transaction('journal', 'readwrite');
      entrees.filter(j => String(j.ts) < limite).forEach(j => t.objectStore('journal').delete(j.id));
      await new Promise(r => setTimeout(r, 300));
      UI.toast(`${entrees.length - gardees.length} entrée(s) purgée(s).`, 'info');
      App.rendre();
    };

    UI.$('#btn-effacer-tout').onclick = async () => {
      if (!Auth.peut('utilisateurs')) return UI.toast('Action réservée à l’administrateur.', 'erreur');
      const confirmation = await UI.saisir({
        titre: 'Effacer toutes les données',
        label: 'Saisissez EFFACER pour confirmer la suppression définitive',
        texteOk: 'Continuer'
      });
      if (confirmation !== 'EFFACER') return UI.toast('Suppression annulée.', 'info');
      const actuel = await DB.exporterTout();
      await DB.setParam('sauvegarde_secours', { le: U.nowISO(), donnees: actuel });
      for (const s of ['annees', 'classes', 'eleves', 'paiements', 'recettes', 'depenses', 'compteurs']) await DB.vider(s);
      await DB.setParam('parametres_etablissement_reset', true);
      await DB.log('suppression_donnees', 'app', null, { portee: 'donnees financieres' });
      await App.recharger();
      UI.toast('Données effacées. Une copie de sécurité interne a été créée.', 'attention', 7000);
      location.hash = '#/tableau-de-bord';
      App.rendre();
    };
  },

  /** Estimation de la taille des données stockées. */
  async estimerTaille() {
    try {
      if (navigator.storage && navigator.storage.estimate) {
        const est = await navigator.storage.estimate();
        return est.usage || 0;
      }
    } catch (e) { /* ignore */ }
    const tout = await DB.exporterTout();
    return JSON.stringify(tout).length;
  },

  /**
   * Migration d'une sauvegarde vers le schéma courant.
   * Chaque étape est idempotente et n'efface jamais de données.
   */
  /** Carte « Sauvegardes automatiques » (toutes les 5 minutes par défaut). */
  async carteAuto() {
    const st = await SauvegardeAuto.etat();
    const lignes = st.copies.length
      ? st.copies.map(c => `
        <tr>
          <td><b>${U.fmtDateHeure(c.le)}</b></td>
          <td class="mono petit">${U.esc(c.version || '—')}</td>
          <td class="num">${U.tailleLisible(c.taille)}</td>
          <td class="num petit muet">${c.copies.eleves} élève(s) · ${c.copies.recettes} recette(s) · ${c.copies.depenses} dépense(s)</td>
          <td class="actions-cell">
            <button class="btn btn-petit" data-auto-dl="${c.index}" title="Télécharger cette copie">⬇️</button>
            <button class="btn btn-petit btn-danger-doux" data-auto-rest="${c.index}" title="Restaurer cette copie">↩️</button>
          </td>
        </tr>`).join('')
      : `<tr><td colspan="5" class="muet">Aucune copie automatique pour le moment. Elle sera créée dans les minutes qui suivent.</td></tr>`;
    return `<div class="carte ecart-haut">
      <div class="carte-titre"><h2>🕒 Sauvegardes automatiques</h2>
        <div class="outils">
          <span class="puce ${st.active ? 'puce-vert' : 'puce-rouge'}">${st.active ? 'Activée' : 'Désactivée'}</span>
          <button class="btn btn-petit" id="btn-auto-maintenant">💾 Sauvegarder maintenant</button>
        </div></div>
      <div class="carte-corps">
        <p class="petit muet">Une copie complète des données est enregistrée <b>automatiquement toutes les ${st.intervalle} minute(s)</b> sur l'appareil
          (sans Internet). Les ${SauvegardeAuto.MAX_COPIES} dernières copies sont conservées et se remplacent au fur et à mesure.</p>
        <dl class="definitions">
          <dt>Dernière copie automatique</dt><dd>${st.derniere ? U.fmtDateHeure(st.derniere) : 'Aucune pour le moment'}</dd>
          <dt>Prochaine copie</dt><dd>${st.active ? (st.prochaine ? U.fmtDateHeure(st.prochaine) : `dans ${st.intervalle} minute(s)`) : 'Sauvegarde automatique désactivée'}</dd>
          <dt>Nombre de copies prises</dt><dd>${U.nombre(st.nombre)}</dd>
          <dt>Réglage de l'intervalle</dt><dd><a href="#/parametres">Paramètres → Préférences</a></dd>
        </dl>
        <div class="table-conteneur ecart-haut">
          <table class="tableau compacte">
            <thead><tr><th>Date de la copie</th><th>Version</th><th class="num">Taille</th><th class="num">Contenu</th><th>Actions</th></tr></thead>
            <tbody>${lignes}</tbody>
          </table>
        </div>
        <div class="bandeau info ecart-haut"><span class="ico">🧷</span><div>
          Ces copies restent <b>dans l'application</b> : elles protègent d'une fausse manipulation, pas d'une perte ou d'un vol du téléphone.
          Continuez à exporter régulièrement un fichier JSON et à le conserver en lieu sûr.
        </div></div>
      </div>
    </div>`;
  },

  /** Branche les boutons de la carte des sauvegardes automatiques. */
  brancherAuto() {
    const bt = UI.$('#btn-auto-maintenant');
    if (bt) bt.onclick = async () => {
      bt.disabled = true; bt.innerHTML = '<span class="chargeur"></span> Copie en cours…';
      const c = await SauvegardeAuto.copier({ force: true, source: 'manuelle' });
      if (c) {
        await DB.log('sauvegarde_auto', 'app', null, { le: c.le, taille: c.taille });
        UI.toast('Copie automatique enregistrée sur l’appareil.', 'succes');
      } else {
        UI.toast('Copie impossible : réessayez dans un instant.', 'erreur');
      }
      App.rendre();
    };
    document.querySelectorAll('[data-auto-dl]').forEach(b => b.onclick = async () => {
      try {
        const nom = await SauvegardeAuto.telecharger(Number(b.dataset.autoDl));
        UI.toast(`Copie téléchargée : ${nom}`, 'succes', 5000);
      } catch (e) { UI.toast('Téléchargement impossible : ' + e.message, 'erreur'); }
    });
    document.querySelectorAll('[data-auto-rest]').forEach(b => b.onclick = async () => {
      const index = Number(b.dataset.autoRest);
      const c = (await SauvegardeAuto.copies()).find(x => x.index === index);
      if (!c) return;
      const ok = await UI.confirmer({
        titre: 'Restaurer une sauvegarde automatique', danger: true, texteOk: 'Restaurer',
        message: `Revenir aux données du <b>${U.fmtDateHeure(c.le)}</b> ?`,
        details: '<br><br>Les données actuelles seront <b>remplacées</b> par cette copie. Une copie de sécurité est créée juste avant.'
      });
      if (!ok) return;
      try {
        await SauvegardeAuto.restaurer(index);
        UI.toast('Sauvegarde automatique restaurée.', 'succes');
      } catch (e) { UI.toast('Restauration impossible : ' + e.message, 'erreur'); }
      App.rendre();
    });
  },

  /* =====================================================================
     SYNCHRONISATION ENTRE APPAREILS (Android ↔ ordinateur)
     ===================================================================== */
  async carteSync() {
    const a = await Synchronisation.identite();
    const icone = a.plateforme === 'android' ? '📱' : (a.plateforme === 'windows' ? '💻' : '🌐');
    const libelle = a.plateforme === 'android' ? 'téléphone Android'
      : (a.plateforme === 'windows' ? 'ordinateur Windows' : 'navigateur');
    return `<div class="carte ecart-haut">
      <div class="carte-titre"><h2>🔄 Synchroniser avec un autre appareil</h2>
        <div class="outils"><span class="puce puce-bleu">${icone} ${UI.esc(libelle)}</span></div></div>
      <div class="carte-corps">
        <p class="petit muet" style="margin-top:0">
          Transférez la comptabilité entre le <b>téléphone Android</b> et l'<b>ordinateur</b> (ou entre deux ordinateurs)
          <b>sans Internet</b> : un appareil exporte un <b>paquet de synchronisation</b>, vous le transférez
          (câble USB, Bluetooth, WhatsApp, e-mail, Google Drive, clé USB), puis l'autre appareil le <b>fusionne</b>.
          La fusion <b>ajoute et met à jour</b> les données sans jamais en effacer ni créer de doublon : elle peut être
          répétée dans les deux sens.
        </p>
        <div class="formulaire">
          <div class="champ"><label>Nom de cet appareil</label>
            <input id="sync-nom" value="${UI.esc(a.nom)}" maxlength="40" placeholder="ex. Bureau directeur">
            <small class="aide">Ce nom apparaît dans les paquets et dans le journal des modifications.</small></div>
          <div class="champ"><label>&nbsp;</label><button class="btn" id="btn-sync-nom">Enregistrer le nom</button></div>
          <div class="champ"><label>1. Envoyer mes données vers l'autre appareil</label>
            <button class="btn btn-primaire" id="btn-sync-exporter">⬇️ Exporter le paquet de synchronisation</button></div>
          <div class="champ"><label>2. Recevoir les données de l'autre appareil</label>
            <input type="file" id="sync-fichier" accept=".json,application/json"></div>
        </div>
        <div id="sync-apercu" class="ecart-haut"></div>
        <div class="bandeau attention ecart-haut"><span class="ico">🔐</span><div>
          Ne sont pas synchronisés : les <b>comptes utilisateurs</b> (codes PIN) et les <b>réglages</b> de l'application,
          qui restent propres à chaque appareil. Les numéros de reçus et de dépenses déjà utilisés ne sont jamais réattribués.
          Une <b>copie de sécurité</b> est créée automatiquement avant chaque fusion.
        </div></div>
      </div>
    </div>`;
  },

  brancherSync() {
    const bn = UI.$('#btn-sync-nom');
    if (bn) bn.onclick = async () => {
      const a = await Synchronisation.renommer(UI.$('#sync-nom').value);
      UI.toast(`Cet appareil s'appelle désormais « ${a.nom} ».`, 'info');
      App.rendre();
    };

    const be = UI.$('#btn-sync-exporter');
    if (be) be.onclick = async () => {
      be.disabled = true; be.innerHTML = '<span class="chargeur"></span> Préparation…';
      try {
        const { json, nomFichier, paquet } = await Synchronisation.exporter();
        await DB.log('synchronisation_export', 'app', null, {
          appareil: paquet.appareil.nom, eleves: paquet.nombre.eleves, paiements: paquet.nombre.paiements,
          recettes: paquet.nombre.recettes, depenses: paquet.nombre.depenses
        });
        await Livraison.proposer({
          donnees: json, nom: nomFichier, mime: 'application/json',
          titre: 'Paquet de synchronisation prêt',
          message: `Paquet de synchronisation exporté (${U.tailleLisible(json.length)}). Transférez-le vers l'autre appareil, puis choisissez-le à l'étape 2.`,
          html: `<p>Fichier : <b>${UI.esc(nomFichier)}</b></p>
                 <p class="petit muet">Contenu : ${paquet.nombre.eleves} élève(s), ${paquet.nombre.paiements} encaissement(s),
                 ${paquet.nombre.recettes} recette(s), ${paquet.nombre.depenses} dépense(s).
                 Sur l'autre appareil : <b>Sauvegarde et restauration → 2. Recevoir les données</b>.</p>`
        });
      } catch (e) {
        console.error(e);
        UI.toast('Export impossible : ' + e.message, 'erreur', 6000);
      }
      be.disabled = false; be.innerHTML = '⬇️ Exporter le paquet de synchronisation';
    };

    const fichier = UI.$('#sync-fichier');
    const zone = UI.$('#sync-apercu');
    if (!fichier || !zone) return;

    fichier.onchange = async (ev) => {
      const f = ev.target.files && ev.target.files[0];
      zone.innerHTML = '';
      if (!f) return;
      zone.innerHTML = '<p class="chargeur-ligne"><span class="chargeur"></span> Analyse du paquet…</p>';
      let paquet;
      try {
        paquet = Synchronisation.lirePaquet(await U.lireFichier(f));
      } catch (e) {
        zone.innerHTML = `<div class="bandeau danger"><span class="ico">⛔</span><div>Fichier illisible : ce n'est pas un fichier JSON valide.</div></div>`;
        return;
      }
      let analyse;
      try {
        analyse = await Synchronisation.analyser(paquet);
      } catch (e) {
        console.error(e);
        zone.innerHTML = `<div class="bandeau danger"><span class="ico">⛔</span><div>Analyse impossible : ${UI.esc(e.message)}</div></div>`;
        return;
      }
      if (!analyse.ok) {
        zone.innerHTML = `<div class="bandeau danger"><span class="ico">⛔</span><div>${UI.esc(analyse.erreur)}</div></div>`;
        return;
      }
      const d = analyse.details;
      const lignesStores = Synchronisation.STORES
        .filter(s => d.parStore[s] && d.parStore[s].distants)
        .map(s => `<tr><td>${UI.esc(Synchronisation.libelleStore(s))}</td>
          <td class="num">${d.parStore[s].distants}</td>
          <td class="num recette-texte">${d.parStore[s].ajouts || ''}</td>
          <td class="num">${d.parStore[s].maj || ''}</td>
          <td class="num muet">${d.parStore[s].conserves || ''}</td></tr>`).join('');
      zone.innerHTML = `
        <div class="grille-kpi">
          ${UI.kpi({ libelle: 'Données à ajouter', valeur: U.nombre(d.ajouts), sous: 'absentes de cet appareil', couleur: 'vert', icone: '➕' })}
          ${UI.kpi({ libelle: 'Données à mettre à jour', valeur: U.nombre(d.maj), sous: 'modifiées ailleurs', couleur: 'bleu', icone: '🔄' })}
          ${UI.kpi({ libelle: 'Déjà à jour', valeur: U.nombre(d.conserves), sous: 'aucun changement', couleur: 'or', icone: '✅' })}
          ${UI.kpi({ libelle: 'Conflits conservés', valeur: U.nombre(d.conflits), sous: 'version locale gardée', couleur: d.conflits ? 'rouge' : '', icone: '⚖️' })}
        </div>
        <div class="bandeau info ecart-haut"><span class="ico">📦</span><div>
          Paquet de <b>${UI.esc((d.appareil && d.appareil.nom) || 'appareil inconnu')}</b>
          (${UI.esc(String(d.versionLogiciel || '?'))}) exporté le <b>${d.dateExport ? U.fmtDateHeure(d.dateExport) : '—'}</b>
          ${d.anneeActive ? ` · année ${UI.esc(d.anneeActive)}` : ''} · ${U.nombre(d.totalDistant)} enregistrement(s).
        </div></div>
        ${d.parStore && lignesStores ? `<h3 class="ecart-haut">Détail par catégorie</h3>
        <div class="table-conteneur">
          <table class="tableau compacte">
            <thead><tr><th>Catégorie</th><th class="num">Dans le paquet</th><th class="num">À ajouter</th><th class="num">À mettre à jour</th><th class="num">Déjà à jour</th></tr></thead>
            <tbody>${lignesStores}</tbody>
          </table>
        </div>` : ''}
        ${d.conflits ? `<div class="bandeau attention ecart-haut"><span class="ico">⚖️</span><div>
          <b>${d.conflits} enregistrement(s)</b> existent des deux côtés avec des différences : la version la plus récente est retenue.
          Les cas litigieux (même date) sont conservés dans leur version locale et signalés dans le journal des modifications.
        </div></div>` : ''}
        <div class="barre-boutons ecart-haut">
          <button class="btn" id="btn-sync-annuler">Annuler</button>
          <button class="btn btn-primaire" id="btn-sync-fusionner" ${(d.ajouts + d.maj) ? '' : 'disabled'}>
            ${(d.ajouts + d.maj) ? `🔄 Fusionner ${d.ajouts + d.maj} enregistrement(s)` : 'Rien à fusionner'}</button>
        </div>`;
      const bf = UI.$('#btn-sync-fusionner');
      if (bf) bf.onclick = async () => {
        bf.disabled = true; bf.innerHTML = '<span class="chargeur"></span> Fusion en cours…';
        try {
          const r = await Synchronisation.fusionner(analyse.plan, d);
          UI.toast(`${r.ajoutes} ajout(s), ${r.misAJour} mise(s) à jour — données fusionnées.`, 'succes', 6000);
          App.rendre();
        } catch (e) {
          console.error(e);
          bf.disabled = false; bf.textContent = 'Réessayer la fusion';
          UI.toast('Fusion impossible : ' + e.message, 'erreur', 6000);
        }
      };
      const ba = UI.$('#btn-sync-annuler');
      if (ba) ba.onclick = () => { zone.innerHTML = ''; fichier.value = ''; };
    };
  },

  /* =====================================================================
     SYNCHRONISATION AUTOMATIQUE PAR INTERNET
     ===================================================================== */
  /** Message de la carte « en ligne » : conservé lors des re-rendus de l'écran. */
  _msgEnLigne: { type: '', html: '' },

  _afficherMessageEnLigne(type, html) {
    this._msgEnLigne = { type, html };
    const zone = UI.$('#el-message');
    if (zone) zone.innerHTML = html;
    return zone;
  },

  _messageEnLigne() {
    const m = this._msgEnLigne;
    if (!m || !m.html) return '';
    return `<div class="bandeau ${m.type}"><span class="ico">${m.type === 'danger' ? '⛔' : (m.type === 'succes' ? '✅' : 'ℹ️')}</span><div>${m.html}</div></div>`;
  },

  async carteEnLigne() {
    const st = await SyncEnLigne.etat();
    const r = st.dernierResultat;
    const err = st.derniereErreur;
    const puce = st.active && st.configure
      ? '<span class="puce puce-vert">Activée</span>'
      : (st.configure ? '<span class="puce puce-or">Configurée · en pause</span>' : '<span class="puce puce-rouge">Non configurée</span>');
    const lignesAppareils = (r && r.appareils && r.appareils.length)
      ? r.appareils.map(a => `<tr>
          <td><b>${UI.esc(a.nom)}</b></td>
          <td class="petit muet">${UI.esc(a.plateforme === 'android' ? 'Android' : (a.plateforme === 'windows' ? 'Windows' : 'Navigateur'))}</td>
          <td class="petit muet">${a.dateExport ? U.fmtDateHeure(a.dateExport) : '—'}</td>
          <td class="num petit">${U.nombre((a.nombre && a.nombre.eleves) || 0)} élève(s)</td>
        </tr>`).join('')
      : `<tr><td colspan="4" class="muet">Aucun autre appareil pour le moment.</td></tr>`;
    return `<div class="carte ecart-haut">
      <div class="carte-titre"><h2>🌐 Synchronisation automatique par Internet</h2>
        <div class="outils">${puce}</div></div>
      <div class="carte-corps">
        <p class="petit muet" style="margin-top:0">
          Avec un <b>serveur de synchronisation</b> (petit programme fourni avec l'application, hébergé par l'école ou chez un
          hébergeur gratuit), les appareils se synchronisent <b>tout seuls dès qu'ils ont Internet</b> : plus besoin
          d'exporter et d'importer un fichier. Les règles de fusion sont identiques — rien n'est effacé, aucun doublon,
          la modification la plus récente l'emporte.
        </p>
        <div class="formulaire">
          <div class="champ"><label>Adresse du serveur</label>
            <input id="el-url" value="${UI.esc(st.url || '')}" placeholder="https://sync.ecole-exemple.sn" inputmode="url">
            <small class="aide">Adresse fournie lors de l'installation du serveur (HTTPS recommandé).</small></div>
          <div class="champ"><label>Code école</label>
            <input id="el-ecole" value="${UI.esc(st.ecole || '')}" placeholder="ex. ECOLE-DEMO" maxlength="40">
            <small class="aide">Identifiant de l'espace commun à tous les appareils de l'école.</small></div>
          <div class="champ"><label>Clé secrète</label>
            <input id="el-cle" type="password" value="${UI.esc(st.cle || '')}" autocomplete="off" placeholder="••••••••">
            <small class="aide">Au moins 8 caractères. Ne la communiquez qu'aux personnes de confiance.</small></div>
          <div class="champ"><label>Fréquence</label>
            <select id="el-intervalle">
              ${[1, 5, 10, 15, 30, 60].map(m => `<option value="${m}" ${Number(st.intervalleMin) === m ? 'selected' : ''}>Toutes les ${m} minutes</option>`).join('')}
            </select></div>
        </div>
        <div class="barre-boutons ecart-haut">
          <button class="btn btn-primaire" id="btn-el-enregistrer">💾 Enregistrer et activer</button>
          <button class="btn" id="btn-el-tester">🔌 Tester la connexion</button>
          <button class="btn" id="btn-el-creer">🆕 Créer l'espace école</button>
          <button class="btn btn-primaire" id="btn-el-sync">🔄 Synchroniser maintenant</button>
          ${st.active ? '<button class="btn" id="btn-el-pause">⏸️ Mettre en pause</button>' : ''}
        </div>
        <div id="el-message" class="ecart-haut">${this._messageEnLigne()}</div>
        <dl class="definitions ecart-haut">
          <dt>État</dt><dd>${st.active && st.configure ? 'Synchronisation automatique active' : (st.configure ? 'Configurée mais en pause' : 'Non configurée — l’application fonctionne hors ligne comme avant')}</dd>
          <dt>Dernière synchronisation</dt><dd>${st.derniereSync ? U.fmtDateHeure(st.derniereSync) : 'Jamais'}</dd>
          <dt>Prochaine synchronisation</dt><dd>${st.active && st.configure ? (st.prochaine ? U.fmtDateHeure(st.prochaine) : 'au démarrage') : '—'}</dd>
          <dt>Dernier échange</dt><dd>${r ? `${U.nombre(r.ajoutes)} ajout(s) · ${U.nombre(r.misAJour)} mise(s) à jour · ${U.nombre(r.conflits)} conflit(s)` : 'Aucun pour le moment'}</dd>
          <dt>Sécurité du transport</dt><dd>${!st.configure ? '—' : (st.https ? '🔒 HTTPS (chiffré)' : (st.local ? '🧪 Serveur local (test)' : '⚠️ HTTP non chiffré : utilisez HTTPS en production'))}</dd>
        </dl>
        ${err ? `<div class="bandeau danger ecart-haut"><span class="ico">⛔</span><div>
          <b>Dernière tentative :</b> ${UI.esc(err.message)}<br><small class="muet">${err.le ? U.fmtDateHeure(err.le) : ''}</small></div></div>` : ''}
        <h3 class="ecart-haut">Appareils de l'espace</h3>
        <div class="table-conteneur">
          <table class="tableau compacte">
            <thead><tr><th>Appareil</th><th>Plateforme</th><th>Dernier dépôt</th><th class="num">Élèves</th></tr></thead>
            <tbody>${lignesAppareils}</tbody>
          </table>
        </div>
        <div class="bandeau info ecart-haut"><span class="ico">🔐</span><div>
          Ne sont pas transmis : les <b>comptes utilisateurs</b> (codes PIN), les <b>réglages</b> et les sauvegardes internes.
          Le serveur ne conserve que le dernier paquet de chaque appareil et ne modifie jamais les données :
          la <b>fusion se fait sur vos appareils</b>, avec les mêmes règles qu'en mode fichier.
        </div></div>
      </div>
    </div>`;
  },

  /** Branche les boutons de la carte « Synchronisation automatique par Internet ». */
  brancherEnLigne() {
    const champUrl = UI.$('#el-url');
    if (!champUrl) return;
    const lire = () => ({
      url: champUrl.value, ecole: UI.$('#el-ecole').value,
      cle: UI.$('#el-cle').value, intervalleMin: Number(UI.$('#el-intervalle').value) || 10
    });
    const afficher = (type, html) => this._afficherMessageEnLigne(type, html);
    const patienter = (bouton, texte) => {
      if (!bouton) return () => {};
      const avant = bouton.innerHTML;
      bouton.disabled = true;
      bouton.innerHTML = `<span class="chargeur"></span> ${texte}`;
      return () => { bouton.disabled = false; bouton.innerHTML = avant; };
    };
    const afficherErreur = (e) => afficher('danger', UI.esc(e.message || String(e)));

    UI.$('#btn-el-enregistrer').onclick = async () => {
      const v = lire();
      if (!v.url || !v.ecole || !v.cle) return afficherErreur({ message: 'Renseignez l’adresse du serveur, le code école et la clé secrète.' });
      if (v.cle.length < 8) return afficherErreur({ message: 'La clé secrète doit comporter au moins 8 caractères.' });
      const cfg = await SyncEnLigne.enregistrer({ ...v, active: true, derniereErreur: null });
      await DB.log('synchronisation_en_ligne', 'app', null, { action: 'activation', ecole: cfg.ecole, intervalleMin: cfg.intervalleMin });
      afficher('succes', `Synchronisation en ligne <b>activée</b> toutes les ${cfg.intervalleMin} minute(s).
        ${(!/^https:\/\//i.test(cfg.url) && !SyncEnLigne.estLocal(cfg.url)) ? '<br><b>Attention :</b> cette adresse n’est pas en HTTPS — utilisez HTTPS en production.' : ''}`);
      UI.toast('Synchronisation en ligne activée.', 'succes');
      App.rendre();
    };

    UI.$('#btn-el-creer').onclick = async () => {
      const v = lire();
      const r = await (async () => {
        afficher('info', '<span class="chargeur"></span> Création de l’espace école…');
        try {
          const res = await SyncEnLigne.creerEspace(v);
          afficher('succes', res.dejaCree
            ? 'Un espace existe déjà pour ce code école : votre clé a été vérifiée, vous pouvez synchroniser.'
            : 'Espace école créé sur le serveur. Enregistrez maintenant la configuration sur chaque appareil.');
          return res;
        } catch (e) { afficherErreur(e); }
      })();
      return r;
    };

    UI.$('#btn-el-tester').onclick = async () => {
      afficher('info', '<span class="chargeur"></span> Connexion au serveur…');
      try {
        const r = await SyncEnLigne.tester(lire());
        afficher('succes', `Serveur joignable (<b>${UI.esc(r.service || 'GFE-SYNC')}</b> v${UI.esc(String(r.versionServeur || '?'))}) ·
          espace <b>${UI.esc(r.ecole || '')}</b> · ${U.nombre((r.appareils || []).length)} appareil(s) enregistré(s).
          ${(r.appareils || []).some(a => a.id) ? '' : '<br><small>Astuce : déposez d’abord vos données avec « Synchroniser maintenant ».</small>'}`);
      } catch (e) { afficherErreur(e); }
    };

    UI.$('#btn-el-sync').onclick = async () => {
      const v = lire();
      if (!v.url || !v.ecole || !v.cle) return afficherErreur({ message: 'Renseignez d’abord l’adresse, le code école et la clé.' });
      await SyncEnLigne.enregistrer({ ...v });
      const fin = patienter(UI.$('#btn-el-sync'), 'Synchronisation…');
      afficher('info', '<span class="chargeur"></span> Échange avec le serveur…');
      try {
        const r = await SyncEnLigne.synchroniser({ manuel: true });
        if (!r.ok) {
          afficher('danger', UI.esc(r.message || 'Synchronisation impossible.'));
        } else {
          afficher('succes', `Synchronisation terminée : <b>${U.nombre(r.ajoutes)}</b> ajout(s), <b>${U.nombre(r.misAJour)}</b> mise(s) à jour,
            ${U.nombre(r.conserves)} donnée(s) déjà à jour, ${U.nombre(r.conflits)} conflit(s) conservé(s) localement
            · ${U.nombre(r.appareils.length)} appareil(s) dans l’espace.`);
          UI.toast(r.ajoutes + r.misAJour
            ? `${r.ajoutes + r.misAJour} enregistrement(s) synchronisé(s).`
            : 'Tout est déjà à jour.', r.ajoutes + r.misAJour ? 'succes' : 'info');
          setTimeout(() => App.rendre(), 900);
          return;
        }
      } catch (e) { afficherErreur(e); }
      fin();
    };

    const bp = UI.$('#btn-el-pause');
    if (bp) bp.onclick = async () => {
      await SyncEnLigne.enregistrer({ active: false });
      await DB.log('synchronisation_en_ligne', 'app', null, { action: 'pause' });
      UI.toast('Synchronisation automatique mise en pause (les données restent locales).', 'info');
      App.rendre();
    };
  },

  async migrer(donnees) {
    const d = JSON.parse(JSON.stringify(donnees || {}));
    const stores = Object.keys(DB.STORES);
    stores.forEach(s => { if (!Array.isArray(d[s])) d[s] = []; });

    // v1 → v2 : ajout des champs statut / année sur les opérations
    d.recettes = d.recettes.map(r => ({
      statut: 'validee', origine: 'manuel', anneeLibelle: '', ...r
    }));
    d.depenses = d.depenses.map(x => ({
      statut: 'validee', lignes: [], ...x,
      montant: Number(x.montant) || Calc.totalFacture(x.lignes || [])
    }));
    d.paiements = d.paiements.map(p => ({ statut: 'validee', type: 'contribution', ...p }));
    // v2 → v3 : garantie des identifiants et des dates
    ['annees', 'classes', 'eleves', 'paiements', 'recettes', 'depenses'].forEach(s => {
      d[s] = d[s].map(x => ({ ...x, id: x.id || U.uid(s.slice(0, 3)) }));
    });
    d.eleves = d.eleves.map(e => ({ exonere: false, actif: true, ...e }));
    d.classes = d.classes.map(c => ({ montantUnitaire: 0, active: true, ...c }));

    // Rattachement des opérations à une année si absent
    const anneeActive = d.annees.find(a => a.active) || d.annees[0];
    if (anneeActive) {
      ['recettes', 'depenses', 'paiements', 'eleves', 'classes'].forEach(s => {
        d[s] = d[s].map(x => ({ anneeId: x.anneeId || anneeActive.id, anneeLibelle: x.anneeLibelle || anneeActive.libelle, ...x }));
      });
    }
    return d;
  }
};

/* Export global (accès depuis la console, les tests et les documents) */
if (typeof window !== 'undefined') {
  window.ModSauvegarde = ModSauvegarde;
}
