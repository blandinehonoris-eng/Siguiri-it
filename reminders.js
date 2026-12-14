/* SIGUIRI IT ASSET MANAGER — Rappels d'échéances (V1.7)
   - Bandeau d'alerte sur le tableau de bord et pastille sur « Maintenance »
   - Notification du navigateur (une fois par jour, à l'ouverture de l'application)
   - Export calendrier .ics (alerte la veille) pour Outlook, Google Agenda, téléphone
   Limite : pas de notification application fermée (il faudrait un envoi serveur FCM). */
(function () {
  const KEY = 'siguiri_reminders_v1';
  let cfg = { enabled: false, days: 7, lastDay: '' };
  try { cfg = { ...cfg, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch (e) { /* stockage indisponible */ }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(cfg)); } catch (e) { /* ignoré */ } };
  const addDays = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
  const supported = () => typeof Notification !== 'undefined';

  function stats() {
    const MT = window.MT;
    const open = MT.tickets().filter(MT.isOpen);
    const today = MT.today(), limit = addDays(cfg.days);
    return {
      late: open.filter(MT.isOverdue),
      soon: open.filter(t => t.dueDate && t.dueDate >= today && t.dueDate <= limit)
    };
  }

  async function notify(title, body) {
    try {
      const reg = await navigator.serviceWorker?.getRegistration();
      if (reg?.showNotification) {
        await reg.showNotification(title, { body, icon: 'desktop.webp', tag: 'siguiri-echeances' });
        return;
      }
    } catch (e) { /* repli ci-dessous */ }
    try { new Notification(title, { body, tag: 'siguiri-echeances' }); } catch (e) { console.warn(e); }
  }

  function summary(s) {
    const parts = [];
    if (s.late.length) parts.push(`${s.late.length} intervention(s) en retard`);
    if (s.soon.length) parts.push(`${s.soon.length} échéance(s) dans les ${cfg.days} jours`);
    return parts.join(' · ');
  }

  function maybeNotify(s) {
    if (!cfg.enabled || !supported() || Notification.permission !== 'granted') return;
    const today = window.MT.today();
    if (cfg.lastDay === today || !(s.late.length + s.soon.length)) return;
    cfg.lastDay = today;
    save();
    notify('Maintenance — rappel d’échéances', summary(s));
  }

  function renderSettings() {
    const state = $('#remState');
    if (!state) return;
    $('#remDays').value = String(cfg.days);
    const granted = supported() && Notification.permission === 'granted' && cfg.enabled;
    state.textContent = !supported() ? 'Non pris en charge' : granted ? 'Activés' : Notification.permission === 'denied' ? 'Bloqués par le navigateur' : 'Désactivés';
    $('#remToggle').textContent = granted ? 'Désactiver les notifications' : 'Activer les notifications';
    $('#remToggle').disabled = !supported() || Notification.permission === 'denied';
  }

  function render() {
    if (!window.MT) return;
    const s = stats();
    const count = s.late.length + s.soon.length;

    // Bandeau tableau de bord
    let bar = $('#dueAlert');
    if (!bar) {
      bar = document.createElement('div');
      bar.id = 'dueAlert';
      bar.className = 'notice due-alert hidden';
      bar.innerHTML = '<span id="dueAlertText"></span> <button class="text-btn" id="dueAlertGo" type="button">Voir</button>';
      $('#dashboardView')?.prepend(bar);
      $('#dueAlertGo').onclick = () => {
        go('maintenance');
        $('#mtDue').value = stats().late.length ? 'late' : 'soon';
        $('#mtDue').dispatchEvent(new Event('input'));
      };
    }
    bar.classList.toggle('hidden', !count);
    $('#dueAlertText').textContent = '⚠ ' + summary(s);

    // Pastille menu
    const nav = $('.nav[data-view="maintenance"]');
    if (nav) {
      let badge = nav.querySelector('.nav-badge');
      if (!count) badge?.remove();
      else {
        if (!badge) { badge = document.createElement('span'); badge.className = 'nav-badge'; nav.appendChild(badge); }
        badge.textContent = count > 99 ? '99+' : count;
        badge.title = summary(s);
      }
    }
    renderSettings();
    maybeNotify(s);
  }
  window.afterMaintenanceRender = () => { render(); if (!$('#reportsView').classList.contains('hidden')) window.renderReports?.(); };

  /* ---------- Export .ics ---------- */
  const icsEsc = s => String(s ?? '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
  function exportIcs() {
    const MT = window.MT;
    const list = MT.tickets().filter(t => MT.isOpen(t) && t.dueDate);
    if (!list.length) { alert('Aucune échéance à exporter : aucun ticket ouvert n’a de date d’échéance.'); return; }
    const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
    const ymd = iso => iso.replace(/-/g, '');
    const next = iso => { const d = new Date(iso + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + 1); return d.toISOString().slice(0, 10); };
    const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Siguiri IT Asset Manager//FR', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH'];
    list.forEach(t => lines.push(
      'BEGIN:VEVENT',
      `UID:${t.id}@siguiri-it-asset-manager`,
      `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${ymd(t.dueDate)}`,
      `DTEND;VALUE=DATE:${ymd(next(t.dueDate))}`,
      `SUMMARY:${icsEsc(`[Maintenance] ${MT.NATURES[t.nature] || t.nature} – ${t.assetLabel}`)}`,
      `DESCRIPTION:${icsEsc(`${MT.ref(t)} · Priorité ${MT.PRIORITIES[t.priority] || t.priority} · ${t.technician ? 'Technicien : ' + t.technician + ' · ' : ''}${t.description}`)}`,
      'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:Échéance de maintenance demain', 'TRIGGER:-P1D', 'END:VALARM',
      'END:VEVENT'));
    lines.push('END:VCALENDAR');
    // Pas de BOM : certains agendas refusent un fichier .ics qui n'est pas strictement conforme.
    const a = document.createElement('a'), u = URL.createObjectURL(new Blob([lines.join('\r\n') + '\r\n'], { type: 'text/calendar;charset=utf-8' }));
    a.href = u; a.download = 'echeances_maintenance_siguiri.ics'; a.click(); URL.revokeObjectURL(u);
  }

  /* ---------- Initialisation ---------- */
  function init() {
    if (!$('#reminderPanel')) return;
    $('#remDays').onchange = () => { cfg.days = Number($('#remDays').value) || 7; cfg.lastDay = ''; save(); render(); };
    $('#remIcs').onclick = exportIcs;
    $('#remToggle').onclick = async () => {
      if (cfg.enabled && supported() && Notification.permission === 'granted') {
        cfg.enabled = false; save(); renderSettings(); return;
      }
      if (!supported()) return;
      const p = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission();
      cfg.enabled = p === 'granted';
      cfg.lastDay = '';
      save();
      renderSettings();
      if (cfg.enabled) notify('Rappels activés', 'Vous serez prévenu des échéances de maintenance à l’ouverture de l’application.');
    };
    render();
  }
  init();
})();
