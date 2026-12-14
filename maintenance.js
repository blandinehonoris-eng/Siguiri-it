/* SIGUIRI IT ASSET MANAGER — Module Maintenance (V1.5)
   Chargé après app.js : réutilise $, $$, esc, assets, db, cloud, auth, renderAll, download. */
(function () {
  const NATURES = {
    preventive: 'Préventive',
    corrective: 'Corrective',
    evolutive: 'Évolutive',
    installation: 'Installation / configuration',
    remplacement: 'Remplacement',
    retrait: 'Retrait / désaffectation'
  };
  const DOMAINS = {
    materiel: 'Matériel',
    os: 'Système d’exploitation',
    logiciel: 'Logiciel / licence',
    reseau: 'Réseau / connectivité',
    securite: 'Sécurité',
    peripheriques: 'Périphériques'
  };
  const PRIORITIES = { basse: 'Basse', normale: 'Normale', haute: 'Haute', critique: 'Critique' };
  const STATUSES = {
    ouvert: 'Ouvert',
    en_cours: 'En cours',
    attente_piece: 'En attente de pièce',
    termine: 'Terminé',
    annule: 'Annulé'
  };
  const RECUR = { 0: 'Aucune', 1: 'Mensuelle', 3: 'Trimestrielle', 6: 'Semestrielle', 12: 'Annuelle' };
  const CLOSED = ['termine', 'annule'];
  const canWrite = () => (window.can ? window.can('write') : true);
  const canDelete = () => (window.can ? window.can('delete') : true);
  const LS_KEY = 'siguiri_maintenance_v1';

  let tickets = [];
  let editingId = null;
  let unsubscribe = null;

  const isOpen = t => !CLOSED.includes(t.status);
  const today = () => new Date().toISOString().slice(0, 10);
  const isOverdue = t => isOpen(t) && t.dueDate && t.dueDate < today();
  const assetKey = a => a.id || a.serviceTag || a.computerName || '';
  const ref = t => 'MT-' + String(t.id || '').slice(-5).toUpperCase();
  const pad = n => String(n).padStart(2, '0');
  function addMonths(iso, n) {
    const [y, mo, d] = iso.split('-').map(Number);
    const last = new Date(y, mo - 1 + n + 1, 0);
    const day = Math.min(d, last.getDate());
    return `${last.getFullYear()}-${pad(last.getMonth() + 1)}-${pad(day)}`;
  }
  const newId = () => (cloud && db ? db.collection('maintenance').doc().id : Date.now().toString(36) + Math.random().toString(36).slice(2, 7));
  const fmtDate = s => (s ? new Intl.DateTimeFormat('fr-FR').format(new Date(s)) : '—');
  const opts = (map, withAll) =>
    (withAll ? `<option value="">${withAll}</option>` : '') +
    Object.entries(map).map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join('');

  function matchesAsset(t, a) {
    if (t.assetKey && t.assetKey === assetKey(a)) return true;
    const name = (a.computerName || '').toLowerCase();
    return !!name && (t.assetLabel || '').toLowerCase() === name;
  }

  /* Exposés pour app.js */
  window.hasOpenTicket = a => tickets.some(t => isOpen(t) && matchesAsset(t, a));

  window.assetHistoryHTML = a => {
    const list = tickets.filter(t => matchesAsset(t, a)).sort((x, y) => (y.openedAt || '').localeCompare(x.openedAt || ''));
    const rows = list.length
      ? list.map(t => `<div class="mt-hist"><b>${esc(ref(t))} · ${esc(NATURES[t.nature] || t.nature)}</b><span>${esc(STATUSES[t.status] || t.status)} · ${fmtDate(t.openedAt)}</span><small>${esc(t.description)}</small></div>`).join('')
      : '<small>Aucune intervention enregistrée.</small>';
    return `<div class="mt-history" style="grid-column:1/-1"><small>Historique de maintenance</small>${rows}<button type="button" class="secondary" data-new-ticket="${esc(a.computerName || a.serviceTag || '')}">+ Nouveau ticket pour cet équipement</button></div>`;
  };

  /* Persistance */
  function loadLocal() {
    try { tickets = JSON.parse(localStorage.getItem(LS_KEY) || '[]'); } catch (e) { tickets = []; }
  }
  function saveLocal() {
    try { localStorage.setItem(LS_KEY, JSON.stringify(tickets)); } catch (e) { console.warn(e); }
  }
  function audit(action, t) {
    if (!cloud || !db) return;
    db.collection('auditLogs').add({
      action,
      ticketId: t.id,
      assetId: t.assetKey || '',
      authorUid: auth?.currentUser?.uid || '',
      at: firebase.firestore.FieldValue.serverTimestamp(),
      summary: `${ref(t)} · ${NATURES[t.nature] || t.nature} · ${STATUSES[t.status] || t.status}`
    }).catch(e => console.warn(e));
  }
  function persist(list, action) {
    if (cloud && db) {
      const b = db.batch();
      list.forEach(t => b.set(db.collection('maintenance').doc(t.id), t));
      b.commit().catch(e => { console.warn(e); alert('Enregistrement cloud impossible : ' + e.message); });
      audit(action, list[0]);
      if (list[1]) audit('ticket_cree_recurrent', list[1]);
    } else {
      list.forEach(t => {
        const i = tickets.findIndex(x => x.id === t.id);
        if (i >= 0) tickets[i] = t; else tickets.unshift(t);
      });
      saveLocal();
      renderAll();
    }
  }
  function remove(id) {
    if (!canDelete()) return;
    if (cloud && db) {
      db.collection('maintenance').doc(id).delete().catch(e => alert('Suppression impossible : ' + e.message));
      audit('ticket_supprime', { id, nature: '', status: '' });
    } else {
      tickets = tickets.filter(t => t.id !== id);
      saveLocal();
      renderAll();
    }
  }

  /* Affichage */
  const prioClass = p => (p === 'critique' ? 'crit' : p === 'haute' ? 'warn' : 'neutral');
  const statusClass = s => (s === 'termine' ? '' : s === 'annule' ? 'neutral' : s === 'attente_piece' ? 'warn' : 'info');

  function filteredTickets() {
    const q = ($('#mtSearch').value || '').toLowerCase();
    const n = $('#mtNature').value, s = $('#mtStatus').value, p = $('#mtPriority').value, du = $('#mtDue').value;
    const soon = new Date(Date.now() + 30 * 864e5).toISOString().slice(0, 10);
    return tickets
      .filter(t =>
        (!q || [t.assetLabel, t.description, t.technician, t.diagnostic, t.parts, ref(t)].join(' ').toLowerCase().includes(q)) &&
        (!n || t.nature === n) && (!s || t.status === s) && (!p || t.priority === p) &&
        (!du || (du === 'late' ? isOverdue(t) : isOpen(t) && t.dueDate && t.dueDate >= today() && t.dueDate <= soon)))
      .sort((a, b) => (b.openedAt || '').localeCompare(a.openedAt || ''));
  }

  function renderMaintenance() {
    if (!$('#mtRows')) return;
    const open = tickets.filter(isOpen);
    $('#mtKpiOpen').textContent = open.length.toLocaleString('fr-FR');
    $('#mtKpiCrit').textContent = open.filter(t => t.priority === 'critique').length.toLocaleString('fr-FR');
    $('#mtKpiLate').textContent = open.filter(isOverdue).length.toLocaleString('fr-FR');
    $('#mtKpiDone').textContent = tickets.filter(t => t.status === 'termine').length.toLocaleString('fr-FR');
    const list = filteredTickets();
    $('#mtCount').textContent = tickets.length
      ? `${list.length} ticket(s) affiché(s) sur ${tickets.length}`
      : 'Aucun ticket enregistré';
    $('#mtRows').innerHTML = list.length
      ? list.map(t => `<tr>
          <td><b>${esc(ref(t))}</b><br>${fmtDate(t.openedAt)}</td>
          <td><b>${esc(t.assetLabel || '—')}</b></td>
          <td>${esc(NATURES[t.nature] || t.nature)}<br><small>${esc(DOMAINS[t.domain] || '')}${t.recurrenceMonths > 0 ? ' · ↻ ' + esc(RECUR[t.recurrenceMonths] || t.recurrenceMonths + ' mois') : ''}${t.dueDate && isOpen(t) ? ' · éch. ' + fmtDate(t.dueDate) : ''}</small></td>
          <td><span class="status ${prioClass(t.priority)}">${esc(PRIORITIES[t.priority] || t.priority)}</span></td>
          <td><span class="status ${statusClass(t.status)}">${esc(STATUSES[t.status] || t.status)}</span>${isOverdue(t) ? '<br><span class="status crit">En retard</span>' : ''}</td>
          <td>${esc(t.technician || '—')}</td>
          <td><button class="text-btn" data-ticket="${esc(t.id)}">Ouvrir</button></td></tr>`).join('')
      : '<tr><td colspan="7" style="text-align:center;padding:26px;color:#8091a4">Aucun ticket à afficher.</td></tr>';
    window.afterMaintenanceRender?.();
  }
  window.renderMaintenance = renderMaintenance;
  window.MT = {
    tickets: () => tickets, NATURES, DOMAINS, STATUSES, PRIORITIES, RECUR,
    isOpen, isOverdue, ref, fmtDate, today
  };

  /* Formulaire */
  function fillAssetList() {
    $('#mtAssetList').innerHTML = assets.slice(0, 2000)
      .filter(a => a.computerName)
      .map(a => `<option value="${esc(a.computerName)}">${esc([a.user, a.model, a.serviceTag].filter(Boolean).join(' · '))}</option>`).join('');
  }

  function openForm(id, presetAsset) {
    editingId = id || null;
    const t = id ? tickets.find(x => x.id === id) : null;
    const f = $('#mtForm');
    f.reset();
    fillAssetList();
    $('#mtTitle').textContent = t ? `Ticket ${ref(t)}` : 'Nouveau ticket de maintenance';
    $('#mtDelete').classList.toggle('hidden', !t || !canDelete());
    if (t) {
      for (const [k, v] of Object.entries(t)) if (f.elements[k] && typeof v !== 'object') f.elements[k].value = v ?? '';
      f.elements.assetLabel.value = t.assetLabel || '';
    } else {
      f.elements.priority.value = 'normale';
      f.elements.status.value = 'ouvert';
      f.elements.nature.value = 'corrective';
      if (presetAsset) f.elements.assetLabel.value = presetAsset;
    }
    f.querySelectorAll('input,select,textarea').forEach(el => (el.disabled = !canWrite()));
    $('#mtModal').classList.remove('hidden');
  }
  function closeForm() { $('#mtModal').classList.add('hidden'); editingId = null; }

  function submitForm(e) {
    e.preventDefault();
    if (!canWrite()) return;
    const f = e.target.elements;
    const label = f.assetLabel.value.trim();
    if (!label) return;
    const lower = label.toLowerCase();
    const asset = assets.find(a => (a.computerName || '').toLowerCase() === lower || (a.serviceTag || '').toLowerCase() === lower);
    const prev = editingId ? tickets.find(x => x.id === editingId) : null;
    const now = new Date().toISOString();
    const status = f.status.value;
    const t = {
      id: prev?.id || newId(),
      assetKey: asset ? assetKey(asset) : '',
      assetLabel: asset?.computerName || label,
      nature: f.nature.value,
      domain: f.domain.value,
      priority: f.priority.value,
      status,
      description: f.description.value.trim(),
      diagnostic: f.diagnostic.value.trim(),
      parts: f.parts.value.trim(),
      cost: f.cost.value,
      technician: f.technician.value.trim(),
      dueDate: f.dueDate.value,
      recurrenceMonths: Number(f.recurrenceMonths.value || 0),
      previousTicketId: prev?.previousTicketId || '',
      nextTicketId: prev?.nextTicketId || '',
      openedAt: prev?.openedAt || now,
      closedAt: CLOSED.includes(status) ? (prev?.closedAt || now) : '',
      updatedAt: now
    };
    const list = [t];
    let next = null;
    if (status === 'termine' && t.recurrenceMonths > 0 && !t.nextTicketId) {
      next = {
        id: newId(), assetKey: t.assetKey, assetLabel: t.assetLabel, nature: t.nature, domain: t.domain,
        priority: t.priority, status: 'ouvert', description: t.description, diagnostic: '', parts: '', cost: '',
        technician: t.technician, dueDate: addMonths(today(), t.recurrenceMonths), recurrenceMonths: t.recurrenceMonths,
        previousTicketId: t.id, nextTicketId: '', openedAt: now, closedAt: '', updatedAt: now
      };
      t.nextTicketId = next.id;
      list.push(next);
    }
    persist(list, prev ? 'ticket_modifie' : 'ticket_cree');
    closeForm();
    if (next) alert(`Prochaine intervention planifiée le ${fmtDate(next.dueDate)} (${ref(next)}).`);
  }

  function exportCsv() {
    const keys = ['id', 'assetLabel', 'nature', 'domain', 'priority', 'status', 'technician', 'description', 'diagnostic', 'parts', 'cost', 'dueDate', 'openedAt', 'closedAt'];
    const label = { nature: NATURES, domain: DOMAINS, priority: PRIORITIES, status: STATUSES };
    const cell = (t, k) => String(label[k] ? (label[k][t[k]] || t[k]) : (t[k] ?? '')).replace(/"/g, '""');
    const csv = [keys.join(';'), ...filteredTickets().map(t => keys.map(k => `"${cell(t, k)}"`).join(';'))].join('\n');
    download(csv, 'maintenance_siguiri.csv', 'text/csv;charset=utf-8');
  }

  /* Initialisation */
  function init() {
    if (!$('#maintenanceView') || !$('#mtForm')) return;
    $('#mtNature').innerHTML = opts(NATURES, 'Toutes les natures');
    $('#mtStatus').innerHTML = opts(STATUSES, 'Tous les statuts');
    $('#mtPriority').innerHTML = opts(PRIORITIES, 'Toutes les priorités');
    $('#mtFormNature').innerHTML = opts(NATURES);
    $('#mtFormDomain').innerHTML = opts(DOMAINS);
    $('#mtFormPriority').innerHTML = opts(PRIORITIES);
    $('#mtFormStatus').innerHTML = opts(STATUSES);
    $('#mtFormRecur').innerHTML = opts(RECUR);

    ['mtSearch', 'mtNature', 'mtStatus', 'mtPriority', 'mtDue'].forEach(id => ($('#' + id).oninput = renderMaintenance));
    $('#mtNew').onclick = () => openForm();
    $('#mtExport').onclick = exportCsv;
    $('#mtCancel').onclick = $('#mtClose').onclick = closeForm;
    $('#mtForm').onsubmit = submitForm;
    $('#mtDelete').onclick = () => {
      if (editingId && canDelete() && confirm('Supprimer définitivement ce ticket ?')) { remove(editingId); closeForm(); }
    };
    document.addEventListener('click', e => {
      const open = e.target.closest('[data-ticket]');
      if (open) openForm(open.dataset.ticket);
      const nt = e.target.closest('[data-new-ticket]');
      if (nt) { $('#detailModal').classList.add('hidden'); go('maintenance'); openForm(null, nt.dataset.newTicket); }
    });

    if (cloud && auth && db) {
      auth.onAuthStateChanged(user => {
        if (unsubscribe) { unsubscribe(); unsubscribe = null; }
        if (!user) { tickets = []; renderAll(); return; }
        unsubscribe = db.collection('maintenance').onSnapshot(
          s => { tickets = s.docs.map(d => ({ ...d.data(), id: d.id })); renderAll(); },
          err => console.warn(err));
      });
    } else {
      loadLocal();
    }
    renderAll();
  }
  init();
})();
