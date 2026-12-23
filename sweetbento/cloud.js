// Google sign-in and private storage. Who may read or write is enforced by the Firestore rules, not by this file.
import { initializeApp, getAuth, GoogleAuthProvider, signInWithPopup, signOut, onAuthStateChanged,
  getFirestore, doc, collection, getDocFromServer, setDoc, updateDoc, deleteDoc, onSnapshot } from './firebase.js';

const $ = id => document.getElementById(id), gate = $('gate'), msg = $('gm'), go = $('gin'), out = $('gout');
const show = (text, canSignIn, canSignOut) => {
  gate.hidden = false; document.body.classList.add('locked'); $('who').hidden = true;
  msg.textContent = text; go.hidden = !canSignIn; out.hidden = !canSignOut;
};
const cfg = window.SWEETBENTO_FIREBASE || {};

if (!cfg.apiKey || !cfg.projectId) show('This page is not connected yet. It will open once the Firebase set-up is finished.', false, false);
else {
  const app = initializeApp(cfg), auth = getAuth(app), fs = getFirestore(app);
  let opened = false;

  const fail = e => { throw { code: { 'permission-denied': 'invalid_argument', 'resource-exhausted': 'resource_exhausted' }[e?.code] || 'unavailable', message: String(e?.message || e) }; };
  const meta = s => ({ fromCache: s.metadata.fromCache, hasPendingWrites: s.metadata.hasPendingWrites });
  const snap = s => ({ id: s.id, exists: s.exists(), data: () => s.data(), metadata: meta(s) });
  const listen = (ref, wrap, next, err) => onSnapshot(ref, { includeMetadataChanges: true }, s => next(wrap(s)), e => { try { fail(e); } catch (x) { err?.(x); } });
  const docRef = r => ({
    id: r.id,
    set: d => setDoc(r, d).catch(fail),
    update: d => updateDoc(r, d).catch(fail),
    delete: () => deleteDoc(r).catch(fail),
    onSnapshot: (n, e) => listen(r, snap, n, e)
  });
  const db = {
    doc: p => docRef(doc(fs, p)),
    collection: p => ({
      doc: id => docRef(id ? doc(fs, p, id) : doc(collection(fs, p))),
      onSnapshot: (n, e) => listen(collection(fs, p), s => ({ docs: s.docs.map(snap), metadata: meta(s) }), n, e)
    })
  };

  go.onclick = async () => {
    const google = new GoogleAuthProvider(); google.setCustomParameters({ prompt: 'select_account' });
    // The button stays clickable: a blocked or lost Google window must never leave it stuck.
    msg.textContent = 'Choose your account in the Google window. If no window opened, open this page in Chrome or Safari.';
    try { await signInWithPopup(auth, google); }
    catch (e) {
      if (/cancelled-popup/.test(e?.code)) return;
      show({
        'auth/popup-closed-by-user': 'The Google window was closed before you finished. Click the button to try again.',
        'auth/popup-blocked': 'Your browser blocked the Google window. Allow pop-ups for this page and try again.',
        'auth/unauthorized-domain': 'This website is not on the allowed list in Firebase yet.',
        'auth/operation-not-allowed': 'Google sign-in is not switched on in Firebase yet.',
        'auth/network-request-failed': 'No connection. Check your internet and try again.'
      }[e?.code] || 'Sign-in did not work. If you opened this inside WhatsApp, open it in Chrome or Safari instead.', true, false);
    }
  };
  // A reload clears every number from the page after signing out.
  out.onclick = $('who').onclick = async () => { await signOut(auth); location.reload(); };

  onAuthStateChanged(auth, async user => {
    if (!user) { if (opened) location.reload(); else show('Sign in with your Google account to open the books.', true, false); return; }
    show('Opening your books…', false, false);
    try {
      await getDocFromServer(doc(fs, 'settings/main'));
      gate.hidden = true; document.body.classList.remove('locked'); $('who').hidden = false;
      opened = true; window.openBooks(db);
    } catch (e) {
      show(e?.code === 'permission-denied' ? `${user.email} is not allowed to open these books. Sign out and use an allowed account.` : 'The books could not be reached. Check your internet and reload the page.', false, true);
    }
  });
}
