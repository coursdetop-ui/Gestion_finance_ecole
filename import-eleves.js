/* =========================================================================
   IMPORT DE LA LISTE DES ÉLÈVES DEPUIS UN FICHIER EXCEL (.xlsx, .xls, .csv)
   Fonctionne entièrement hors ligne : la lecture du classeur utilise SheetJS
   déjà embarqué (www/vendor/xlsx.full.min.js), aucun envoi sur Internet.

   Trois étapes :
     1. lireFichier()  → contenu du classeur sous forme de tableau de lignes
     2. analyser()     → contrôle ligne par ligne SANS rien écrire en base
                         (doublons, erreurs, classes à créer, montants)
     3. executer()     → écriture réelle après validation de l'aperçu

   Colonnes reconnues (l'ordre est libre, les accents et majuscules sont
   ignorés) : Classe, Numéro d'ordre, Prénom, Nom, Montant attendu,
   Observation, Exonéré. Une colonne « Nom et prénom » unique est acceptée.
   ========================================================================= */
const ImportEleves = (function () {

  /* Libellés acceptés pour chaque champ (comparaison normalisée) */
  const ENTETES = {
    classe: ['classe', 'classes', 'niveau', 'section', 'classe de l eleve'],
    numero: ['numero', 'numero d ordre', 'numero ordre', 'n d ordre', 'n ordre', 'n', 'no', 'num', 'ordre', 'rang'],
    prenom: ['prenom', 'prenoms', 'prenom de l eleve'],
    nom: ['nom', 'nom de famille', 'nom patronymique', 'nom de l eleve'],
    eleve: ['eleve', 'eleves', 'nom et prenom', 'prenom et nom', 'nom complet', 'nom et prenoms', 'identite'],
    montant: ['montant attendu', 'montant', 'montant contribution', 'contribution', 'tarif', 'somme', 'montant a payer', 'montant attendu fcfa', 'attendu'],
    observation: ['observation', 'observations', 'remarque', 'remarques', 'commentaire', 'note', 'notes'],
    exonere: ['exonere', 'exoneree', 'exoneration', 'exonere oui non', 'exempte', 'exempt']
  };
  const VRAI = ['oui', 'o', 'x', '1', 'true', 'vrai', 'yes', 'y', 'exonere', 'exoneree'];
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
    // Tolérance : « Prénom (obligatoire) », « Montant attendu (FCFA) »
    for (const [champ, alias] of Object.entries(ENTETES)) {
      if (alias.some(a => a.length > 3 && (n.startsWith(a + ' ') || n.endsWith(' ' + a)))) return champ;
    }
    return null;
  }

  /* ---------------- 1. Lecture du classeur ---------------- */

  /**
   * Transforme un classeur (ArrayBuffer pour xlsx/xls, texte pour csv) en
   * tableau de lignes. Prend la première feuille qui contient un en-tête
   * reconnaissable (les classeurs exportés par l'application placent les
   * données après un en-tête administratif).
   */
  function lireAoA(donnees, { csv = false } = {}) {
    if (typeof XLSX === 'undefined') throw new Error('Bibliothèque Excel indisponible.');
    const wb = csv
      ? XLSX.read(String(donnees), { type: 'string', raw: false })
      : XLSX.read(new Uint8Array(donnees), { type: 'array', cellDates: false, raw: false });
    const feuilles = wb.SheetNames || [];
    let meilleure = null;
    feuilles.forEach(nomFeuille => {
      const aoa = XLSX.utils.sheet_to_json(wb.Sheets[nomFeuille], { header: 1, blankrows: true, defval: '', raw: false });
      const entete = detecterEntete(aoa);
      const score = entete ? entete.colonnes.length : 0;
      if (score && (!meilleure || score > meilleure.score)) meilleure = { aoa, score, nomFeuille };
    });
    if (!meilleure) {
      // Aucun en-tête reconnu : on renvoie la première feuille (l'analyse
      // produira un message d'erreur explicite).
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

  /** Repère la ligne d'en-tête et les index de colonnes (20 premières lignes). */
  function detecterEntete(aoa) {
    const limite = Math.min(aoa.length, 20);
    let meilleure = null;
    for (let i = 0; i < limite; i++) {
      const ligne = aoa[i] || [];
      const colonnes = [];
      const vus = new Set();
      ligne.forEach((cellule, j) => {
        const champ = champDe(cellule);
        if (champ && !vus.has(champ)) { vus.add(champ); colonnes.push({ champ, index: j, libelle: String(cellule).trim() }); }
      });
      const aPrenomNom = vus.has('prenom') && vus.has('nom');
      const aEleve = vus.has('eleve');
      if (!(aPrenomNom || aEleve) || colonnes.length < 2) continue;
      const score = colonnes.length - (vus.has('classe') ? 0 : 1);
      if (!meilleure || score > meilleure.score) meilleure = { ligne: i, colonnes, score };
    }
    return meilleure;
  }

  /* ---------------- 3. Analyse (aucune écriture) ---------------- */

  /**
   * @param {Array<Array>} aoa        lignes brutes du classeur
   * @param {Object} options
   *   classes          : [{id, nom, montantUnitaire}] de l'année active
   *   eleves           : [{id, prenom, nom, classeId}] existants (année active)
   *   classeParDefaut  : id de classe imposée (si le fichier n'a pas de colonne)
   *   creerClasses     : créer les classes absentes (défaut true)
   */
  function analyser(aoa, options = {}) {
    const classes = options.classes || [];
    const eleves = options.eleves || [];
    const creerClasses = options.creerClasses !== false;
    const resultat = {
      entetes: {}, ligneEntete: null, totalLignes: 0,
      valides: [], doublons: [], erreurs: [], classesACreer: [],
      resume: { lignes: 0, valides: 0, doublons: 0, erreurs: 0, classesACreer: 0, montantTotal: 0 }
    };
    if (!Array.isArray(aoa) || !aoa.length) {
      resultat.erreurs.push({ ligne: 0, message: 'Le fichier est vide.' });
      return finaliser(resultat);
    }
    const entete = detecterEntete(aoa);
    if (!entete) {
      resultat.erreurs.push({
        ligne: 0,
        message: 'En-tête introuvable : le fichier doit comporter au minimum une colonne « Prénom » et une colonne « Nom » (ou une colonne « Nom et prénom »). Utilisez le modèle fourni par l’application.'
      });
      return finaliser(resultat);
    }
    resultat.ligneEntete = entete.ligne + 1;                       // numérotation « humaine »
    const col = {};
    entete.colonnes.forEach(c => { col[c.champ] = c.index; resultat.entetes[c.champ] = c.libelle; });

    const chiffres = aoa.length - entete.ligne - 1;
    if (chiffres > MAX_LIGNES) {
      resultat.erreurs.push({ ligne: 0, message: `Fichier trop volumineux : ${chiffres} lignes (maximum ${MAX_LIGNES}). Découpez la liste en plusieurs fichiers.` });
      return finaliser(resultat);
    }

    const classParNom = new Map();
    classes.forEach(c => classParNom.set(norm(c.nom), c));
    const classeDefaut = options.classeParDefaut ? classes.find(c => c.id === options.classeParDefaut) : null;
    const classesACreer = new Map();                                // norm(nom) → nom affiché
    const dejaVus = new Map();                                      // clé → ligne
    const existants = new Map();                                    // clé → élève
    eleves.forEach(e => existants.set(cleEleve(e.prenom, e.nom, e.classeId), e));

    for (let i = entete.ligne + 1; i < aoa.length; i++) {
      const ligne = aoa[i] || [];
      const numeroLigne = i + 1;
      const vide = ligne.every(v => String(v === null || v === undefined ? '' : v).trim() === '');
      if (vide) continue;
      const premier = norm(ligne[0]);
      if (/^(total|totaux|sous total|recapitulatif)/.test(premier)) continue;   // lignes de totaux ignorées

      resultat.resume.lignes++;
      const brut = (champ) => (col[champ] === undefined ? '' : String(ligne[col[champ]] === null || ligne[col[champ]] === undefined ? '' : ligne[col[champ]]).trim());

      let prenom = brut('prenom');
      let nom = brut('nom');
      const complet = brut('eleve');
      if ((!prenom || !nom) && complet) {
        const morceaux = complet.split(/\s+/).filter(Boolean);
        if (morceaux.length === 1) { prenom = prenom || morceaux[0]; nom = nom || morceaux[0]; }
        else { prenom = prenom || morceaux.slice(0, -1).join(' '); nom = nom || morceaux[morceaux.length - 1]; }
      }
      if (!prenom || !nom) {
        resultat.erreurs.push({ ligne: numeroLigne, message: 'Prénom ou nom manquant.', contenu: ligne.join(' · ').slice(0, 120) });
        continue;
      }
      if (prenom.length > 60 || nom.length > 60) {
        resultat.erreurs.push({ ligne: numeroLigne, message: 'Prénom ou nom trop long (60 caractères maximum).', contenu: ligne.join(' · ').slice(0, 120) });
        continue;
      }

      // ---------- Classe ----------
      const nomClasse = brut('classe');
      let classe = null;
      if (nomClasse) classe = classParNom.get(norm(nomClasse)) || null;
      if (!classe && classeDefaut) classe = classeDefaut;
      if (!classe && nomClasse) {
        if (!creerClasses) {
          resultat.erreurs.push({ ligne: numeroLigne, message: `La classe « ${nomClasse} » n’existe pas (création automatique désactivée).` });
          continue;
        }
        classesACreer.set(norm(nomClasse), nomClasse);
      } else if (!classe && !nomClasse) {
        resultat.erreurs.push({ ligne: numeroLigne, message: 'Classe absente : ajoutez une colonne « Classe » ou choisissez une classe d’accueil.', contenu: ligne.join(' · ').slice(0, 120) });
        continue;
      }
      const nomClasseFinal = classe ? classe.nom : nomClasse;
      const cle = cleEleve(prenom, nom, classe ? classe.id : 'nouvelle:' + norm(nomClasseFinal));
      if (existants.has(cle)) {
        resultat.doublons.push({
          ligne: numeroLigne, prenom, nom, classeNom: nomClasseFinal,
          motif: 'élève déjà inscrit dans cette classe', existantId: existants.get(cle).id
        });
        continue;
      }
      if (dejaVus.has(cle)) {
        resultat.doublons.push({
          ligne: numeroLigne, prenom, nom, classeNom: nomClasseFinal,
          motif: `ligne déjà présente dans le fichier (ligne ${dejaVus.get(cle)})`
        });
        continue;
      }
      dejaVus.set(cle, numeroLigne);

      // ---------- Montants, numéro, observation, exonération ----------
      const montantBrut = brut('montant');
      const montant = montantBrut === '' ? null : U.toMontant(montantBrut);
      const numeroBrut = brut('numero').replace(/[^\d]/g, '');
      const exonere = VRAI.includes(norm(brut('exonere')));
      const observation = brut('observation').slice(0, 140);

      resultat.valides.push({
        ligne: numeroLigne, prenom, nom,
        classeNom: nomClasseFinal,
        classeId: classe ? classe.id : null,
        numeroOrdre: numeroBrut ? Number(numeroBrut) : null,
        montant,
        montantRetenu: exonere ? 0 : (montant === null ? (classe ? Number(classe.montantUnitaire) || 0 : 0) : montant),
        observation, exonere
      });
    }

    resultat.classesACreer = Array.from(classesACreer.values());
    return finaliser(resultat);
  }

  function finaliser(r) {
    r.resume.valides = r.valides.length;
    r.resume.doublons = r.doublons.length;
    r.resume.erreurs = r.erreurs.length;
    r.resume.classesACreer = r.classesACreer.length;
    r.resume.montantTotal = r.valides.reduce((s, l) => s + (Number(l.montantRetenu) || 0), 0);
    r.resume.parClasse = {};
    r.valides.forEach(l => { r.resume.parClasse[l.classeNom] = (r.resume.parClasse[l.classeNom] || 0) + 1; });
    return r;
  }

  function cleEleve(prenom, nom, classeId) {
    return `${norm(prenom)}|${norm(nom)}|${classeId || ''}`;
  }

  /* ---------------- 4. Écriture en base (après validation) ---------------- */

  /**
   * Enregistre les lignes valides de l'analyse.
   * @param {Object} analyse  résultat de analyser()
   * @param {Object} options  { doublons: 'ignorer' | 'mettreAJour' }
   */
  async function executer(analyse, options = {}) {
    if (!analyse || !analyse.valides.length) return { ajoutes: 0, misAJour: 0, classesCreees: [], doublonsIgnores: 0 };
    if (typeof Auth !== 'undefined' && Auth.peut && !Auth.peut('ecriture')) {
      throw new Error('Votre rôle ne permet pas d’ajouter des élèves.');
    }
    const annee = App.etat.annee;
    if (!annee) throw new Error('Aucune année scolaire active.');

    // ---- Classes absentes du fichier ----
    const classesCreees = [];
    for (const nom of analyse.classesACreer) {
      if (App.etat.classes.some(c => norm(c.nom) === norm(nom))) continue;
      await DB.ecrire('classes', {
        id: U.uid('cls'), nom, anneeId: annee.id, anneeLibelle: App.anneeLibelle(),
        montantUnitaire: 0, active: true, creeLe: U.nowISO(), origine: 'import_excel'
      });
      classesCreees.push(nom);
    }
    if (classesCreees.length) await App.recharger();

    const classParNom = new Map();
    App.etat.classes.forEach(c => classParNom.set(norm(c.nom), c));
    // Numéros d'ordre libres par classe
    const prochainNumero = new Map();
    App.etat.eleves.forEach(e => {
      if (!e.classeId) return;
      const n = Number(e.numeroOrdre) || 0;
      prochainNumero.set(e.classeId, Math.max(prochainNumero.get(e.classeId) || 0, n));
    });

    const aEcrire = [];
    let misAJour = 0;
    for (const ligne of analyse.valides) {
      const classe = classParNom.get(norm(ligne.classeNom));
      if (!classe) continue;
      if (options.doublons === 'mettreAJour') {
        const existant = App.etat.eleves.find(e => cleEleve(e.prenom, e.nom, e.classeId) === cleEleve(ligne.prenom, ligne.nom, classe.id));
        if (existant) {
          const maj = { ...existant };
          if (ligne.montant !== null) maj.montantAttendu = ligne.montant;
          if (ligne.observation) maj.observation = ligne.observation;
          if (ligne.exonere) maj.exonere = true;
          maj.modifieLe = U.nowISO();
          aEcrire.push(maj);
          misAJour++;
          continue;
        }
      }
      let numero = ligne.numeroOrdre;
      if (!numero) {
        numero = (prochainNumero.get(classe.id) || 0) + 1;
      }
      prochainNumero.set(classe.id, Math.max(prochainNumero.get(classe.id) || 0, numero));
      aEcrire.push({
        id: U.uid('elv'), anneeId: annee.id, anneeLibelle: App.anneeLibelle(),
        classeId: classe.id, numeroOrdre: numero,
        prenom: ligne.prenom, nom: ligne.nom,
        montantAttendu: ligne.montant === null ? (ligne.exonere ? 0 : Number(classe.montantUnitaire) || 0) : ligne.montant,
        observation: ligne.observation, exonere: !!ligne.exonere,
        actif: true, creeLe: U.nowISO(), creePar: (typeof Auth !== 'undefined' && Auth.nomCourant) ? Auth.nomCourant() : 'Système',
        origine: 'import_excel'
      });
    }

    if (aEcrire.length) await DB.ecrireLot('eleves', aEcrire);
    const ajoutes = aEcrire.length - misAJour;
    await DB.log('import_eleves', 'eleves', null, {
      ajoutes, misAJour, doublonsIgnores: analyse.doublons.length, erreurs: analyse.erreurs.length,
      classesCreees: classesCreees.join(', '), annee: App.anneeLibelle()
    });
    await App.recharger();
    return { ajoutes, misAJour, classesCreees, doublonsIgnores: analyse.doublons.length };
  }

  /* ---------------- 5. Interface (modale) ---------------- */

  function apercuHTML(analyse) {
    const r = analyse.resume;
    const lignes = analyse.valides.slice(0, 60);
    const classesTxt = Object.entries(r.parClasse).map(([n, q]) => `${UI.esc(n)} : ${q}`).join(' · ');
    const tableau = lignes.length ? UI.tableau({
      compacte: true,
      colonnes: [
        { libelle: 'Ligne', classe: 'num', format: l => l.ligne },
        { libelle: 'Élève', format: l => `<b>${UI.esc(l.prenom)} ${UI.esc(l.nom)}</b>${l.exonere ? ' <span class="puce puce-or">Exonéré</span>' : ''}` },
        { libelle: 'Classe', format: l => UI.esc(l.classeNom) },
        { libelle: 'N°', classe: 'num', format: l => l.numeroOrdre || 'auto' },
        { libelle: 'Montant attendu', classe: 'num', format: l => U.fcfa(l.montantRetenu) }
      ],
      lignes
    }) : UI.vide('Aucune ligne exploitable dans ce fichier.', '⚠️');

    return `<div class="grille-kpi" style="grid-template-columns:repeat(2,minmax(0,1fr))">
        ${UI.kpi({ libelle: 'Lignes à importer', valeur: U.nombre(r.valides), sous: `${r.lignes} ligne(s) lue(s)`, couleur: 'vert', icone: '👦' })}
        ${UI.kpi({ libelle: 'Doublons ignorés', valeur: U.nombre(r.doublons), sous: 'élèves déjà présents', couleur: 'or', icone: '♻️' })}
        ${UI.kpi({ libelle: 'Lignes en erreur', valeur: U.nombre(r.erreurs), sous: 'non importées', couleur: r.erreurs ? 'rouge' : '', icone: '⛔' })}
        ${UI.kpi({ libelle: 'Montant attendu', valeur: U.fcfa(r.montantTotal), sous: classesTxt || '—', couleur: 'bleu', icone: '🎯' })}
      </div>
      ${analyse.classesACreer.length ? `<div class="bandeau attention ecart-haut"><span class="ico">🏫</span><div>
        Classe(s) absente(s) de l’application, qui seront créées avec un tarif de 0 F :
        <b>${analyse.classesACreer.map(n => UI.esc(n)).join(', ')}</b>. Modifiez le tarif dans « Classes et élèves ».</div></div>` : ''}
      ${analyse.doublons.length ? `<div class="bandeau info ecart-haut"><span class="ico">♻️</span><div>
        <b>${analyse.doublons.length} ligne(s) ignorée(s)</b> car l’élève est déjà enregistré :
        ${analyse.doublons.slice(0, 6).map(d => `${UI.esc(d.prenom)} ${UI.esc(d.nom)} (ligne ${d.ligne} — ${UI.esc(d.motif)})`).join(' ; ')}
        ${analyse.doublons.length > 6 ? ' …' : ''}</div></div>` : ''}
      ${analyse.erreurs.length ? `<div class="bandeau danger ecart-haut"><span class="ico">⛔</span><div>
        <b>${analyse.erreurs.length} ligne(s) en erreur</b> (ignorées) :
        ${analyse.erreurs.slice(0, 8).map(e => `ligne ${e.ligne} : ${UI.esc(e.message)}`).join(' ; ')}
        ${analyse.erreurs.length > 8 ? ' …' : ''}</div></div>` : ''}
      <h3 class="ecart-haut">Aperçu des élèves à importer${analyse.valides.length > 60 ? ' (60 premiers)' : ''}</h3>
      ${tableau}`;
  }

  function ouvrir() {
    if (!Auth.peut('ecriture')) return UI.toast('Votre rôle ne permet pas d’importer des élèves.', 'erreur');
    if (!App.etat.annee) return UI.toast('Aucune année scolaire active.', 'erreur');
    let analyse = null;
    let fichierNom = '';

    const m = UI.modale({
      titre: '📥 Importer la liste des élèves (Excel)',
      corps: `<div class="bandeau info"><span class="ico">📄</span><div>
          Formats acceptés : <b>Excel (.xlsx, .xls)</b> et <b>CSV</b>. Colonnes reconnues, dans n’importe quel ordre :
          <b>Classe</b>, <b>Numéro d’ordre</b>, <b>Prénom</b>, <b>Nom</b>, <b>Montant attendu</b>, <b>Observation</b>, <b>Exonéré</b>.
          Seul <i>Prénom + Nom</i> est obligatoire. Rien n’est enregistré avant votre validation.</div></div>
        <div class="formulaire ecart-haut">
          <div class="champ large"><label>Fichier Excel ou CSV</label>
            <input type="file" id="i-fichier" accept=".xlsx,.xls,.csv"></div>
          <div class="champ"><label>Classe d’accueil (si le fichier n’a pas de colonne « Classe »)</label>
            <select id="i-classe-defaut"><option value="">— Utiliser la colonne du fichier —</option>
              ${App.etat.classes.map(c => `<option value="${c.id}">${UI.esc(c.nom)}</option>`).join('')}</select></div>
          <div class="champ"><label>Si l’élève existe déjà</label>
            <select id="i-doublons">
              <option value="ignorer">L’ignorer (recommandé)</option>
              <option value="mettreAJour">Mettre à jour son montant et son observation</option>
            </select></div>
          <div class="champ large"><label class="case"><input type="checkbox" id="i-creer-classes" checked>
            Créer les classes absentes du fichier (tarif 0 F, modifiable ensuite)</label></div>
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
      classes: App.etat.classes,
      eleves: App.etat.eleves.filter(e => e.actif !== false),
      classeParDefaut: m.querySelector('#i-classe-defaut').value || null,
      creerClasses: m.querySelector('#i-creer-classes').checked
    });

    m.querySelector('#i-modele').onclick = () => modeleExcel();
    m.querySelector('#i-exemple').onclick = () => {
      const zoneExemple = m.querySelector('#i-exemple-zone');
      if (zoneExemple.innerHTML) { zoneExemple.innerHTML = ''; return; }
      const exemple = [
        { classe: 'CI', num: '1', prenom: 'Aminata', nom: 'Diop', montant: '10 000', obs: '', exo: '' },
        { classe: 'CI', num: '2', prenom: 'Moussa', nom: 'Ndiaye', montant: '10 000', obs: 'paiement échelonné', exo: '' },
        { classe: 'CM2', num: '1', prenom: 'Awa', nom: 'Fall', montant: '(tarif de la classe)', obs: '', exo: 'oui' }
      ];
      zoneExemple.innerHTML = `<p class="petit muet ecart-haut">Les intitulés sont reconnus quels que soient la casse et les accents ; l’ordre des colonnes est libre.</p>
        ${UI.tableau({
        compacte: true,
        colonnes: [
          { libelle: 'Classe', format: l => UI.esc(l.classe) },
          { libelle: 'N°', format: l => UI.esc(l.num) },
          { libelle: 'Prénom', format: l => UI.esc(l.prenom) },
          { libelle: 'Nom', format: l => UI.esc(l.nom) },
          { libelle: 'Montant attendu', format: l => UI.esc(l.montant) },
          { libelle: 'Observation', format: l => UI.esc(l.obs) },
          { libelle: 'Exonéré', format: l => UI.esc(l.exo) }
        ],
        lignes: exemple
      })}`;
    };

    m.querySelector('#i-fichier').onchange = async (ev) => {
      const fichier = ev.target.files && ev.target.files[0];
      zone.innerHTML = '';
      bouton.disabled = true;
      analyse = null;
      if (!fichier) return;
      fichierNom = fichier.name;
      if (fichier.size > 8 * 1024 * 1024) {
        zone.innerHTML = '<div class="bandeau danger"><span class="ico">⛔</span><div>Fichier trop volumineux (8 Mo maximum).</div></div>';
        return;
      }
      zone.innerHTML = '<p class="chargeur-ligne"><span class="chargeur"></span> Lecture du fichier…</p>';
      try {
        const lecture = await lireFichier(fichier);
        analyse = analyser(lecture.aoa, optionsAnalyse());
        zone.innerHTML = (lecture.feuille ? `<p class="petit muet">Feuille analysée : <b>${UI.esc(lecture.feuille)}</b>${analyse.ligneEntete ? ` · en-tête ligne ${analyse.ligneEntete}` : ''}</p>` : '')
          + apercuHTML(analyse);
        bouton.disabled = !analyse.valides.length;
        bouton.textContent = analyse.valides.length ? `Importer ${analyse.valides.length} élève(s)` : 'Aucun élève à importer';
      } catch (err) {
        console.error(err);
        zone.innerHTML = `<div class="bandeau danger"><span class="ico">⛔</span><div>Fichier illisible : ${UI.esc(err.message)}</div></div>`;
      }
    };

    // Un changement d’option relance l’analyse déjà effectuée
    m.querySelector('#i-classe-defaut').onchange = () => m.querySelector('#i-fichier').onchange({ target: m.querySelector('#i-fichier') });
    m.querySelector('#i-creer-classes').onchange = m.querySelector('#i-classe-defaut').onchange;

    bouton.onclick = async () => {
      if (!analyse || !analyse.valides.length) return;
      const doublons = m.querySelector('#i-doublons').value;
      bouton.disabled = true;
      bouton.innerHTML = '<span class="chargeur"></span> Importation…';
      try {
        const r = await executer(analyse, { doublons });
        UI.fermerModale();
        UI.toast(`${r.ajoutes} élève(s) importé(s)${r.misAJour ? `, ${r.misAJour} mis à jour` : ''}${r.classesCreees.length ? ` · ${r.classesCreees.length} classe(s) créée(s)` : ''}.`, 'succes', 6000);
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
      nom: 'modele_liste_eleves',
      feuilles: [
        {
          nom: 'Élèves',
          titre: 'Liste des élèves à importer (une ligne par élève)',
          aoa: [
            ['Classe', 'Numéro d’ordre', 'Prénom', 'Nom', 'Montant attendu', 'Observation', 'Exonéré'],
            ['CI', 1, 'Aminata', 'Diop', 10000, '', ''],
            ['CI', 2, 'Moussa', 'Ndiaye', 10000, 'paiement échelonné', ''],
            ['CP', 1, 'Fatou', 'Sarr', 10000, '', ''],
            ['CM2', 1, 'Awa', 'Fall', 15000, '', 'oui']
          ],
          largeurs: [12, 16, 18, 20, 16, 28, 12]
        },
        {
          nom: 'Mode d’emploi',
          titre: 'Comment remplir et importer le fichier',
          aoa: [
            ['Colonne', 'Obligatoire', 'Ce qu’il faut saisir'],
            ['Classe', 'oui*', 'Nom exact de la classe (CI, CP, CE1, CE2, CM1, CM2…). *Facultatif si une classe d’accueil est choisie dans l’application. Les classes absentes peuvent être créées automatiquement.'],
            ['Numéro d’ordre', 'non', 'Numéro de l’élève dans la classe. Laissé vide, il est attribué automatiquement à la suite.'],
            ['Prénom', 'oui', 'Prénom de l’élève.'],
            ['Nom', 'oui', 'Nom de famille de l’élève.'],
            ['Montant attendu', 'non', 'Contribution en FCFA. Vide = tarif de la classe.'],
            ['Observation', 'non', 'Remarque libre (140 caractères maximum).'],
            ['Exonéré', 'non', '« oui » pour un élève exonéré (montant attendu = 0).'],
            [],
            ['Remarques'],
            ['Les accents, majuscules et l’ordre des colonnes n’ont pas d’importance.'],
            ['Une colonne unique « Nom et prénom » est également acceptée.'],
            ['Les élèves déjà enregistrés dans la même classe sont ignorés (ou mis à jour, au choix).'],
            ['L’importation est contrôlée : un aperçu est affiché avant tout enregistrement.']
          ],
          largeurs: [22, 14, 90]
        }
      ]
    });
  }

  return { norm, champDe, detecterEntete, lireAoA, lireFichier, analyser, executer, apercuHTML, ouvrir, modeleExcel, ENTETES };
})();

/* Export global (accès depuis la console, les tests et les documents) */
if (typeof window !== 'undefined') {
  window.ImportEleves = ImportEleves;
}
if (typeof module !== 'undefined' && module.exports) module.exports = ImportEleves;
