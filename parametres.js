/* ===================== PARAMÈTRES ET SÉCURITÉ ===================== */
const ModParametres = {
  titre: 'Paramètres',
  sous: 'Sécurité, comptes, verrouillage et préférences',

  async render(el) {
    const p = App.etat.parametres;
    const u = Auth.courant();
    const admin = Auth.peut('utilisateurs');
    const utilisateurs = await Auth.utilisateurs();

    el.innerHTML = UI.entetePage('Paramètres',
      'Sécurité locale, comptes utilisateurs et préférences de l’application')
      + `<div class="onglets">
        <button class="onglet actif" data-onglet="securite">🔐 Sécurité</button>
        ${admin ? '<button class="onglet" data-onglet="comptes">👥 Comptes</button>' : ''}
        <button class="onglet" data-onglet="preferences">⚙️ Préférences</button>
        <button class="onglet" data-onglet="infos">📱 Application</button>
      </div>
      <div id="zone-param"></div>`;

    const zone = UI.$('#zone-param');
    const afficher = (onglet) => {
      el.querySelectorAll('.onglet').forEach(b => b.classList.toggle('actif', b.dataset.onglet === onglet));
      if (onglet === 'securite') this.ongletSecurite(zone, u);
      else if (onglet === 'comptes') this.ongletComptes(zone, utilisateurs);
      else if (onglet === 'preferences') this.ongletPreferences(zone, p);
      else this.ongletInfos(zone, p, u);
    };
    el.querySelectorAll('.onglet').forEach(b => b.onclick = () => afficher(b.dataset.onglet));
    afficher('securite');
  },

  ongletSecurite(zone, u) {
    zone.innerHTML = `
      <div class="carte">
        <div class="carte-titre"><h2>🔐 Compte connecté</h2></div>
        <div class="carte-corps">
          <dl class="definitions">
            <dt>Utilisateur</dt><dd>${UI.esc(u.nom)}</dd>
            <dt>Rôle</dt><dd>${ROLES[u.role]}</dd>
            <dt>Droits</dt><dd>${Object.entries(DROITS[u.role]).filter(([, v]) => v).length} autorisation(s) actives</dd>
          </dl>
          <div class="sep"></div>
          <h3>Changer mon code PIN</h3>
          <div class="formulaire" style="grid-template-columns:repeat(auto-fit,minmax(200px,1fr))">
            <div class="champ"><label>Code PIN actuel <span class="req">*</span></label><input id="pin-actuel" type="password" inputmode="numeric" autocomplete="off"></div>
            <div class="champ"><label>Nouveau code PIN <span class="req">*</span></label><input id="pin-nouveau" type="password" inputmode="numeric" autocomplete="new-password">
              <small class="aide">4 chiffres minimum. Évitez 0000 ou 1234.</small></div>
            <div class="champ"><label>Confirmer le nouveau PIN <span class="req">*</span></label><input id="pin-confirm" type="password" inputmode="numeric" autocomplete="new-password"></div>
          </div>
          <button class="btn btn-primaire ecart-haut" id="btn-changer-pin">🔑 Enregistrer le nouveau PIN</button>
        </div>
      </div>

      <div class="carte ecart-haut">
        <div class="carte-titre"><h2>⏱️ Verrouillage automatique</h2></div>
        <div class="carte-corps">
          <div class="formulaire">
            <div class="champ"><label>Verrouiller après une période d’inactivité</label>
              <select id="p-verrou">
                <option value="0">Jamais (non recommandé)</option>
                ${[1, 2, 5, 10, 15, 30, 60].map(m => `<option value="${m}">${m} minute(s)</option>`).join('')}
              </select>
              <small class="aide">Le code PIN est alors redemandé. Réglage enregistré sur cet appareil.</small></div>
            <div class="champ"><label>&nbsp;</label><button class="btn btn-primaire" id="btn-save-verrou">💾 Enregistrer</button></div>
          </div>
          <div class="formulaire ecart-haut">
            <div class="champ large"><label class="case"><input type="checkbox" id="p-pin-sensible" ${App.etat.parametres.exigerPinSensible ? 'checked' : ''}>
              Demander le code PIN avant toute annulation d’opération</label></div>
          </div>
        </div>
      </div>

      <div class="bandeau attention ecart-haut"><span class="ico">⚠️</span><div>
        <b>Limites de la sécurité locale (à lire)</b><br>
        Le code PIN protège l’accès à l’interface de l’application. Il <b>ne remplace pas un système de sécurité serveur</b> :
        il n’existe aucune authentification centralisée, aucun chiffrement des données au repos et aucune journalisation inviolable.
        Sur un appareil partagé, toute personne ayant accès au profil du navigateur, aux fichiers de l’appareil, ou réinstallant
        l’application peut techniquement accéder aux données locales. Pour une protection réelle, il est recommandé de :
        <ul class="petit" style="margin:6px 0 0 16px">
          <li>réserver l’appareil à la gestion financière et le protéger par un verrouillage Android ;</li>
          <li>changer immédiatement les codes PIN par défaut (1234 / 2222 / 1111) ;</li>
          <li>exporter régulièrement des sauvegardes et les conserver en lieu sûr ;</li>
          <li>présenter les rapports imprimés au CGE pour contrôle contradictoire.</li>
        </ul></div></div>

      <div class="carte ecart-haut">
        <div class="carte-titre"><h2>🔒 Verrouiller maintenant</h2></div>
        <div class="carte-corps">
          <p class="petit muet">Verrouillez l’application avant de confier l’appareil à une autre personne.</p>
          <button class="btn btn-danger" id="btn-verrouiller-now">🔒 Verrouiller l’application</button>
        </div>
      </div>`;

    UI.$('#p-verrou').value = String(App.etat.parametres.verrouillageMinutes || 0);
    UI.$('#btn-changer-pin').onclick = async () => {
      const ancien = UI.$('#pin-actuel').value.trim();
      const nouveau = UI.$('#pin-nouveau').value.trim();
      const confirm = UI.$('#pin-confirm').value.trim();
      if (!await Auth.verifierPinCourant(ancien)) return UI.toast('Code PIN actuel incorrect.', 'erreur');
      if (nouveau.length < 4) return UI.toast('Le nouveau PIN doit comporter au moins 4 caractères.', 'erreur');
      if (nouveau !== confirm) return UI.toast('La confirmation ne correspond pas.', 'erreur');
      if (['1234', '0000', '1111', '2222'].includes(nouveau)) return UI.toast('Ce PIN est trop facile à deviner.', 'erreur');
      await Auth.changerPin(u.id, nouveau);
      UI.toast('Code PIN modifié avec succès.', 'succes');
      UI.$('#pin-actuel').value = UI.$('#pin-nouveau').value = UI.$('#pin-confirm').value = '';
    };
    UI.$('#btn-save-verrou').onclick = async () => {
      App.etat.parametres.verrouillageMinutes = Number(UI.$('#p-verrou').value) || 0;
      App.etat.parametres.exigerPinSensible = UI.$('#p-pin-sensible').checked;
      await DB.setParam('app', App.etat.parametres);
      await DB.log('parametres', 'app', null, { verrouillageMinutes: App.etat.parametres.verrouillageMinutes, exigerPinSensible: App.etat.parametres.exigerPinSensible });
      UI.toast('Préférences de sécurité enregistrées.', 'succes');
    };
    UI.$('#btn-verrouiller-now').onclick = () => Auth.verrouillerManuel();
  },

  ongletComptes(zone, utilisateurs) {
    zone.innerHTML = `
      <div class="carte">
        <div class="carte-titre"><h2>👥 Comptes locaux</h2>
          <div class="outils"><button class="btn btn-petit btn-primaire" id="btn-nouvel-utilisateur">➕ Nouveau compte</button></div></div>
        <div class="carte-corps serre">
          ${UI.tableau({
      colonnes: [
        { libelle: 'Nom', format: u => `<b>${UI.esc(u.nom)}</b>` },
        { libelle: 'Rôle', format: u => `<span class="puce ${u.role === 'admin' ? 'puce-vert' : (u.role === 'gestionnaire' ? 'puce-bleu' : 'puce-gris')}">${ROLES[u.role]}</span>` },
        { libelle: 'Droits', format: u => Object.entries(DROITS[u.role]).filter(([, v]) => v).map(([k]) => ({
          ecriture: 'Saisie', annulation: 'Annulation', parametres: 'Paramètres', sauvegarde: 'Sauvegarde',
          utilisateurs: 'Comptes', export: 'Exports'
        }[k])).join(', ') },
        { libelle: 'Créé le', format: u => U.fmtDateHeure(u.creeLe) },
        { libelle: 'Statut', format: u => u.actif ? '<span class="puce puce-vert">Actif</span>' : '<span class="puce puce-rouge">Désactivé</span>' },
        {
          libelle: 'Actions', classe: 'actions-cell', format: u => `
            <button class="btn btn-petit" data-reset="${u.id}">Réinitialiser le PIN</button>
            <button class="btn btn-petit ${u.actif ? 'btn-danger-doux' : ''}" data-toggle="${u.id}">${u.actif ? 'Désactiver' : 'Activer'}</button>`
        }
      ],
      lignes: utilisateurs
    })}
        </div>
      </div>
      <div class="bandeau info ecart-haut"><span class="ico">ℹ️</span><div>
        <b>Administrateur</b> : accès complet (paramètres, comptes, annulations, sauvegardes).
        <b>Gestionnaire financier</b> : saisie, modification et annulation des opérations, exports.
        <b>Lecteur / Contrôleur</b> : consultation et export des rapports, sans modification.
        Ces rôles sont appliqués dans l’application mais restent locaux (voir l’avertissement de sécurité).
      </div></div>`;

    zone.querySelectorAll('[data-reset]').forEach(b => b.onclick = async () => {
      const u = utilisateurs.find(x => x.id === b.dataset.reset);
      const pin = await UI.saisir({ titre: 'Réinitialiser le code PIN', label: `Nouveau PIN pour ${u.nom}`, type: 'text', texteOk: 'Réinitialiser' });
      if (pin === null) return;
      if (String(pin).trim().length < 4) return UI.toast('Le PIN doit comporter au moins 4 caractères.', 'erreur');
      await Auth.changerPin(u.id, String(pin).trim());
      await DB.log('modification_utilisateur', 'utilisateur', u.id, { action: 'reinitialisation_pin' });
      UI.toast(`PIN réinitialisé pour ${u.nom}.`, 'succes');
    });
    zone.querySelectorAll('[data-toggle]').forEach(b => b.onclick = async () => {
      const u = utilisateurs.find(x => x.id === b.dataset.toggle);
      if (u.id === Auth.courant().id) return UI.toast('Vous ne pouvez pas désactiver votre propre compte.', 'erreur');
      const admins = utilisateurs.filter(x => x.role === 'admin' && x.actif);
      if (u.role === 'admin' && u.actif && admins.length <= 1) return UI.toast('Au moins un administrateur doit rester actif.', 'erreur');
      u.actif = !u.actif;
      await DB.ecrire('utilisateurs', u);
      await DB.log('modification_utilisateur', 'utilisateur', u.id, { actif: u.actif });
      await App.recharger();
      UI.toast(`Compte ${u.actif ? 'activé' : 'désactivé'}.`, 'info');
      App.rendre();
    });
    UI.$('#btn-nouvel-utilisateur').onclick = async () => {
      const m = UI.modale({
        titre: '➕ Nouveau compte local',
        taille: 'etroite',
        corps: `<div class="formulaire" style="grid-template-columns:1fr">
          <div class="champ"><label>Nom <span class="req">*</span></label><input id="nu-nom" placeholder="ex. Fatou Sarr"></div>
          <div class="champ"><label>Rôle <span class="req">*</span></label>
            <select id="nu-role">${Object.entries(ROLES).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select></div>
          <div class="champ"><label>Code PIN <span class="req">*</span></label><input id="nu-pin" type="password" inputmode="numeric" placeholder="4 chiffres minimum"></div>
        </div>`,
        pied: `<button class="btn" data-fermer>Annuler</button><button class="btn btn-primaire" id="nu-creer">Créer le compte</button>`
      });
      m.querySelector('#nu-creer').onclick = async () => {
        const nom = m.querySelector('#nu-nom').value.trim();
        const role = m.querySelector('#nu-role').value;
        const pin = m.querySelector('#nu-pin').value.trim();
        if (!nom) return UI.toast('Le nom est obligatoire.', 'erreur');
        if (pin.length < 4) return UI.toast('Le PIN doit comporter au moins 4 caractères.', 'erreur');
        await Auth.creerUtilisateur({ nom, role, pin });
        await DB.log('creation_utilisateur', 'utilisateur', null, { nom, role });
        await App.recharger();
        UI.fermerModale();
        UI.toast(`Compte créé pour ${nom}.`, 'succes');
        App.rendre();
      };
    };
  },

  ongletPreferences(zone, p) {
    const anim = (typeof Anim !== 'undefined')
      ? Anim.reglages()
      : { actives: true, confettis: true, sons: true, reduire: false };
    zone.innerHTML = `
      <div class="carte">
        <div class="carte-titre"><h2>⚙️ Préférences générales</h2></div>
        <div class="carte-corps">
          <div class="formulaire">
            <div class="champ"><label>Rappel de sauvegarde (jours)</label>
              <input id="p-rappel" type="number" min="0" max="90" value="${p.rappelSauvegardeJours || 0}">
              <small class="aide">0 = aucun rappel.</small></div>
            <div class="champ"><label>Sauvegarde automatique</label>
              <label class="case"><input id="p-auto" type="checkbox" ${p.sauvegardeAuto === false ? '' : 'checked'}>
                Enregistrer une copie complète des données sur l’appareil</label>
              <small class="aide">Aucune donnée n’est envoyée sur Internet. Les ${SauvegardeAuto.MAX_COPIES} dernières copies sont conservées.</small></div>
            <div class="champ"><label>Fréquence de la sauvegarde automatique</label>
              <select id="p-auto-minutes">
                ${[1, 5, 10, 15, 30, 60].map(m => `<option value="${m}" ${Number(p.sauvegardeAutoMinutes || 5) === m ? 'selected' : ''}>Toutes les ${m} minute${m > 1 ? 's' : ''}</option>`).join('')}
              </select>
              <small class="aide">Par défaut : toutes les 5 minutes.</small></div>
            <div class="champ"><label>&nbsp;</label><button class="btn btn-primaire" id="btn-save-prefs">💾 Enregistrer</button></div>
          </div>
          <div class="sep"></div>
          <h3>✨ Animations</h3>
          <p class="petit muet">Les animations accompagnent l’interface (fond discret, compteurs, validations,
            confettis). Elles ne modifient aucune donnée et n’empêchent jamais la saisie.</p>
          <div class="formulaire">
            <div class="champ"><label>Animations</label>
              <label class="case"><input id="a-actives" type="checkbox" ${anim.actives ? 'checked' : ''}>
                Activées (fond animé, transitions, compteurs)</label>
              <small class="aide">Décochées : l’application s’affiche instantanément, sans mouvement.</small></div>
            <div class="champ"><label>Confettis</label>
              <label class="case"><input id="a-confettis" type="checkbox" ${anim.confettis ? 'checked' : ''}>
                Activés après un encaissement ou un objectif atteint</label></div>
            <div class="champ"><label>Sons</label>
              <label class="case"><input id="a-sons" type="checkbox" ${anim.sons ? 'checked' : ''}>
                Sons de validation très discrets (volume ≈ 3 %)</label>
              <small class="aide">Aucun fichier audio : les sons sont générés par l’appareil.</small></div>
            <div class="champ"><label>Réduire les animations</label>
              <label class="case"><input id="a-reduire" type="checkbox" ${anim.reduire ? 'checked' : ''}>
                Limiter les mouvements (fondu simple, sans confettis ni fond animé)</label>
              <small class="aide">La préférence système « réduire les animations » de l’appareil est toujours respectée.</small></div>
            <div class="champ"><label>&nbsp;</label>
              <div class="barre-boutons">
                <button class="btn btn-primaire" id="btn-save-anim">💾 Enregistrer les animations</button>
                <button class="btn" id="btn-tester-anim">▶️ Tester</button>
              </div></div>
          </div>
          <p class="petit muet" id="anim-etat-systeme"></p>
          <div class="sep"></div>
          <dl class="definitions">
            <dt>Année scolaire active</dt><dd>${App.anneeLibelle()}</dd>
            <dt>Format des montants</dt><dd>FCFA sans décimale (ex. ${U.fcfa(125000)})</dd>
            <dt>Format des dates</dt><dd>JJ/MM/AAAA (ex. ${U.fmtDate(U.todayISO())})</dd>
            <dt>Langue de l’interface</dt><dd>Français</dd>
            <dt>Mode de stockage</dt><dd>IndexedDB local (${DB.VERSION}) — hors ligne</dd>
            <dt>Sauvegarde automatique</dt><dd>${(p.sauvegardeAuto === false) ? 'Désactivée' : `Toutes les ${Number(p.sauvegardeAutoMinutes || 5)} minutes (sur l’appareil)`}</dd>
          </dl>
        </div>
      </div>
      <div class="carte ecart-haut">
        <div class="carte-titre"><h2>📋 Journal des modifications</h2></div>
        <div class="carte-corps">
          <p class="petit muet">Le journal conserve la trace des créations, modifications, annulations et changements de paramètres,
            avec l’utilisateur et l’horodatage.</p>
          <a class="btn" href="#/journal" id="btn-voir-audit">🔍 Consulter le journal des modifications</a>
        </div>
      </div>`;
    // Réglages d'animations (1.7.0)
    const etatSysteme = UI.$('#anim-etat-systeme');
    if (etatSysteme && typeof Anim !== 'undefined') {
      etatSysteme.textContent = Anim.systemeReduit()
        ? 'Préférence système détectée : les animations sont automatiquement réduites sur cet appareil.'
        : 'Préférence système : aucun réglage de réduction détecté sur cet appareil.';
    }
    const btnAnim = UI.$('#btn-save-anim');
    if (btnAnim) btnAnim.onclick = async () => {
      const nouvelles = {
        actives: UI.$('#a-actives').checked,
        confettis: UI.$('#a-confettis').checked,
        sons: UI.$('#a-sons').checked,
        reduire: UI.$('#a-reduire').checked
      };
      App.etat.parametres.animations = nouvelles;
      await DB.setParam('app', App.etat.parametres);
      await DB.log('preference', 'app', null, { animations: nouvelles });
      if (typeof Anim !== 'undefined') Anim.appliquer();
      UI.toast(nouvelles.actives
        ? (nouvelles.reduire ? 'Animations enregistrées : mode réduit.' : 'Animations enregistrées et activées.')
        : 'Animations désactivées : affichage instantané.', 'succes', 4500);
      App.rendre();
    };
    const btnTest = UI.$('#btn-tester-anim');
    if (btnTest) btnTest.onclick = () => {
      if (typeof Anim === 'undefined') return;
      Anim.appliquer();
      if (!Anim.actives()) return UI.toast('Les animations sont désactivées.', 'info');
      Anim.validation({ titre: 'Aperçu des animations', montant: 25000, sous: 'Coche animée · compteur · confettis', duree: 2200 });
      Anim.confettis({ nombre: 24, duree: 1200 });
      UI.toast('✓ Animation de validation', 'succes');
      UI.toast('ℹ️ Notification d’information', 'info');
      setTimeout(() => UI.toast('⚠️ Notification d’avertissement', 'attention'), 420);
    };

    UI.$('#btn-save-prefs').onclick = async () => {
      App.etat.parametres.rappelSauvegardeJours = Math.max(0, Number(UI.$('#p-rappel').value) || 0);
      await DB.setParam('app', App.etat.parametres);
      const r = await SauvegardeAuto.definirReglages({
        active: UI.$('#p-auto').checked,
        intervalle: Number(UI.$('#p-auto-minutes').value) || SauvegardeAuto.INTERVALLE_DEFAUT
      });
      await DB.log('preference', 'app', null, { sauvegardeAuto: r.active, intervalle: r.intervalle });
      UI.toast(r.active
        ? `Préférences enregistrées — sauvegarde automatique toutes les ${r.intervalle} minute(s).`
        : 'Préférences enregistrées — sauvegarde automatique désactivée.', 'succes', 5000);
    };
    UI.$('#btn-voir-audit').onclick = () => { ModJournal._onglet = 'audit'; };
  },

  ongletInfos(zone, p, u) {
    const sw = 'serviceWorker' in navigator;
    zone.innerHTML = `
      <div class="carte">
        <div class="carte-titre"><h2>📱 Application</h2></div>
        <div class="carte-corps">
          <dl class="definitions">
            <dt>Nom du logiciel</dt><dd>${UI.esc(APP.nom)}</dd>
            <dt>Version installée</dt><dd><b>${APP.version}</b> (${APP.dateVersion})</dd>
            <dt>Version du schéma de données</dt><dd>${DB.VERSION}</dd>
            <dt>Mode d’exécution</dt><dd>${location.protocol === 'file:' ? 'Fichier local' : (window.Capacitor ? 'Application Android (WebView)' : 'Navigateur / PWA')}</dd>
            <dt>Service Worker</dt><dd>${sw ? 'Disponible (mise en cache hors ligne)' : 'Non disponible dans cet environnement'}</dd>
            <dt>État du réseau</dt><dd>${navigator.onLine ? 'Connecté' : 'Hors ligne — fonctionnement local actif'}</dd>
            <dt>Dernière sauvegarde</dt><dd>${p.derniereSauvegarde ? U.fmtDateHeure(p.derniereSauvegarde) : 'Aucune'}</dd>
            <dt>Support</dt><dd>${UI.esc(APP.support)}</dd>
          </dl>
          <div class="barre-boutons ecart-haut">
            <button class="btn" id="btn-verifier-maj">🔄 Rechercher une mise à jour</button>
            <button class="btn" id="btn-installer-pwa">📲 Installer l’application</button>
            <a class="btn" href="#/notes-mise-a-jour">🆕 Notes de mise à jour</a>
            <a class="btn" href="#/a-propos">ℹ️ À propos</a>
          </div>
          <div class="bandeau info ecart-haut"><span class="ico">📦</span><div id="zone-maj">Cliquez sur « Rechercher une mise à jour » pour vérifier si une nouvelle version de la PWA est disponible.</div></div>
        </div>
      </div>
      <div class="carte ecart-haut">
        <div class="carte-titre"><h2>🧩 Installation sur Android</h2></div>
        <div class="carte-corps">
          <ol class="petit" style="margin:0 0 0 18px;line-height:1.8">
            <li>Installez l’APK fourni (APK de test ou APK signé de production).</li>
            <li>Autorisez l’installation depuis une source inconnue si Android le demande.</li>
            <li>Ouvrez l’application : elle fonctionne sans Internet.</li>
            <li>Pour la version PWA : ouvrez l’adresse dans Chrome, menu ⋮ → « Installer l’application ».</li>
          </ol>
          <div class="bandeau attention ecart-haut"><span class="ico">⚠️</span><div>
            Lors d’une mise à jour APK, les données locales sont conservées tant que l’application est signée avec la même clé.
            Si la signature change, Android impose une désinstallation qui <b>supprime les données</b> : exportez une sauvegarde avant.
          </div></div>
        </div>
      </div>`;

    let invite = null;
    window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); invite = e; });
    UI.$('#btn-installer-pwa').onclick = async () => {
      if (!invite) return UI.toast('Utilisez le menu du navigateur → « Installer l’application » (ou « Ajouter à l’écran d’accueil »).', 'info', 6000);
      invite.prompt();
      const choix = await invite.userChoice;
      UI.toast(choix.outcome === 'accepted' ? 'Installation lancée.' : 'Installation annulée.', 'info');
      invite = null;
    };
    UI.$('#btn-verifier-maj').onclick = async () => {
      const z = UI.$('#zone-maj');
      if (!('serviceWorker' in navigator)) { z.textContent = 'Service Worker indisponible : mise à jour manuelle nécessaire.'; return; }
      z.textContent = 'Recherche en cours…';
      try {
        const reg = await navigator.serviceWorker.getRegistration();
        if (!reg) { z.textContent = 'Aucun Service Worker actif : ouvrez l’application depuis son adresse web pour activer les mises à jour.'; return; }
        await reg.update();
        setTimeout(() => {
          z.textContent = reg.installing || reg.waiting
            ? 'Une nouvelle version a été trouvée : elle sera proposée automatiquement.'
            : `Vous utilisez la version la plus récente disponible (v${APP.version}).`;
        }, 1500);
      } catch (e) { z.textContent = 'Vérification impossible : ' + e.message; }
    };
  }
};

/* Export global (accès depuis la console, les tests et les documents) */
if (typeof window !== 'undefined') {
  window.ModParametres = ModParametres;
}
