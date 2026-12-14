/* SIGUIRI IT ASSET MANAGER — Rôles utilisateur (V1.6)
   Rôles : admin (tout), technicien (lecture + écriture), lecture (consultation).
   Le rôle est lu dans Firestore : users/{uid}.role. L'application n'est qu'un confort d'affichage :
   la vraie protection est assurée par firestore.rules et storage.rules. */
(function () {
  const ROLES = { admin: 'Administrateur', technicien: 'Technicien', lecture: 'Consultation' };
  const NONE = 'Sans rôle';

  // Mode aperçu (Firebase non configuré) : démonstration locale en administrateur.
  window.userRole = cloud ? null : 'admin';
  window.can = action => {
    const r = window.userRole;
    if (action === 'write') return r === 'admin' || r === 'technicien';
    if (action === 'delete' || action === 'admin') return r === 'admin';
    return !!r;
  };

  let roleUnsub = null, usersUnsub = null, banner = null;

  function setLabel() {
    const el = $('#connectionLabel');
    if (!el || !cloud) return;
    const base = el.textContent.replace(/ · (Administrateur|Technicien|Consultation|Sans rôle)$/, '');
    if (auth?.currentUser) el.textContent = `${base} · ${ROLES[window.userRole] || NONE}`;
  }

  function applyRole() {
    document.body.classList.toggle('ro', !window.can('write'));
    document.body.classList.toggle('no-admin', !window.can('admin'));
    if (!banner) {
      banner = document.createElement('div');
      banner.className = 'notice hidden';
      banner.id = 'roleBanner';
      ($('.content') || document.body).prepend(banner);
    }
    if (cloud && auth?.currentUser && !window.userRole) {
      banner.textContent = 'Votre compte n’a pas encore de rôle. Demandez à un administrateur de vous attribuer le rôle Administrateur, Technicien ou Consultation.';
      banner.classList.remove('hidden');
    } else if (cloud && window.userRole === 'lecture') {
      banner.textContent = 'Compte en consultation : vous pouvez lire les données mais pas les modifier.';
      banner.classList.remove('hidden');
    } else {
      banner.classList.add('hidden');
    }
    $('#adminPanel')?.classList.toggle('hidden', !(cloud && window.can('admin')));
    setLabel();
  }
  window.applyRole = applyRole;

  function renderUsers(docs) {
    const me = auth?.currentUser?.uid;
    $('#roleRows').innerHTML = docs.length
      ? docs.map(d => {
          const self = d.id === me;
          return `<tr><td>${esc(d.email || '—')}</td><td><code>${esc(d.id)}</code></td>
            <td><select data-role-uid="${esc(d.id)}" ${self ? 'disabled title="Vous ne pouvez pas modifier votre propre rôle"' : ''}>${Object.entries(ROLES).map(([k, v]) => `<option value="${k}" ${k === d.role ? 'selected' : ''}>${v}</option>`).join('')}</select></td>
            <td>${self ? '<small>Vous</small>' : `<button class="text-btn" data-role-remove="${esc(d.id)}">Retirer</button>`}</td></tr>`;
        }).join('')
      : '<tr><td colspan="4" style="text-align:center;padding:18px;color:#8091a4">Aucun rôle attribué.</td></tr>';
  }

  function watchUsers() {
    if (usersUnsub) { usersUnsub(); usersUnsub = null; }
    if (!(cloud && window.can('admin'))) return;
    usersUnsub = db.collection('users').onSnapshot(
      s => renderUsers(s.docs.map(d => ({ ...d.data(), id: d.id }))),
      err => console.warn(err));
  }

  function init() {
    applyRole();
    if (!cloud || !auth) return;
    $('#roleSelect').innerHTML = Object.entries(ROLES).map(([k, v]) => `<option value="${k}">${v}</option>`).join('');

    auth.onAuthStateChanged(user => {
      if (roleUnsub) { roleUnsub(); roleUnsub = null; }
      if (usersUnsub) { usersUnsub(); usersUnsub = null; }
      window.userRole = null;
      applyRole();
      if (!user) return;
      roleUnsub = db.collection('users').doc(user.uid).onSnapshot(
        s => {
          const r = s.exists ? s.data().role : null;
          window.userRole = ROLES[r] ? r : null;
          applyRole();
          watchUsers();
          renderAll();
        },
        err => { console.warn(err); window.userRole = null; applyRole(); });
    });

    $('#roleForm').onsubmit = async e => {
      e.preventDefault();
      if (!window.can('admin')) return;
      const f = e.target.elements;
      const uid = f.uid.value.trim();
      if (!uid || uid === auth.currentUser?.uid) { alert('Indiquez l’UID d’un autre utilisateur.'); return; }
      try {
        await db.collection('users').doc(uid).set({
          email: f.email.value.trim(),
          role: f.role.value,
          updatedAt: firebase.firestore.FieldValue.serverTimestamp(),
          updatedBy: auth.currentUser.uid
        }, { merge: true });
        e.target.reset();
      } catch (err) { alert('Attribution impossible : ' + err.message); }
    };

    document.addEventListener('change', async e => {
      const sel = e.target.closest('[data-role-uid]');
      if (!sel || !window.can('admin')) return;
      try {
        await db.collection('users').doc(sel.dataset.roleUid).set({
          role: sel.value,
          updatedAt: firebase.firestore.FieldValue.serverTimestamp(),
          updatedBy: auth.currentUser.uid
        }, { merge: true });
      } catch (err) { alert('Modification impossible : ' + err.message); }
    });

    document.addEventListener('click', async e => {
      const b = e.target.closest('[data-role-remove]');
      if (!b || !window.can('admin')) return;
      if (!confirm('Retirer le rôle de cet utilisateur ? Il ne pourra plus accéder aux données.')) return;
      try { await db.collection('users').doc(b.dataset.roleRemove).delete(); }
      catch (err) { alert('Suppression impossible : ' + err.message); }
    });
  }
  init();
})();
