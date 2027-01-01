import fs from 'node:fs';
import test from 'node:test';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { collection, deleteDoc, doc, getDoc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';

const env = await initializeTestEnvironment({
  projectId: 'my-journal-2069a',
  firestore: { rules: fs.readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8') },
});
test.after(async () => env.cleanup());

test('owner can create, read, update, and delete a date entry', async () => {
  const db = env.authenticatedContext('owner').firestore();
  const entry = doc(db, 'users/owner/entries/2027-01-01');
  const values = { date: '2027-01-01', title: '', content: 'A private page', mood: '', tags: [], images: [], createdAt: serverTimestamp(), updatedAt: serverTimestamp() };
  await assertSucceeds(setDoc(entry, values));
  await assertSucceeds(getDoc(entry));
  await assertSucceeds(updateDoc(entry, { content: 'Edited page', updatedAt: serverTimestamp() }));
  await assertSucceeds(deleteDoc(entry));
});

test('signed-out users and other accounts cannot read or mutate an entry', async () => {
  await env.withSecurityRulesDisabled(async context => {
    await setDoc(doc(context.firestore(), 'users/owner/entries/2027-01-02'), {
      date: '2027-01-02', title: '', content: 'Private', mood: '', tags: [], images: [], createdAt: new Date(), updatedAt: new Date(),
    });
  });
  const signedOutEntry = doc(env.unauthenticatedContext().firestore(), 'users/owner/entries/2027-01-02');
  const otherAccountEntry = doc(env.authenticatedContext('someone-else').firestore(), 'users/owner/entries/2027-01-02');
  await assertFails(getDoc(signedOutEntry));
  await assertFails(getDoc(otherAccountEntry));
  await assertFails(updateDoc(otherAccountEntry, { content: 'Intrusion' }));
  await assertFails(deleteDoc(otherAccountEntry));
  const otherAccountCreate = doc(collection(env.authenticatedContext('someone-else').firestore(), 'users/owner/entries'), '2027-01-03');
  await assertFails(setDoc(otherAccountCreate, { date: '2027-01-03', title: '', content: 'Intrusion', mood: '', tags: [], images: [] }));
});

test('entry IDs must use the YYYY-MM-DD shape', async () => {
  const db = env.authenticatedContext('owner').firestore();
  await assertFails(setDoc(doc(db, 'users/owner/entries/not-a-date'), { date: 'not-a-date', title: '', content: 'Invalid key', mood: '', tags: [], images: [] }));
});
