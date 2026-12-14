/* SIGUIRI IT ASSET MANAGER — Rapports imprimables (V1.7)
   Trois rapports : parc par service, maintenance du mois, échéances.
   Impression / PDF via la boîte d'impression du navigateur ; export CSV. */
(function () {
  const num = n => Number(n || 0).toLocaleString('fr-FR');
  const isLaptop = a => /^(yes|oui|true)$/i.test(a.portable || '');
  const isDesktop = a => /^(no|non|false)$/i.test(a.portable || '');
  const eff = a => (a.status === 'En service' && window.hasOpenTicket?.(a) ? 'En maintenance' : a.status);
  const dayDiff = iso => Math.round((Date.parse(iso) - Date.parse(window.MT.today())) / 864e5);
  let current = 'parc';

  /* ---------- Définition des rapports ---------- */
  function reportParc() {
    const map = new Map();
    const row = k => {
      if (!map.has(k)) map.set(k, { dept: k, total: 0, laptop: 0, desktop: 0, service: 0, maint: 0, repl: 0, stock: 0 });
      return map.get(k);
    };
    assets.forEach(a => {
      const r = row(a.department || 'Non renseigné');
      r.total++;
      if (isLaptop(a)) r.laptop++; else if (isDesktop(a)) r.desktop++;
      const s = eff(a);
      if (s === 'En service') r.service++;
      else if (s === 'En maintenance') r.maint++;
      else if (s === 'En stock / retourné') r.stock++;
    });
    replacementList.forEach(a => { row(a.department || 'Non renseigné').repl++; });
    const list = [...map.values()].sort((a, b) => b.total - a.total || a.dept.localeCompare(b.dept));
    const sum = k => list.reduce((n, r) => n + r[k], 0);
    return {
      title: 'Parc informatique par service',
      subtitle: 'Répartition des équipements par département',
      kpis: [['Équipements', num(assets.length)], ['Services', num(list.length)], ['Portables', num(sum('laptop'))], ['À remplacer', num(sum('repl'))]],
      sections: [{
        heading: 'Détail par service',
        headers: ['Service', 'Total', 'Portables', 'Fixes', 'En service', 'En maintenance', 'En stock', 'À remplacer'],
        rows: list.map(r => [r.dept, r.total, r.laptop, r.desktop, r.service, r.maint, r.stock, r.repl]),
        foot: ['TOTAL', sum('total'), sum('laptop'), sum('desktop'), sum('service'), sum('maint'), sum('stock'), sum('repl')]
      }]
    };
  }

  function reportMaintenance() {
    const MT = window.MT;
    const month = $('#rpMonth').value || MT.today().slice(0, 7);
    const inMonth = s => !!s && s.slice(0, 7) === month;
    const all = MT.tickets();
    const opened = all.filter(t => inMonth(t.openedAt));
    const closed = all.filter(t => t.status === 'termine' && inMonth(t.closedAt));
    const union = [...new Map([...opened, ...closed].map(t => [t.id, t])).values()]
      .sort((a, b) => (a.openedAt || '').localeCompare(b.openedAt || ''));
    const cost = closed.reduce((n, t) => n + (Number(t.cost) || 0), 0);
    const byNature = Object.entries(MT.NATURES).map(([k, v]) => [
      v, opened.filter(t => t.nature === k).length, closed.filter(t => t.nature === k).length
    ]).filter(r => r[1] || r[2]);
    const [y, m] = month.split('-').map(Number);
    const label = new Intl.DateTimeFormat('fr-FR', { month: 'long', year: 'numeric' }).format(new Date(y, m - 1, 1));
    return {
      title: 'Maintenance — ' + label,
      subtitle: 'Interventions ouvertes et terminées sur la période',
      kpis: [['Tickets ouverts', num(opened.length)], ['Tickets terminés', num(closed.length)],
        ['Encore ouverts', num(opened.filter(MT.isOpen).length)], ['Coût des terminés', num(cost)]],
      sections: [
        { heading: 'Par nature d’intervention', headers: ['Nature', 'Ouverts', 'Terminés'], rows: byNature },
        {
          heading: 'Détail des tickets',
          headers: ['Réf.', 'Ouvert le', 'Équipement', 'Nature', 'Priorité', 'Statut', 'Technicien', 'Clôturé le', 'Coût'],
          rows: union.map(t => [MT.ref(t), MT.fmtDate(t.openedAt), t.assetLabel || '—', MT.NATURES[t.nature] || t.nature,
            MT.PRIORITIES[t.priority] || t.priority, MT.STATUSES[t.status] || t.status, t.technician || '—',
            MT.fmtDate(t.closedAt), t.cost !== '' && t.cost != null ? num(t.cost) : '—'])
        }
      ]
    };
  }

  function reportDue() {
    const MT = window.MT;
    const limit = new Date(Date.now() + 30 * 864e5).toISOString().slice(0, 10);
    const list = MT.tickets().filter(t => MT.isOpen(t) && t.dueDate && t.dueDate <= limit)
      .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
    const late = list.filter(MT.isOverdue).length;
    const soon7 = list.filter(t => !MT.isOverdue(t) && dayDiff(t.dueDate) <= 7).length;
    return {
      title: 'Échéances de maintenance',
      subtitle: 'Interventions en retard et planifiées dans les 30 prochains jours',
      kpis: [['En retard', num(late)], ['Sous 7 jours', num(soon7)], ['Sous 30 jours', num(list.length - late)]],
      sections: [{
        heading: 'Interventions à traiter',
        headers: ['Échéance', 'Délai', 'Réf.', 'Équipement', 'Nature', 'Priorité', 'Statut', 'Technicien'],
        rows: list.map(t => {
          const d = dayDiff(t.dueDate);
          return [MT.fmtDate(t.dueDate), d < 0 ? `${-d} j de retard` : d === 0 ? 'Aujourd’hui' : `dans ${d} j`, MT.ref(t),
            t.assetLabel || '—', MT.NATURES[t.nature] || t.nature, MT.PRIORITIES[t.priority] || t.priority,
            MT.STATUSES[t.status] || t.status, t.technician || '—'];
        })
      }]
    };
  }


  function reportQuality() {
    const norm = s => String(s || '').trim().toUpperCase();
    const EMPTY = new Set(['', 'N/A', 'NA', '-', '--', 'NONE', 'NULL', 'TO BE FILLED BY O.E.M.', 'DEFAULT STRING', 'SYSTEM SERIAL NUMBER']);
    const groups = field => {
      const m = new Map();
      assets.forEach(a => { const k = norm(a[field]); if (!EMPTY.has(k)) { if (!m.has(k)) m.set(k, []); m.get(k).push(a); } });
      return [...m.entries()].filter(([, v]) => v.length > 1);
    };
    const dupTag = groups('serviceTag'), dupName = groups('computerName');
    const missing = (field, label) => [label, assets.filter(a => EMPTY.has(norm(a[field]))).length];
    const checks = [
      ['Service Tag en double (groupes)', dupTag.length], ['Nom d’ordinateur en double (groupes)', dupName.length],
      missing('serviceTag', 'Sans Service Tag'), missing('computerName', 'Sans nom d’ordinateur'),
      missing('user', 'Sans utilisateur'), missing('department', 'Sans département'), missing('location', 'Sans localisation')
    ];
    const detail = dupGroups => dupGroups.flatMap(([k, list]) => list.map(a => [k, a.computerName || '—', a.serviceTag || '—', a.user || '—', a.department || '—', a.identifier || '—'])).slice(0, 200);
    const H = ['Valeur en double', 'Nom', 'Service Tag', 'Utilisateur', 'Service', 'Identifiant'];
    const incomplete = assets.map(a => {
      const gaps = [['serviceTag', 'Service Tag'], ['computerName', 'Nom'], ['user', 'Utilisateur'], ['department', 'Département'], ['location', 'Localisation']]
        .filter(([f]) => EMPTY.has(norm(a[f]))).map(([, l]) => l);
      return gaps.length ? [a.computerName || '—', a.serviceTag || '—', a.user || '—', gaps.join(', ')] : null;
    }).filter(Boolean).slice(0, 200);
    const issues = checks.reduce((n, c) => n + c[1], 0);
    return {
      title: 'Contrôle qualité des données',
      subtitle: 'Doublons et informations manquantes dans l’inventaire (listes limitées à 200 lignes)',
      kpis: [['Anomalies relevées', num(issues)], ['Service Tag en double', num(dupTag.length)], ['Noms en double', num(dupName.length)], ['Équipements analysés', num(assets.length)]],
      sections: [
        { heading: 'Synthèse', headers: ['Contrôle', 'Nombre'], rows: checks },
        { heading: 'Service Tag en double', headers: H, rows: detail(dupTag) },
        { heading: 'Noms d’ordinateur en double', headers: H, rows: detail(dupName) },
        { heading: 'Fiches incomplètes', headers: ['Nom', 'Service Tag', 'Utilisateur', 'Informations manquantes'], rows: incomplete }
      ]
    };
  }

  const REPORTS = { parc: reportParc, maintenance: reportMaintenance, echeances: reportDue, qualite: reportQuality };

  /* ---------- Rendu ---------- */
  function html(rep) {
    const stamp = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'long' }).format(new Date());
    const tables = rep.sections.map(s => `
      <h3 class="rp-h3">${esc(s.heading)}</h3>
      <div class="table-wrap"><table><thead><tr>${s.headers.map(h => `<th>${esc(h)}</th>`).join('')}</tr></thead>
      <tbody>${s.rows.length
        ? s.rows.map(r => `<tr>${r.map(c => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')
        : `<tr><td colspan="${s.headers.length}" style="text-align:center;padding:20px;color:#8091a4">Aucune donnée pour cette période.</td></tr>`}</tbody>
      ${s.foot ? `<tfoot><tr>${s.foot.map(c => `<th>${esc(c)}</th>`).join('')}</tr></tfoot>` : ''}</table></div>`).join('');
    return `<div class="rp-head"><small>SIGUIRI IT ASSET MANAGER · Siguiri, Guinée</small><h2>${esc(rep.title)}</h2><p>${esc(rep.subtitle)} · Édité le ${esc(stamp)}</p></div>
      <div class="rp-kpis">${rep.kpis.map(([l, v]) => `<div><span>${esc(l)}</span><b>${esc(v)}</b></div>`).join('')}</div>${tables}`;
  }

  function csv(rep) {
    const q = c => '"' + String(c ?? '').replace(/"/g, '""') + '"';
    const out = [[rep.title].map(q).join(';'), rep.kpis.map(([l, v]) => `${l}: ${v}`).map(q).join(';')];
    rep.sections.forEach(s => {
      out.push('', q(s.heading), s.headers.map(q).join(';'), ...s.rows.map(r => r.map(q).join(';')));
      if (s.foot) out.push(s.foot.map(q).join(';'));
    });
    return out.join('\n');
  }

  function renderReports() {
    if (!$('#rpOut') || !window.MT) return;
    $('#rpMonthWrap').classList.toggle('hidden', current !== 'maintenance');
    $('#rpOut').innerHTML = html(REPORTS[current]());
  }
  window.renderReports = renderReports;

  /* ---------- Initialisation ---------- */
  function init() {
    if (!$('#reportsView')) return;
    $('#rpMonth').value = new Date().toISOString().slice(0, 7);
    $('#rpType').onchange = () => { current = $('#rpType').value; renderReports(); };
    $('#rpMonth').oninput = renderReports;
    $('#rpCsv').onclick = () => download(csv(REPORTS[current]()), `rapport_${current}.csv`, 'text/csv;charset=utf-8');
    $('#rpPrint').onclick = () => {
      renderReports();
      document.body.classList.add('print-report');
      const clear = () => document.body.classList.remove('print-report');
      window.addEventListener('afterprint', clear, { once: true });
      window.print();
      setTimeout(clear, 1500);
    };
    // Entrées du menu rattachées à un rapport précis (data-report)
    $$('[data-report]').forEach(b => b.addEventListener('click', () => {
      current = b.dataset.report;
      $('#rpType').value = current;
      renderReports();
    }));
  }
  init();
})();
