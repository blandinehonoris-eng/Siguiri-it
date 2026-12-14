/* SIGUIRI IT ASSET MANAGER V2.0 — Historique des affectations.
   Utilise la session Firebase et les règles Firestore ; aucun stockage local de référence. */
(function(){
  const $ = s => document.querySelector(s);
  const esc = s => String(s ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const dateLabel = v => v ? new Intl.DateTimeFormat('fr-FR').format(new Date(v)) : '—';
  const canWrite = () => window.can ? window.can('write') : !window.cloud;
  let activeAsset = null;

  window.renderAssetLifecycle = async function(asset){
    activeAsset = asset;
    const host = $('#assetLifecyclePanel');
    if(!host) return;
    host.innerHTML = `<section class="panel lifecycle-panel"><div class="panel-head"><div><h3>Affectation & traçabilité</h3><p>Employé, service et historique des changements</p></div><span class="tag">V2.0</span></div>
      <form id="assignmentForm" class="form-grid">
        <label>Utilisateur<input name="user" value="${esc(asset.user||'')}" ${canWrite()?'':'disabled'}></label>
        <label>Matricule<input name="staffNumber" value="${esc(asset.staffNumber||'')}" ${canWrite()?'':'disabled'}></label>
        <label>Département<input name="department" value="${esc(asset.department||'')}" ${canWrite()?'':'disabled'}></label>
        <label>Localisation<input name="location" value="${esc(asset.location||'')}" ${canWrite()?'':'disabled'}></label>
        <label class="full">Motif du changement<input name="reason" maxlength="300" placeholder="Nouvelle affectation, mutation, retour de matériel…" ${canWrite()?'':'disabled'}></label>
        <div class="modal-actions full"><button class="primary" ${canWrite()?'':'disabled'}>Enregistrer l’affectation</button></div>
      </form><div class="lifecycle-history"><b>Historique des affectations</b><div id="assignmentHistoryRows"><small>Chargement…</small></div></div>
      <div class="lifecycle-print"><button type="button" class="secondary" id="printAssetCard">Imprimer la fiche équipement</button></div></section>`;
    const form = $('#assignmentForm');
    form.onsubmit = async e => {
      e.preventDefault();
      if(!canWrite()) return;
      const f = e.target.elements;
      const next = {user:f.user.value.trim(),staffNumber:f.staffNumber.value.trim(),department:f.department.value.trim(),location:f.location.value.trim()};
      const prev = {user:asset.user||'',staffNumber:asset.staffNumber||'',department:asset.department||'',location:asset.location||''};
      if(JSON.stringify(next)===JSON.stringify(prev)){alert('Aucun changement détecté.');return;}
      const event = {assetId:String(asset.id),assetLabel:asset.computerName||asset.identifier||'',action:'assignment',from:prev,to:next,reason:f.reason.value.trim(),authorUid:window.auth?.currentUser?.uid||'',createdAt:window.firebase?.firestore?.FieldValue?.serverTimestamp?.()||new Date().toISOString()};
      const btn=form.querySelector('button[type="submit"],button:not([type])'); if(btn){btn.disabled=true;btn.textContent='Enregistrement…'}
      try{
        if(window.cloud && window.db){
          const batch=window.db.batch();
          batch.update(window.db.collection('assets').doc(asset.id),next);
          batch.set(window.db.collection('assetHistory').doc(),event);
          await batch.commit();
        }else{
          Object.assign(asset,next);
          const i=window.assets.findIndex(x=>x.id===asset.id); if(i>=0) Object.assign(window.assets[i],next);
          const key='siguiri_asset_history_preview_v2';
          const rows=JSON.parse(localStorage.getItem(key)||'[]'); rows.unshift({...event,createdAt:new Date().toISOString()}); localStorage.setItem(key,JSON.stringify(rows));
          window.renderAll?.();
        }
        Object.assign(asset,next);
        alert('Affectation enregistrée et historisée.');
        window.renderAssetLifecycle(asset);
      }catch(err){alert('Enregistrement impossible : '+err.message)}
      finally{if(btn){btn.disabled=false;btn.textContent='Enregistrer l’affectation'}}
    };
    $('#printAssetCard').onclick=()=>printCard(asset);
    await loadHistory(asset);
  };

  async function loadHistory(asset){
    const out=$('#assignmentHistoryRows'); if(!out)return;
    try{
      let rows=[];
      if(window.cloud && window.db){
        const snap=await window.db.collection('assetHistory').where('assetId','==',String(asset.id)).get();
        rows=snap.docs.map(d=>d.data()).sort((a,b)=>String(b.createdAt?.toDate?.()||b.createdAt||'').localeCompare(String(a.createdAt?.toDate?.()||a.createdAt||'')));
      }else{
        rows=JSON.parse(localStorage.getItem('siguiri_asset_history_preview_v2')||'[]').filter(x=>x.assetId===String(asset.id));
      }
      if(!$('#assignmentHistoryRows'))return;
      out.innerHTML=rows.length?rows.map(x=>`<article class="assignment-event"><b>${dateLabel(x.createdAt?.toDate?.()||x.createdAt)}</b><small>${esc(x.reason||'Changement d’affectation')}</small><div><span>${esc(x.from?.user||'Non affecté')} → ${esc(x.to?.user||'Non affecté')}</span><small>${esc(x.to?.department||'Service non précisé')} · ${esc(x.to?.location||'Lieu non précisé')}</small></div></article>`).join(''):'<small>Aucun changement d’affectation enregistré.</small>';
    }catch(err){out.innerHTML='<small>Historique indisponible : vérifiez les droits Firestore.</small>';console.warn(err)}
  }

  function printCard(a){
    const rows=[['Identifiant',a.identifier],['Type',a.equipmentType],['Nom / hostname',a.computerName],['Fabricant',a.manufacturer],['Modèle',a.model],['N° série',a.serviceTag],['Utilisateur',a.user],['Matricule',a.staffNumber],['Département',a.department],['Localisation',a.location],['Statut',a.status],['Fin de garantie',a.warrantyEnd]].filter(x=>x[1]);
    const w=window.open('','_blank','width=850,height=700');
    if(!w){alert('Autorisez les fenêtres contextuelles pour imprimer la fiche.');return;}
    w.document.write(`<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Fiche équipement</title><style>body{font:14px Arial;padding:32px;color:#172b4d}header{border-bottom:4px solid #1769aa;padding-bottom:16px;margin-bottom:22px}h1{font-size:22px;margin:0}small{color:#64748b}.grid{display:grid;grid-template-columns:1fr 1fr;gap:12px}.item{padding:12px;border:1px solid #dbe4ef;border-radius:8px}.item small{display:block;margin-bottom:5px}.item b{font-size:15px}.foot{margin-top:30px;color:#64748b;border-top:1px solid #dbe4ef;padding-top:12px}@media print{button{display:none}}</style></head><body><header><h1>SIGUIRI IT ASSET MANAGER</h1><small>Fiche d’inventaire · Siguiri, Guinée</small></header><h2>${esc(a.computerName||a.identifier||'Équipement')}</h2><div class="grid">${rows.map(x=>`<div class="item"><small>${esc(x[0])}</small><b>${esc(x[1])}</b></div>`).join('')}</div><div class="foot">Document généré le ${new Date().toLocaleString('fr-FR')}</div><script>window.onload=()=>window.print()</script></body></html>`);
    w.document.close();
  }
})();