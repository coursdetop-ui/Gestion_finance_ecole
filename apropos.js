/* ===================== NOTES DE MISE À JOUR ===================== */
const ModNotes = {
  titre: 'Notes de mise à jour',
  sous: 'Historique des versions, améliorations et corrections',

  async render(el) {
    el.innerHTML = UI.entetePage('Notes de mise à jour',
      `Version installée : ${APP.version} (${APP.dateVersion})`,
      `<button class="btn" id="btn-maj-verifier">🔄 Rechercher une mise à jour</button>`)
      + `<div class="bandeau info ecart-bas"><span class="ico">📌</span><div>
        Version actuelle : <b>${APP.version}</b> · publiée le ${APP.dateVersion}.
        Le numéro de version est défini à un seul endroit du code (fichier <span class="mono">js/config.js</span>) :
        il est donc identique dans le tableau de bord, la page À propos, le pied de page et tous les documents générés.
      </div></div>`
      + APP.historique.map((v, i) => `
        <div class="carte ${i === 0 ? '' : 'ecart-haut'}">
          <div class="carte-titre">
            <h2>Version ${UI.esc(v.version)}</h2>
            <span class="puce ${i === 0 ? 'puce-vert' : 'puce-gris'}">${i === 0 ? 'Version installée' : 'Version précédente'}</span>
            <div class="outils"><span class="petit muet">${UI.esc(v.date)} · ${UI.esc(v.type || '')}</span></div>
          </div>
          <div class="carte-corps">
            <ul class="petit" style="margin:0 0 0 16px;line-height:1.75">
              ${v.changements.map(c => `<li>${UI.esc(c)}</li>`).join('')}
            </ul>
          </div>
        </div>`).join('')
      + `<div class="carte ecart-haut">
        <div class="carte-titre"><h2>🔄 Comment se déroulent les mises à jour</h2></div>
        <div class="carte-corps">
          <dl class="definitions">
            <dt>Version PWA</dt><dd>Le Service Worker télécharge la nouvelle version en arrière-plan puis l’application propose de recharger. Les données locales ne sont pas touchées.</dd>
            <dt>Version APK</dt><dd>Une nouvelle APK signée avec la <b>même clé</b> s’installe par-dessus l’ancienne : les données sont conservées. Si la clé change, Android impose une désinstallation (perte des données) : exportez une sauvegarde avant.</dd>
            <dt>Mises à jour automatiques</dt><dd>Aucune mise à jour « silencieuse » n’est garantie sans infrastructure de publication : l’application ne prétend pas disposer d’un tel mécanisme. Les mises à jour sont installées manuellement (APK) ou proposées (PWA).</dd>
            <dt>Migration des données</dt><dd>À chaque changement de version, le schéma local (IndexedDB) est migré automatiquement (v${DB.VERSION} actuellement) sans supprimer aucune donnée financière. Une sauvegarde préalable est recommandée.</dd>
            <dt>Intégrité du fichier</dt><dd>Vérifiez l’empreinte SHA-256 de l’APK publiée avant installation (voir la procédure de compilation fournie avec le projet).</dd>
          </dl>
          <div class="bandeau attention ecart-haut"><span class="ico">💾</span><div>
            Avant toute mise à jour : <b>exportez une sauvegarde complète</b> (menu Sauvegarde et restauration).
          </div></div>
        </div>
      </div>`;

    UI.$('#btn-maj-verifier').onclick = async () => {
      if (!('serviceWorker' in navigator)) return UI.toast('Recherche de mise à jour disponible uniquement pour la version PWA.', 'info');
      try {
        const reg = await navigator.serviceWorker.getRegistration();
        if (!reg) return UI.toast('Aucun Service Worker actif (application ouverte en local).', 'info');
        await reg.update();
        UI.toast('Recherche effectuée. Vous serez notifié si une nouvelle version est disponible.', 'info');
      } catch (e) { UI.toast('Vérification impossible : ' + e.message, 'erreur'); }
    };
  }
};

/* ===================== À PROPOS ===================== */
const ModAPropos = {
  titre: 'À propos',
  sous: 'Informations sur le logiciel, le développeur et les mentions légales',

  async render(el) {
    el.innerHTML = UI.entetePage('À propos', 'GESTION FINANCE ÉCOLE SÉNÉGAL')
      + `<div class="grille-2">
        <div class="carte">
          <div class="carte-titre"><h2>ℹ️ Informations du logiciel</h2></div>
          <div class="carte-corps">
            <dl class="definitions">
              <dt>Nom du logiciel</dt><dd>${UI.esc(APP.nom)}</dd>
              <dt>Développeur</dt><dd>${UI.esc(APP.developpeur)}</dd>
              <dt>Version</dt><dd><b>${APP.version}</b></dd>
              <dt>Date de publication</dt><dd>${APP.dateVersion}</dd>
              <dt>Année du copyright</dt><dd>${APP.anneeCopyright} (calculée automatiquement)</dd>
              <dt>Support technique</dt><dd><a href="mailto:${APP.support}">${UI.esc(APP.support)}</a></dd>
              <dt>Devise gérée</dt><dd>Franc CFA (FCFA)</dd>
              <dt>Public visé</dt><dd>Directions d’écoles élémentaires, gestionnaires financiers, comités de gestion d’école (CGE)</dd>
              <dt>Fonctionnement</dt><dd>100 % hors ligne (IndexedDB + Service Worker)</dd>
            </dl>
            <div class="sep"></div>
            <div class="texte-centre">
              <div class="gras">${UI.esc(APP.copyright)}</div>
              <div class="petit muet">Développé par ${UI.esc(APP.developpeur)}</div>
              <div class="petit">Support : <a href="mailto:${APP.support}">${UI.esc(APP.support)}</a></div>
            </div>
          </div>
        </div>

        <div class="carte">
          <div class="carte-titre"><h2>🆕 Historique des mises à jour</h2>
            <div class="outils"><a class="btn btn-petit" href="#/notes-mise-a-jour">Détail complet</a></div></div>
          <div class="carte-corps">
            ${APP.historique.map(v => `
              <div class="ecart-bas">
                <div><b>Version ${UI.esc(v.version)}</b> — ${UI.esc(v.date)}
                  ${v.version === APP.version ? '<span class="puce puce-vert">Installée</span>' : ''}</div>
                <ul class="petit muet" style="margin:4px 0 0 16px">
                  ${v.changements.slice(0, 4).map(c => `<li>${UI.esc(c)}</li>`).join('')}
                  ${v.changements.length > 4 ? `<li>… et ${v.changements.length - 4} autre(s) amélioration(s)</li>` : ''}
                </ul>
              </div>`).join('')}
          </div>
        </div>
      </div>

      <div class="carte ecart-haut">
        <div class="carte-titre"><h2>⚖️ Mentions et responsabilités</h2></div>
        <div class="carte-corps">
          <p class="petit">
            <b>${UI.esc(APP.copyright)}</b> — Tous droits réservés. Développé par ${UI.esc(APP.developpeur)}.
            Support : <a href="mailto:${APP.support}">${UI.esc(APP.support)}</a>.
          </p>
          <ul class="petit muet" style="margin:0 0 0 16px;line-height:1.75">
            <li>Les données financières sont stockées <b>uniquement sur l’appareil</b> ; l’application n’envoie aucune donnée sur Internet.</li>
            <li>L’utilisateur est responsable de la sauvegarde régulière des données (export JSON) et de la confidentialité de l’appareil.</li>
            <li>Le code PIN local protège l’accès à l’interface mais ne constitue pas une sécurité serveur. Voir Paramètres → Sécurité.</li>
            <li>Les montants sont exprimés en francs CFA (FCFA), sans décimale ; les dates au format JJ/MM/AAAA.</li>
            <li>Bibliothèques utilisées : jsPDF et jsPDF-AutoTable (génération PDF), SheetJS (génération Excel).
              Elles sont embarquées dans l’application pour permettre le fonctionnement hors ligne.</li>
          </ul>
        </div>
      </div>

      <div class="carte ecart-haut">
        <div class="carte-titre"><h2>🧩 Technique</h2></div>
        <div class="carte-corps">
          <dl class="definitions">
            <dt>Technologies</dt><dd>HTML5, CSS3, JavaScript moderne (aucun framework), IndexedDB, Service Worker, Manifest PWA</dd>
            <dt>Stockage</dt><dd>Base locale IndexedDB « gfe_senegal » (schéma v${DB.VERSION})</dd>
            <dt>Version de l’application</dt><dd>${APP.version} · schéma ${DB.VERSION} · format de sauvegarde v${APP.versionSauvegarde}</dd>
            <dt>Emballage Android</dt><dd>Projet Capacitor fourni (dossier <span class="mono">android/</span>) — voir la documentation de compilation</dd>
          </dl>
        </div>
      </div>`;
  }
};

/* Export global (accès depuis la console, les tests et les documents) */
if (typeof window !== 'undefined') {
  window.ModNotes = ModNotes;
  window.ModAPropos = ModAPropos;
}
