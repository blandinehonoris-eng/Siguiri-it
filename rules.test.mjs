// Tests des règles de sécurité Firestore + Storage (rôles admin / technicien / lecture).
// Lancement : npm install puis npm run test:rules   (nécessite Java 11+ et l'émulateur Firebase)
import { readFileSync } from 'node:fs';
import { test, before, after, beforeEach } from 'node:test';
import {
  initializeTestEnvironment, assertSucceeds, assertFails
} from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc, updateDoc, deleteDoc, addDoc, collection, serverTimestamp } from 'firebase/firestore';
import { ref, uploadBytes, getBytes, deleteObject } from 'firebase/storage';

let env;

const ticket = (over = {}) => ({
  assetLabel: 'GNSILFIN107', nature: 'preventive', domain: 'materiel', priority: 'normale', status: 'ouvert',
  description: 'Nettoyage', recurrenceMonths: 6, ...over
});

before(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-siguiri',
    firestore: { rules: readFileSync(new URL('./firestore.rules', import.meta.url), 'utf8') },
    storage: { rules: readFileSync(new URL('./storage.rules', import.meta.url), 'utf8') }
  });
});
after(async () => { await env?.cleanup(); });

beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async ctx => {
    const db = ctx.firestore();
    await setDoc(doc(db, 'users/u_admin'), { role: 'admin', email: 'a@x.test' });
    await setDoc(doc(db, 'users/u_tech'), { role: 'technicien', email: 't@x.test' });
    await setDoc(doc(db, 'users/u_read'), { role: 'lecture', email: 'l@x.test' });
    await setDoc(doc(db, 'assets/a1'), { computerName: 'PC1', status: 'En service' });
    await setDoc(doc(db, 'maintenance/m1'), ticket());
  });
});

const as = uid => env.authenticatedContext(uid).firestore();
const anon = () => env.unauthenticatedContext().firestore();

/* ---------- Accès sans rôle ---------- */
test('anonyme : tout refusé', async () => {
  await assertFails(getDoc(doc(anon(), 'assets/a1')));
  await assertFails(setDoc(doc(anon(), 'assets/a2'), { computerName: 'X' }));
});

test('compte connecté sans rôle : aucune donnée, mais peut lire son propre document users', async () => {
  const db = as('u_norole');
  await assertFails(getDoc(doc(db, 'assets/a1')));
  await assertFails(getDoc(doc(db, 'maintenance/m1')));
  await assertFails(setDoc(doc(db, 'assets/a2'), { computerName: 'X' }));
  await assertSucceeds(getDoc(doc(db, 'users/u_norole')));
  await assertFails(getDoc(doc(db, 'users/u_admin')));
});

test('rôle inconnu : refusé', async () => {
  await env.withSecurityRulesDisabled(ctx => setDoc(doc(ctx.firestore(), 'users/u_odd'), { role: 'superuser' }));
  await assertFails(getDoc(doc(as('u_odd'), 'assets/a1')));
});

/* ---------- Équipements ---------- */
test('lecture : lit mais ne modifie pas', async () => {
  const db = as('u_read');
  await assertSucceeds(getDoc(doc(db, 'assets/a1')));
  await assertFails(setDoc(doc(db, 'assets/a2'), { computerName: 'X' }));
  await assertFails(updateDoc(doc(db, 'assets/a1'), { status: 'À remplacer' }));
  await assertFails(deleteDoc(doc(db, 'assets/a1')));
});

test('technicien : lit, crée, modifie, ne supprime pas', async () => {
  const db = as('u_tech');
  await assertSucceeds(getDoc(doc(db, 'assets/a1')));
  await assertSucceeds(setDoc(doc(db, 'assets/a2'), { computerName: 'X' }));
  await assertSucceeds(updateDoc(doc(db, 'assets/a1'), { status: 'En maintenance' }));
  await assertFails(deleteDoc(doc(db, 'assets/a1')));
});

test('administrateur : supprime', async () => {
  await assertSucceeds(deleteDoc(doc(as('u_admin'), 'assets/a1')));
});

/* ---------- Maintenance ---------- */
test('maintenance : validation des valeurs', async () => {
  const db = as('u_tech');
  await assertSucceeds(setDoc(doc(db, 'maintenance/m2'), ticket()));
  await assertSucceeds(setDoc(doc(db, 'maintenance/m3'), ticket({ recurrenceMonths: 0, status: 'termine' })));
  await assertFails(setDoc(doc(db, 'maintenance/m4'), ticket({ nature: 'inconnue' })));
  await assertFails(setDoc(doc(db, 'maintenance/m5'), ticket({ priority: 'urgente' })));
  await assertFails(setDoc(doc(db, 'maintenance/m6'), ticket({ status: 'fini' })));
  await assertFails(setDoc(doc(db, 'maintenance/m7'), ticket({ recurrenceMonths: 5 })));
  await assertFails(setDoc(doc(db, 'maintenance/m8'), ticket({ assetLabel: '' })));
  await assertFails(setDoc(doc(db, 'maintenance/m9'), ticket({ description: 'x'.repeat(2001) })));
});

test('maintenance : lecture seule pour consultation, suppression admin uniquement', async () => {
  await assertSucceeds(getDoc(doc(as('u_read'), 'maintenance/m1')));
  await assertFails(setDoc(doc(as('u_read'), 'maintenance/m2'), ticket()));
  await assertFails(deleteDoc(doc(as('u_tech'), 'maintenance/m1')));
  await assertSucceeds(deleteDoc(doc(as('u_admin'), 'maintenance/m1')));
});

test('lot de 15 écritures (import / restauration) accepté pour un technicien', async () => {
  const db = as('u_tech');
  const { writeBatch } = await import('firebase/firestore');
  const batch = writeBatch(db);
  for (let i = 0; i < 15; i++) batch.set(doc(db, `assets/bulk${i}`), { computerName: `PC${i}` });
  await assertSucceeds(batch.commit());
});

/* ---------- Rôles ---------- */
test('users : seul un administrateur gère les rôles, jamais le sien', async () => {
  await assertSucceeds(setDoc(doc(as('u_admin'), 'users/u_new'), { role: 'technicien', email: 'n@x.test' }));
  await assertFails(setDoc(doc(as('u_admin'), 'users/u_new2'), { role: 'root' }));
  await assertFails(updateDoc(doc(as('u_admin'), 'users/u_admin'), { role: 'lecture' }));
  await assertFails(deleteDoc(doc(as('u_admin'), 'users/u_admin')));
  await assertFails(setDoc(doc(as('u_tech'), 'users/u_new3'), { role: 'admin' }));
  await assertFails(updateDoc(doc(as('u_tech'), 'users/u_tech'), { role: 'admin' }));
  await assertFails(setDoc(doc(as('u_read'), 'users/u_read'), { role: 'admin' }));
  await assertSucceeds(deleteDoc(doc(as('u_admin'), 'users/u_read')));
});

test('users : un utilisateur lit son rôle, pas celui des autres', async () => {
  await assertSucceeds(getDoc(doc(as('u_tech'), 'users/u_tech')));
  await assertFails(getDoc(doc(as('u_tech'), 'users/u_admin')));
  await assertSucceeds(getDoc(doc(as('u_admin'), 'users/u_tech')));
});

/* ---------- Logiciels et licences V2.0 ---------- */
test('softwareLicenses : technicien gère le registre, consultation lit seulement, admin supprime', async () => {
  const valid = { software:'Windows 11 Pro', publisher:'Microsoft', version:'23H2', seats:10, usedSeats:8, expiryDate:'2027-12-31' };
  await assertSucceeds(setDoc(doc(as('u_tech'),'softwareLicenses/l1'), valid));
  await assertFails(setDoc(doc(as('u_tech'),'softwareLicenses/l2'), {...valid, usedSeats:11}));
  await assertFails(setDoc(doc(as('u_tech'),'softwareLicenses/l3'), {...valid, seats:0}));
  await assertSucceeds(getDoc(doc(as('u_read'),'softwareLicenses/l1')));
  await assertFails(updateDoc(doc(as('u_read'),'softwareLicenses/l1'), { usedSeats:9 }));
  await assertFails(deleteDoc(doc(as('u_tech'),'softwareLicenses/l1')));
  await assertSucceeds(deleteDoc(doc(as('u_admin'),'softwareLicenses/l1')));
});

/* ---------- Historique des affectations V2.0 ---------- */
test('assetHistory : technicien crée un événement signé, lecture autorisée, événement immuable', async () => {
  const event = { assetId:'a1', assetLabel:'PC1', action:'assignment', from:{user:'A'}, to:{user:'B'}, reason:'Mutation', authorUid:'u_tech', createdAt:serverTimestamp() };
  await assertSucceeds(addDoc(collection(as('u_tech'),'assetHistory'), event));
  await assertFails(addDoc(collection(as('u_tech'),'assetHistory'), {...event, authorUid:'u_admin'}));
  await assertFails(addDoc(collection(as('u_read'),'assetHistory'), {...event, authorUid:'u_read'}));
  const id = await env.withSecurityRulesDisabled(async ctx => (await addDoc(collection(ctx.firestore(),'assetHistory'), event)).id);
  await assertSucceeds(getDoc(doc(as('u_read'),`assetHistory/${id}`)));
  await assertFails(updateDoc(doc(as('u_admin'),`assetHistory/${id}`), { reason:'altéré' }));
  await assertFails(deleteDoc(doc(as('u_admin'),`assetHistory/${id}`)));
});

/* ---------- Journal d'audit ---------- */
test('auditLogs : création avec son propre uid, jamais modifiable', async () => {
  const log = uid => ({ action: 'ticket_cree', authorUid: uid, at: serverTimestamp(), summary: 'test' });
  await assertSucceeds(addDoc(collection(as('u_tech'), 'auditLogs'), log('u_tech')));
  await assertFails(addDoc(collection(as('u_tech'), 'auditLogs'), log('u_admin')));   // usurpation
  await assertFails(addDoc(collection(as('u_read'), 'auditLogs'), log('u_read')));
  const id = await env.withSecurityRulesDisabled(async ctx => (await addDoc(collection(ctx.firestore(), 'auditLogs'), log('u_admin'))).id);
  await assertFails(updateDoc(doc(as('u_admin'), `auditLogs/${id}`), { summary: 'altéré' }));
  await assertFails(deleteDoc(doc(as('u_admin'), `auditLogs/${id}`)));
  await assertSucceeds(getDoc(doc(as('u_tech'), `auditLogs/${id}`)));
  await assertFails(getDoc(doc(as('u_read'), `auditLogs/${id}`)));
});

test('collection inconnue : refusée même pour un administrateur', async () => {
  await assertFails(setDoc(doc(as('u_admin'), 'autre/x'), { a: 1 }));
});

/* ---------- Storage (photos) ---------- */
const st = uid => env.authenticatedContext(uid).storage();
const png = new Uint8Array([137, 80, 78, 71]);
const photoRef = (s, name = 'photo-principale.jpg') => ref(s, `assets/a1/${name}`);

test('storage : consultation lit, ne dépose pas ; technicien dépose ; admin supprime', async () => {
  await assertSucceeds(uploadBytes(photoRef(st('u_tech')), png, { contentType: 'image/jpeg' }));
  await assertSucceeds(getBytes(photoRef(st('u_read'))));
  await assertFails(uploadBytes(photoRef(st('u_read'), 'x.jpg'), png, { contentType: 'image/jpeg' }));
  await assertFails(uploadBytes(photoRef(st('u_tech'), 'x.pdf'), png, { contentType: 'application/pdf' }));
  await assertFails(deleteObject(photoRef(st('u_tech'))));
  await assertSucceeds(deleteObject(photoRef(st('u_admin'))));
  await assertFails(getBytes(photoRef(st('u_norole'))));
});
