import { collection, doc, getDoc, getDocs, query, setDoc, where, orderBy, serverTimestamp, runTransaction, deleteDoc, waitForPendingWrites } from 'firebase/firestore';
import { db } from '../firebase';

const entries = uid => collection(db, 'users', uid, 'entries');
export const entryRef = (uid, date) => doc(db, 'users', uid, 'entries', date);
export async function getEntry(uid, date) {
  const snap = await getDoc(entryRef(uid, date));
  return snap.exists() ? { ...snap.data(), id: snap.id } : null;
}
export async function saveEntry(uid, date, fields, createdAt) {
  const ref = entryRef(uid, date);
  const payload = { ...fields, date, updatedAt: serverTimestamp() };
  if (createdAt == null) payload.createdAt = serverTimestamp();
  else if (createdAt !== 'pending') payload.createdAt = createdAt;
  await setDoc(ref, payload, { merge: true });
  await waitForPendingWrites(db);
}
export async function deleteEntry(uid, date) {
  await deleteDoc(entryRef(uid, date));
}
export async function listMonth(uid, year, month) {
  const first = `${year}-${String(month + 1).padStart(2, '0')}-01`;
  const lastDate = new Date(year, month + 1, 0).getDate();
  const last = `${year}-${String(month + 1).padStart(2, '0')}-${String(lastDate).padStart(2, '0')}`;
  const q = query(entries(uid), where('date', '>=', first), where('date', '<=', last), orderBy('date'));
  const snap = await getDocs(q);
  return new Set(snap.docs.filter(d => d.data().content || d.data().title || d.data().images?.length).map(d => d.id));
}
export async function importLegacy(uid, date, content) {
  const ref = entryRef(uid, date);
  return runTransaction(db, async tx => {
    const snap = await tx.get(ref);
    if (snap.exists()) return false;
    tx.set(ref, { date, title: '', content, mood: '', tags: [], images: [], createdAt: serverTimestamp(), updatedAt: serverTimestamp(), migratedFromLocalStorage: true });
    return true;
  });
}
