/* =========================================================================
   EN-TÊTE OFFICIEL DES DOCUMENTS
   -------------------------------------------------------------------------
   Personnalise tous les documents générés (reçus, bons de dépense, rapports,
   impressions A4) :
        [ drapeau du Sénégal ]   RÉPUBLIQUE DU SÉNÉGAL          [ emblème ]
                                 Ministère de l'Éducation
                                 nationale
                                 NOM DE L'ÉCOLE (gros, gras)
                                 Code · Inspection · Commune · Région
   Les deux images sont celles fournies par l'utilisateur :
        www/img/drapeau-senegal.png   (drapeau, à gauche)
        www/img/logo-ministere.png    (emblème du Ministère, à droite)
   Elles sont chargées une seule fois puis converties en données base64 afin
   d'être incorporées dans les PDF (jsPDF) et dans les pages d'impression,
   y compris hors ligne et dans l'application Android (où les chemins relatifs
   ne sont pas accessibles depuis l'aperçu d'impression).
   ========================================================================= */
const Entete = (function () {
  const FICHIERS = {
    drapeau: 'img/drapeau-senegal.png',
    logo: 'img/logo-ministere.png'
  };
  const cache = { drapeau: '', logo: '', charge: false };
  let promesse = null;

  const pret = () => !!(cache.drapeau && cache.logo);
  const images = () => cache;

  /** Injection directe (tests, ou images déjà connues). */
  function installer(obj) {
    Object.assign(cache, obj || {});
    cache.charge = pret();
    return cache;
  }

  /** Convertit un fichier image local en data URL (base64). */
  function versDataUrl(url) {
    return new Promise((res, rej) => {
      const terminer = (blob) => {
        const fr = new FileReader();
        fr.onload = () => res(String(fr.result || ''));
        fr.onerror = () => rej(fr.error || new Error('lecture image impossible'));
        fr.readAsDataURL(blob);
      };
      if (typeof fetch === 'function') {
        fetch(url).then(r => (r.ok ? r.blob() : Promise.reject(new Error(r.status))))
          .then(terminer).catch(rej);
      } else if (typeof XMLHttpRequest !== 'undefined') {
        const x = new XMLHttpRequest();
        x.open('GET', url, true);
        x.responseType = 'blob';
        x.onload = () => (x.status === 200 ? terminer(x.response) : rej(new Error(x.status)));
        x.onerror = () => rej(new Error('réseau indisponible'));
        x.send();
      } else {
        rej(new Error('chargement d’image non pris en charge'));
      }
    });
  }

  /** Charge les deux images (une seule fois). Ne bloque jamais l'application. */
  function charger() {
    if (pret()) return Promise.resolve(cache);
    if (promesse) return promesse;
    promesse = Promise.all([versDataUrl(FICHIERS.drapeau), versDataUrl(FICHIERS.logo)])
      .then(([drapeau, logo]) => installer({ drapeau, logo }))
      .catch((e) => {
        console.warn('[Entete] images non chargées :', e && e.message ? e.message : e);
        promesse = null;
        return cache;
      });
    return promesse;
  }

  /* ---------------- Bloc HTML (impressions A4) ---------------- */
  /**
   * Renvoie le bandeau d'en-tête A4 : drapeau à gauche, emblème à droite,
   * informations centrées avec le nom de l'école en gros et en gras.
   * Les images sont incorporées en base64 pour rester visibles à l'impression
   * (iframe du navigateur comme service d'impression Android).
   */
  function blocHtml({ etablissement = {}, largeurImage = 88, tailleNom = 15 } = {}) {
    const e = etablissement || {};
    const img = images();
    const infos = [
      e.code ? `Code : ${e.code}` : '',
      e.inspection ? `Inspection : ${e.inspection}` : '',
      [e.commune, e.departement, e.region].filter(Boolean).join(' / '),
      e.telephone ? `Tél. : ${e.telephone}` : ''
    ].filter(Boolean).join(' · ');
    const src = (data) => (data ? `<img src="${data}" alt="">` : '<span class="vide"></span>');
    return `
      <table class="tete-officielle" role="presentation">
        <tr>
          <td class="cote">${src(img.drapeau)}</td>
          <td class="centre">
            <div class="rep">RÉPUBLIQUE DU SÉNÉGAL</div>
            <div class="min">Ministère de l’Éducation nationale</div>
            <div class="eco">${U.esc(String(e.nom || 'École').toUpperCase())}</div>
            <div class="inf">${U.esc(infos)}</div>
          </td>
          <td class="cote">${src(img.logo)}</td>
        </tr>
      </table>`.replace(/largeurImage/g, String(largeurImage)).replace(/tailleNom/g, String(tailleNom));
  }

  /** Feuille de style du bandeau (à insérer dans la page d'impression). */
  const STYLE = `
    .tete-officielle { width:100%; border-collapse: collapse; margin: 0 0 6px; }
    .tete-officielle td { border: 0; padding: 0; vertical-align: middle; }
    .tete-officielle td.cote { width: 26mm; text-align: center; }
    .tete-officielle td.cote img { width: 24mm; max-height: 17mm; object-fit: contain; }
    .tete-officielle td.centre { text-align: center; }
    .tete-officielle .rep { font-size: 8.4pt; letter-spacing: .07em; color:#0b6b3a; font-weight: 800; }
    .tete-officielle .min { font-size: 7.6pt; color:#5c6b63; margin-top: 1px; }
    .tete-officielle .eco { font-size: 15pt; font-weight: 900; color:#14231b; margin: 4px 0 2px; line-height: 1.15; letter-spacing: .01em; }
    .tete-officielle .inf { font-size: 7.6pt; color:#5c6b63; }
  `;

  return { FICHIERS, charger, pret, images, installer, blocHtml, STYLE, versDataUrl };
})();

if (typeof window !== 'undefined') window.Entete = Entete;
