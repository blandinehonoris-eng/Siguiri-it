/* SIGUIRI IT ASSET MANAGER V2.0 — Registre des logiciels et licences. */
(function(){
  const $=s=>document.querySelector(s);
  const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const key='siguiri_software_licenses_v2';
  let rows=[],unsub=null;
  const canWrite=()=>window.can?window.can('write'):!window.cloud;
  const fmt=d=>d?new Intl.DateTimeFormat('fr-FR').format(new Date(d)):'—';
  const expired=x=>x.expiryDate&&x.expiryDate<new Date().toISOString().slice(0,10);
  function render(){
    const body=$('#licenseRows');if(!body)return;
    $('#licenseCount').textContent=`${rows.length} licence(s)`;
    body.innerHTML=rows.length?rows.map(x=>`<tr><td><b>${esc(x.software)}</b><br><small>${esc(x.publisher||'')}</small></td><td>${esc(x.version||'—')}</td><td>${Number(x.usedSeats||0)} / ${Number(x.seats||0)}</td><td>${fmt(x.expiryDate)}</td><td>${esc(x.assignedTo||'—')}</td><td><span class="status ${expired(x)?'warn':''}">${expired(x)?'À renouveler':(x.expiryDate?'Valide':'Sans échéance')}</span></td><td>${window.can?.('admin')?`<button class="text-btn" data-license-delete="${esc(x.id)}">Supprimer</button>`:''}</td></tr>`).join(''):'<tr><td colspan="7" style="text-align:center;padding:24px">Aucune licence enregistrée.</td></tr>';
  }
  window.renderLicenses=render;
  function loadLocal(){try{rows=JSON.parse(localStorage.getItem(key)||'[]')}catch{rows=[]}render()}
  function subscribe(){
    if(unsub){unsub();unsub=null}
    if(window.cloud&&window.db&&window.auth?.currentUser){
      unsub=window.db.collection('softwareLicenses').onSnapshot(s=>{rows=s.docs.map(d=>({...d.data(),id:d.id}));render()},e=>{console.warn(e);alert('Lecture des licences impossible : '+e.message)});
    }else loadLocal();
  }
  const form=$('#licenseForm');
  form?.addEventListener('submit',async e=>{
    e.preventDefault();if(!canWrite())return;
    const f=e.target.elements;
    const item={software:f.software.value.trim(),publisher:f.publisher.value.trim(),version:f.version.value.trim(),seats:Number(f.seats.value),usedSeats:Number(f.usedSeats.value),expiryDate:f.expiryDate.value,assignedTo:f.assignedTo.value.trim(),purchaseRef:f.purchaseRef.value.trim(),notes:f.notes.value.trim(),updatedAt:new Date().toISOString()};
    if(!item.software||!Number.isInteger(item.seats)||item.seats<1||!Number.isInteger(item.usedSeats)||item.usedSeats<0||item.usedSeats>item.seats){alert('Vérifiez le nom du logiciel et le nombre de licences utilisées.');return}
    try{
      if(window.cloud&&window.db){await window.db.collection('softwareLicenses').add({...item,createdAt:window.firebase.firestore.FieldValue.serverTimestamp(),updatedAt:window.firebase.firestore.FieldValue.serverTimestamp()})}
      else{item.id='local-'+Date.now();rows.unshift(item);localStorage.setItem(key,JSON.stringify(rows));render()}
      form.reset();form.elements.seats.value='1';form.elements.usedSeats.value='0';
    }catch(err){alert('Enregistrement impossible : '+err.message)}
  });
  document.addEventListener('click',async e=>{
    const b=e.target.closest('[data-license-delete]');if(!b||!canWrite())return;
    if(!window.can?.('admin')){alert('Seul un administrateur peut supprimer une licence.');return}
    if(!confirm('Supprimer cette entrée du registre ?'))return;
    try{if(window.cloud&&window.db)await window.db.collection('softwareLicenses').doc(b.dataset.licenseDelete).delete();else{rows=rows.filter(x=>x.id!==b.dataset.licenseDelete);localStorage.setItem(key,JSON.stringify(rows));render()}}
    catch(err){alert('Suppression impossible : '+err.message)}
  });
  if(window.auth)window.auth.onAuthStateChanged(subscribe);else subscribe();
})();