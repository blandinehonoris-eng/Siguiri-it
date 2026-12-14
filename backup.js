/* SIGUIRI IT ASSET MANAGER — Sauvegarde et restauration (V1.8)
   Export JSON complet (équipements + tickets, + rôles pour un administrateur connecté).
   Restauration : administrateur connecté à Firebase uniquement ; équipements et tickets seulement
   (les rôles ne sont jamais restaurés depuis un fichier : évite toute élévation de privilèges). */
(function () {
  const FORMAT = 'siguiri-it-asset-manager-backup';
  const ID_OK = /^[A-Za-z0-9_-]{1,64}$/;
  const MAX_DOCS = 20000;
  const status = msg => { const el = $('#bkStatus'); if (el) el.textContent = msg; };

  // Timestamps Firestore -> chaînes ISO (le JSON ne sait pas les représenter)
  const plain = v => {
    if (v && typeof v.toDate === 'function') return v.toDate().toISOString();
    if (Array.isArray(v)) return v.map(plain);
    if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, plain(x)]));
    return v;
  };

  async function collect() {
    if (cloud && db) {
      const data = {};
      for (const col of ['assets', 'maintenance', 'users', 'softwareLicenses', 'assetHistory']) {
        const snap = await db.collection(col).get();
        data[col] = snap.docs.map(d => ({ id: d.id, ...plain(d.data()) }));
      }
      return { mode: 'cloud', data };
    }
    return { mode: 'preview', data: { assets: assets.map(plain), replacements: replacementList.map(plain), maintenance: window.MT ? window.MT.tickets().map(plain) : [], softwareLicenses: JSON.parse(localStorage.getItem('siguiri_software_licenses_v2')||'[]'), assetHistory: JSON.parse(localStorage.getItem('siguiri_asset_history_preview_v2')||'[]') } };
  }

  async function exportBackup() {
    if (!window.can('admin')) return;
    const btn = $('#bkExport');
    btn.disabled = true;
    status('Préparation de la sauvegarde…');
    try {
      const { mode, data } = await collect();
      const counts = Object.fromEntries(Object.entries(data).map(([k, v]) => [k, v.length]));
      const file = { format: FORMAT, version: 1, mode, exportedAt: new Date().toISOString(), counts, data };
      const a = document.createElement('a');
      const u = URL.createObjectURL(new Blob([JSON.stringify(file, null, 1)], { type: 'application/json' }));
      a.href = u;
      a.download = `sauvegarde_siguiri_${file.exportedAt.slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(u);
      status(`Sauvegarde téléchargée : ${Object.entries(counts).map(([k, v]) => `${v} ${k}`).join(', ')}.`);
    } catch (err) {
      console.warn(err);
      status('Sauvegarde impossible : ' + err.message);
    } finally { btn.disabled = false; }
  }

  function validate(file) {
    if (!file || file.format !== FORMAT || file.version !== 1 || !file.data) throw new Error('Ce fichier n’est pas une sauvegarde Siguiri IT Asset Manager.');
    if (file.mode !== 'cloud') throw new Error('Cette sauvegarde provient du mode aperçu (sans identifiants) : elle ne peut pas être restaurée dans le cloud.');
    const out = {};
    let total = 0;
    for (const col of ['assets', 'maintenance', 'softwareLicenses']) {
      const list = file.data[col] ?? (col === 'softwareLicenses' ? [] : null);
      if (!Array.isArray(list)) throw new Error(`Section « ${col} » absente ou invalide.`);
      list.forEach(d => { if (!d || typeof d !== 'object' || !ID_OK.test(String(d.id))) throw new Error(`Identifiant invalide dans « ${col} ».`); });
      out[col] = list;
      total += list.length;
    }
    if (total > MAX_DOCS) throw new Error(`Trop de documents (${total}, maximum ${MAX_DOCS}).`);
    return out;
  }

  async function restore(file) {
    if (!(cloud && db) || !window.can('admin')) return;
    let parsed;
    try { parsed = validate(JSON.parse(await file.text())); } catch (err) { status('Restauration refusée : ' + err.message); alert('Restauration refusée : ' + err.message); return; }
    const total = parsed.assets.length + parsed.maintenance.length + parsed.softwareLicenses.length;
    if (!confirm(`Restaurer ${parsed.assets.length} équipement(s), ${parsed.maintenance.length} ticket(s) et ${parsed.softwareLicenses.length} licence(s) ?\n\nLes documents existants portant le même identifiant seront mis à jour avec le contenu du fichier. Les autres documents ne sont pas supprimés.\nLes rôles utilisateurs ne sont pas restaurés.`)) return;
    const items = [
      ...parsed.assets.map(d => ['assets', d]),
      ...parsed.maintenance.map(d => ['maintenance', d]),
      ...parsed.softwareLicenses.map(d => ['softwareLicenses', d])
    ];
    let done = 0;
    try {
      for (let i = 0; i < items.length; i += 15) {   // 15 : limite d'accès des règles pour un lot
        const batch = db.batch();
        items.slice(i, i + 15).forEach(([col, d]) => {
          const { id, ...rest } = d;
          batch.set(db.collection(col).doc(String(id)), rest, { merge: true });
        });
        await batch.commit();
        done = Math.min(items.length, i + 15);
        status(`Restauration… ${done} / ${total}`);
      }
      status(`Restauration terminée : ${total} document(s).`);
      alert(`Restauration terminée : ${total} document(s).`);
    } catch (err) {
      console.warn(err);
      status(`Restauration interrompue après ${done} / ${total} document(s) : ${err.message}`);
      alert(`Restauration interrompue après ${done} / ${total} document(s) : ${err.message}`);
    }
  }

  function init() {
    if (!$('#backupPanel')) return;
    $('#bkExport').onclick = exportBackup;
    $('#bkRestoreWrap').classList.toggle('hidden', !cloud);
    $('#bkFile').onchange = async e => { const f = e.target.files[0]; e.target.value = ''; if (f) await restore(f); };
  }
  init();
})();
