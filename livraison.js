/* =========================================================================
   LIVRAISON DES DOCUMENTS — enregistrer, ouvrir, imprimer, partager
   -------------------------------------------------------------------------
   Pourquoi ce module ?
   Dans un navigateur, un simple lien `download` suffit à récupérer un PDF, et
   `window.print()` ouvre l'aperçu d'impression. Dans l'application Android
   (WebView Capacitor), ces deux mécanismes sont neutralisés :
     • un lien `download` vers un blob ne produit AUCUN fichier → l'utilisateur
       croit que le document n'a pas été généré ;
     • `window.print()` peut ne rien faire ;
     • `window.open()` pour l'impression A4 ouvre un onglet vide.
   Ce module détecte l'environnement et passe, sur Android, par le greffon
   natif `Documents` (DocumentsPlugin.java) : enregistrement dans le dossier
   « Téléchargements », ouverture dans la visionneuse PDF, dialogue
   d'impression du système (PDF et rapports A4) et partage.
   ========================================================================= */
const Livraison = (function () {
  const MIMES = {
    pdf: 'application/pdf',
    xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    json: 'application/json',
    txt: 'text/plain',
    png: 'image/png',
    jpg: 'image/jpeg'
  };

  function mimeDe(nom, mime) {
    if (mime) return mime;
    const ext = String(nom || '').split('.').pop().toLowerCase();
    return MIMES[ext] || 'application/octet-stream';
  }

  /* ---------------- Détection de l'environnement ---------------- */
  function plugin() {
    const C = window.Capacitor;
    return (C && C.Plugins && C.Plugins.Documents) || null;
  }
  function estNatif() {
    const C = window.Capacitor;
    return !!(C && typeof C.isNativePlatform === 'function' && C.isNativePlatform() && plugin());
  }

  /**
   * Vérifie une fois pour toutes que le greffon natif répond et mémorise ses
   * informations (version, version d'Android) — utile au diagnostic.
   */
  let infoNatif = null;
  async function verifier() {
    if (!estNatif()) return null;
    if (infoNatif) return infoNatif;
    try { infoNatif = await plugin().disponible(); }
    catch (e) { infoNatif = { natif: false, erreur: String(e && e.message ? e.message : e) }; }
    return infoNatif;
  }

  /* ---------------- Conversions ---------------- */
  function versBlob(donnees, mime) {
    if (donnees instanceof Blob) return donnees;
    return new Blob([donnees], { type: mime });
  }
  function versBase64(blob) {
    return new Promise((res, rej) => {
      const fr = new FileReader();
      fr.onload = () => {
        const r = String(fr.result || '');
        res(r.slice(r.indexOf(',') + 1));
      };
      fr.onerror = () => rej(fr.error || new Error('Lecture du fichier impossible'));
      fr.readAsDataURL(blob);
    });
  }

  /* ---------------- Navigateur : téléchargement ---------------- */
  function telechargerNavigateur(blob, nom) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = nom; a.rel = 'noopener';
    document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 4000);
  }

  /**
   * Impression navigateur : le document est écrit dans une iframe invisible
   * (pas de fenêtre surgissante bloquée, pas d'onglet vide) puis imprimé.
   */
  function imprimerHtmlNavigateur(html) {
    const cadre = document.createElement('iframe');
    cadre.title = 'Impression';
    cadre.setAttribute('aria-hidden', 'true');
    cadre.style.cssText = 'position:fixed;right:0;bottom:0;width:1px;height:1px;opacity:0;border:0;z-index:-1';
    document.body.appendChild(cadre);
    const d = cadre.contentDocument || cadre.contentWindow.document;
    d.open(); d.write(html); d.close();
    const lancer = () => {
      try { cadre.contentWindow.focus(); cadre.contentWindow.print(); }
      catch (e) { console.warn('[impression]', e); UI.toast('Impression impossible sur cet appareil. Utilisez le PDF.', 'erreur'); }
      setTimeout(() => cadre.remove(), 60000); // laisse le temps au dialogue d'impression
    };
    // On attend la fin du rendu (polices, tableaux) avant d'imprimer.
    setTimeout(lancer, 450);
  }

  /* ---------------- API publique ---------------- */

  /** Enregistre le document et, sur Android, propose les actions utiles. */
  async function proposer({ donnees, nom, mime, titre, html, message }) {
    const type = mimeDe(nom, mime);
    const blob = versBlob(donnees, type);
    if (!estNatif()) {
      telechargerNavigateur(blob, nom);
      UI.toast(message || `Document « ${nom} » téléchargé.`, 'succes', 5000);
      return { mode: 'navigateur', nom };
    }
    const P = plugin();
    try {
      await verifier();
      const b64 = await versBase64(blob);
      await P.preparer({ nom, mime: type, donnees: b64 });
      panneauNatif({ nom, mime: type, titre: titre || 'Document prêt', html });
      return { mode: 'android', nom };
    } catch (e) {
      UI.toast('Enregistrement du document impossible : ' + (e && e.message ? e.message : e), 'erreur', 6000);
      return { mode: 'erreur', nom, erreur: e };
    }
  }

  /** Panneau d'actions affiché dans l'application (Android uniquement). */
  function panneauNatif({ nom, mime, titre, html }) {
    const boutons = [];
    if (mime === 'application/pdf') {
      boutons.push(['ouvrir', '👁️ Ouvrir le document', 'btn-primaire']);
      boutons.push(['imprimer', '🖨️ Imprimer / PDF', '']);
    }
    if (html) boutons.push(['imprimerHtml', '🖨️ Imprimer', '']);
    boutons.push(['enregistrer', '⬇️ Téléchargements', '']);
    boutons.push(['partager', '📤 Partager', '']);
    const m = UI.modale({
      titre: U.esc(titre || 'Document prêt'),
      taille: 'etroite',
      corps: `
        <p class="aide" style="margin:0 0 12px">${U.esc(nom)}</p>
        <div style="display:grid;gap:8px">
          ${boutons.map(([cle, libelle, classe]) =>
        `<button type="button" class="btn ${classe}" data-doc="${cle}" style="width:100%">${libelle}</button>`).join('')}
          <button type="button" class="btn btn-discret" data-fermer style="width:100%">Fermer</button>
        </div>`,
      pied: ''
    });
    const P = plugin();
    const executer = async (cle, bouton) => {
      const libelle = bouton.textContent;
      bouton.disabled = true; bouton.textContent = '⏳ Traitement…';
      try {
        if (cle === 'ouvrir') await P.ouvrir({ nom, mime });
        else if (cle === 'imprimer') await P.imprimerPdf({ nom, titre: titre || nom });
        else if (cle === 'imprimerHtml') await P.imprimerHtml({ html, nom: titre || nom });
        else if (cle === 'partager') await P.partager({ nom, mime });
        else if (cle === 'enregistrer') {
          const r = await P.enregistrer({ nom, mime });
          UI.toast('Enregistré dans ' + ((r && r.chemin) || 'Téléchargements'), 'succes', 6000);
        }
      } catch (e) {
        UI.toast('Action impossible : ' + (e && e.message ? e.message : e), 'erreur', 6000);
      } finally {
        bouton.disabled = false; bouton.textContent = libelle;
      }
    };
    m.querySelectorAll('[data-doc]').forEach(b => {
      b.onclick = () => executer(b.dataset.doc, b);
    });
  }

  /** Enregistre un PDF jsPDF (bouton PDF, reçu, bon de dépense, rapport). */
  async function pdf(docPdf, nom, titre) {
    let blob;
    try { blob = docPdf.output('blob'); }
    catch (e) { blob = versBlob(docPdf.output('arraybuffer'), 'application/pdf'); }
    if (!blob || !blob.size) blob = versBlob(docPdf.output('arraybuffer'), 'application/pdf');
    return proposer({ donnees: blob, nom, mime: 'application/pdf', titre: titre || 'Document PDF', message: `PDF « ${nom} » téléchargé.` });
  }

  /** Enregistre un classeur Excel (SheetJS) — writeFile ne marche pas en WebView. */
  async function classeur(wb, nom, titre) {
    const octets = XLSX.write(wb, { type: 'array', bookType: 'xlsx', compression: true });
    return proposer({
      donnees: new Uint8Array(octets),
      nom,
      mime: MIMES.xlsx,
      titre: titre || 'Classeur Excel',
      message: `Classeur « ${nom} » téléchargé.`
    });
  }

  /** Impression d'une page A4 HTML (rapports, états, listes). */
  async function imprimerHtml(html, nom) {
    if (estNatif()) {
      // Android : dialogue d'impression du système directement (aucun détour).
      try {
        await plugin().imprimerHtml({ html, nom: nom || 'Rapport' });
        return { mode: 'android', impression: true };
      } catch (e) {
        UI.toast('Impression impossible : ' + (e && e.message ? e.message : e), 'erreur', 6000);
        return { mode: 'erreur', impression: false };
      }
    }
    imprimerHtmlNavigateur(html);
    return { mode: 'navigateur', impression: true };
  }

  /**
   * Partage d'un document (1.7.0) : feuille de partage Android quand elle est
   * disponible, partage natif du navigateur sinon (PWA / Windows), et à défaut
   * téléchargement simple — l'utilisateur obtient toujours son document.
   */
  async function partager(donnees, nom, mime, titre) {
    const type = mimeDe(nom, mime);
    const blob = versBlob(donnees, type);
    if (estNatif()) {
      try {
        await verifier();
        const b64 = await versBase64(blob);
        await plugin().preparer({ nom, mime: type, donnees: b64 });
        await plugin().partager({ nom, mime: type });
        return { mode: 'android', partage: true, nom };
      } catch (e) {
        UI.toast('Partage impossible : le document a été enregistré.', 'info', 5000);
      }
    }
    try {
      const fichier = (typeof File !== 'undefined') ? new File([blob], nom, { type }) : null;
      if (fichier && navigator.canShare && navigator.canShare({ files: [fichier] }) && navigator.share) {
        await navigator.share({ files: [fichier], title: titre || nom, text: titre || nom });
        return { mode: 'partage-navigateur', partage: true, nom };
      }
    } catch (e) {
      if (e && e.name === 'AbortError') return { mode: 'annule', partage: false, nom };
    }
    telechargerNavigateur(blob, nom);
    return { mode: 'navigateur', partage: false, nom };
  }

  /** Repli pour les fichiers déjà en mémoire (sauvegarde JSON, images…). */
  async function telecharger(donnees, nom, mime) {
    const type = mimeDe(nom, mime);
    const blob = versBlob(donnees, type);
    if (estNatif()) {
      const b64 = await versBase64(blob);
      const P = plugin();
      await P.preparer({ nom, mime: type, donnees: b64 });
      const r = await P.enregistrer({ nom, mime: type });
      UI.toast('Enregistré dans ' + ((r && r.chemin) || 'Téléchargements'), 'succes', 6000);
      return r;
    }
    telechargerNavigateur(blob, nom);
    return { chemin: 'Téléchargements/' + nom };
  }

  /**
   * Aperçu d'une image (pièce justificative) sans fenêtre surgissante :
   * la pièce s'affiche dans une modale, avec téléchargement / partage.
   */
  function dataUrlVersOctets(dataUrl) {
    const b64 = String(dataUrl).slice(String(dataUrl).indexOf(',') + 1);
    const binaire = atob(b64);
    const octets = new Uint8Array(binaire.length);
    for (let i = 0; i < binaire.length; i++) octets[i] = binaire.charCodeAt(i);
    return octets;
  }

  function apercuImage(dataUrl, nom) {
    if (!dataUrl) return UI.toast('Aucune pièce justificative enregistrée.', 'info');
    const mime = dataUrl.startsWith('data:application/pdf') ? 'application/pdf' : 'image/png';
    const contenu = mime === 'application/pdf'
      ? `<p class="aide">Pièce au format PDF.</p>`
      : `<img src="${dataUrl}" alt="${U.esc(nom || 'Pièce justificative')}" style="max-width:100%;max-height:62vh;display:block;margin:0 auto;border:1px solid #cfd8d2;border-radius:8px">`;
    const m = UI.modale({
      titre: U.esc(nom || 'Pièce justificative'),
      corps: contenu,
      pied: `<button type="button" class="btn" data-fermer>Fermer</button>
             <button type="button" class="btn btn-primaire" id="dl-piece">⬇️ Enregistrer</button>`
    });
    m.querySelectorAll('[data-fermer]').forEach(b => b.onclick = UI.fermerModale);
    const bt = m.querySelector('#dl-piece');
    if (bt) bt.onclick = () => {
      const nomF = `${U.slug(nom || 'piece')}_${U.todayISO()}.${mime === 'application/pdf' ? 'pdf' : 'png'}`;
      telecharger(dataUrlVersOctets(dataUrl), nomF, mime);
    };
  }

  return {
    estNatif, verifier, info: () => infoNatif, plugin, proposer, pdf, classeur, imprimerHtml, imprimerHtmlNavigateur,
    telecharger, partager, apercuImage, mimeDe, versBlob
  };
})();

if (typeof window !== 'undefined') window.Livraison = Livraison;
