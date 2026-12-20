/* Utilitaires génériques : formatage, dates, identifiants, fichiers. */

const U = {
  /* ---------- Montants (FCFA, sans décimale) ---------- */
  fcfa(n) {
    const v = Math.round(Number(n) || 0);
    return v.toLocaleString('fr-FR').replace(/\u202f|\u00a0/g, ' ') + ' F';
  },
  fcfaLong(n) {
    const v = Math.round(Number(n) || 0);
    return v.toLocaleString('fr-FR').replace(/\u202f|\u00a0/g, ' ') + ' FCFA';
  },
  nombre(n) {
    return (Number(n) || 0).toLocaleString('fr-FR').replace(/\u202f|\u00a0/g, ' ');
  },
  /** Convertit une saisie utilisateur ("1 500", "1500 F", "1.500") en entier. */
  toMontant(v) {
    if (typeof v === 'number') return Math.round(v);
    if (v === null || v === undefined) return 0;
    const s = String(v).replace(/[^\d,-]/g, '').replace(',', '.');
    const n = parseFloat(s);
    return isNaN(n) ? 0 : Math.round(n);
  },

  /* ---------- Dates (affichage JJ/MM/AAAA, stockage AAAA-MM-JJ) ---------- */
  todayISO() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  },
  nowISO() { return new Date().toISOString(); },
  fmtDate(iso) {
    if (!iso) return '—';
    const p = String(iso).slice(0, 10).split('-');
    if (p.length !== 3) return String(iso);
    return `${p[2]}/${p[1]}/${p[0]}`;
  },
  fmtDateHeure(iso) {
    if (!iso) return '—';
    const d = new Date(iso);
    if (isNaN(d)) return String(iso);
    return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()} à ` +
      `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  },
  isoToFr(iso) { return U.fmtDate(iso); },
  frToISO(fr) {
    const m = String(fr).match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    if (!m) return U.todayISO();
    return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  },
  annee(mois) {
    if (!mois) return '';
    const [a, m] = String(mois).split('-');
    return `${['', 'Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin', 'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre'][Number(m)]} ${a}`;
  },
  moisCourt(mois) {
    const [a, m] = String(mois).split('-');
    return `${['', 'Jan', 'Fév', 'Mar', 'Avr', 'Mai', 'Juin', 'Juil', 'Août', 'Sep', 'Oct', 'Nov', 'Déc'][Number(m)]} ${a.slice(2)}`;
  },
  /** Lundi de la semaine (ISO). */
  debutSemaine(iso) {
    const d = new Date(iso + 'T00:00:00');
    const jour = (d.getDay() + 6) % 7;
    d.setDate(d.getDate() - jour);
    return d.toISOString().slice(0, 10);
  },
  finSemaine(iso) {
    const d = new Date(U.debutSemaine(iso) + 'T00:00:00');
    d.setDate(d.getDate() + 6);
    return d.toISOString().slice(0, 10);
  },
  addDays(iso, n) {
    const d = new Date(iso + 'T00:00:00');
    d.setDate(d.getDate() + n);
    return d.toISOString().slice(0, 10);
  },
  debutMois(iso) { return String(iso).slice(0, 7) + '-01'; },
  finMois(iso) {
    const [a, m] = String(iso).slice(0, 7).split('-').map(Number);
    return `${a}-${String(m).padStart(2, '0')}-${new Date(a, m, 0).getDate()}`;
  },

  /* ---------- Divers ---------- */
  uid(prefix = 'id') {
    return `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
  },
  seq(n, taille = 4) { return String(n).padStart(taille, '0'); },
  slug(s) {
    return String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-|-$/g, '').toLowerCase();
  },
  esc(s) {
    return String(s === null || s === undefined ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  },
  trierParDateDesc(a, b) {
    // Dates comparées sous forme AAAA-MM-JJ (formats mélangés tolérés : les
    // pièces datées en JJ/MM/AAAA ne se retrouvent plus en fin de liste).
    const iso = (x) => (typeof Calc !== 'undefined' && Calc.dateISO ? Calc.dateISO(x) : String(x || '').slice(0, 10));
    const cmp = iso(b.date).localeCompare(iso(a.date));
    if (cmp !== 0) return cmp;
    return String(b.creeLe || '').localeCompare(String(a.creeLe || ''));
  },
  async sha256(txt) {
    if (typeof crypto !== 'undefined' && crypto.subtle) {
      const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(txt));
      return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
    }
    // Repli (contextes non sécurisés type file://) — FNV-1a élargi
    let h1 = 0x811c9dc5, h2 = 0x01000193;
    for (let i = 0; i < txt.length; i++) {
      h1 ^= txt.charCodeAt(i); h1 = Math.imul(h1, 16777619) >>> 0;
      h2 = (Math.imul(h2 ^ txt.charCodeAt(i), 2246822519) >>> 0);
    }
    return 'fnv' + h1.toString(16).padStart(8, '0') + h2.toString(16).padStart(8, '0');
  },
  randomSel() {
    const a = new Uint8Array(16);
    (crypto.getRandomValues ? crypto.getRandomValues(a) : a.forEach((_, i) => a[i] = Math.floor(Math.random() * 256)));
    return Array.from(a).map(b => b.toString(16).padStart(2, '0')).join('');
  },
  telecharger(nom, contenu, type = 'application/octet-stream') {
    const blob = contenu instanceof Blob ? contenu : new Blob([contenu], { type });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = nom;
    document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 1500);
  },
  lireFichier(file, mode = 'text') {
    return new Promise((res, rej) => {
      const fr = new FileReader();
      fr.onload = () => res(fr.result);
      fr.onerror = () => rej(fr.error);
      if (mode === 'dataurl') fr.readAsDataURL(file); else fr.readAsText(file, 'utf-8');
    });
  },
  tailleLisible(octets) {
    if (octets < 1024) return octets + ' o';
    if (octets < 1048576) return (octets / 1024).toFixed(1) + ' Ko';
    return (octets / 1048576).toFixed(1) + ' Mo';
  },
  pluriel(n, mot, plur) { return `${n} ${n > 1 ? (plur || mot + 's') : mot}`; },
  /** Somme sécurisée */
  somme(arr, f = (x) => x) { return arr.reduce((s, x) => s + (Number(f(x)) || 0), 0); }
};

if (typeof module !== 'undefined' && module.exports) { module.exports = U; }

/* Export global (accès depuis la console, les tests et les documents) */
if (typeof window !== 'undefined') {
  window.U = U;
}
