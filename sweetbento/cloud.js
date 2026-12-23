// Google sign-in and private storage. Who may read or write is enforced by the Firestore rules, not by this file.
import { initializeApp, getAuth, GoogleAuthProvider, signInWithCredential, signOut, onAuthStateChanged,
  getFirestore, doc, collection, getDocFromServer, setDoc, updateDoc, deleteDoc, onSnapshot } from './firebase.js?v=3';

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

  // Google opens on this same page and sends the person back here, so there is no pop-up window to block.
  const KEY = 'sweetbento-signin', here = location.origin + location.pathname.replace(/index\.html$/, '');
  go.onclick = () => {
    const state = crypto.randomUUID();
    try { sessionStorage.setItem(KEY, state); } catch { return show('This browser blocks sign-in storage. Turn off private mode and try again.', true, false); }
    location.assign('https://accounts.google.com/o/oauth2/v2/auth?' + new URLSearchParams({
      client_id: cfg.googleClientId, redirect_uri: here, response_type: 'token', scope: 'openid email profile', prompt: 'select_account', state
    }));
  };
  const back = new URLSearchParams(location.hash.slice(1));
  let returning = false, problem = '';
  if (back.has('state')) {
    let want = null;
    try { want = sessionStorage.getItem(KEY); sessionStorage.removeItem(KEY); } catch { /* treated as no match */ }
    history.replaceState(null, '', here);
    // Only accept an answer to a sign-in that this tab started.
    if (want && back.get('state') === want && back.has('access_token')) {
      returning = true;
      signInWithCredential(auth, GoogleAuthProvider.credential(null, back.get('access_token'))).catch(e => {
        returning = false;
        show(e?.code === 'auth/network-request-failed' ? 'No connection. Check your internet and try again.' : 'Sign-in did not finish. Please try again.', true, false);
      });
    } else problem = back.get('error') === 'access_denied' ? 'Sign-in was cancelled. Click the button to try again.' : 'Sign-in did not finish. Please try again.';
  }

  // A reload clears every number from the page after signing out.
  out.onclick = $('who').onclick = async () => { await signOut(auth); location.reload(); };

  onAuthStateChanged(auth, async user => {
    if (!user) { if (opened) location.reload(); else if (returning) show('Signing you in…', false, false); else show(problem || 'Sign in with your Google account to open the books.', true, false); return; }
    show('Opening your books…', false, false);
    try {
      await getDocFromServer(doc(fs, 'settings/main'));
      gate.hidden = true; document.body.classList.remove('locked'); $('who').hidden = false;
      opened = true; window.booksUser = user.displayName || user.email.split('@')[0]; window.openBooks(db);
    } catch (e) {
      show(e?.code === 'permission-denied' ? `${user.email} is not allowed to open these books. Sign out and use an allowed account.` : 'The books could not be reached. Check your internet and reload the page.', false, true);
    }
  });
}
