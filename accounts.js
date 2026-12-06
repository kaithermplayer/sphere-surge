// accounts.js - optional login / sign-up on top of Firebase Auth + Firestore.
// The Firebase SDK is loaded lazily, so if it is blocked, offline or not configured the game still runs (as guest).
import { FIREBASE_CONFIG } from './firebase-config.js';

const SDK = 'https://www.gstatic.com/firebasejs/10.12.2/';
export const USERNAME_RE = /^[A-Za-z0-9_]{3,14}$/;

// Everything the UI needs. Listen with onChange().
//   ready: we know whether someone is signed in   enabled: Firebase is configured and loaded
//   user: Firebase user | null                    profile: { username, bestScore, bestLevel, totalKills, gamesPlayed } | null
//   needsUsername: signed in but has no profile yet (e.g. sign-up was interrupted)
export const state = { ready: false, enabled: false, user: null, profile: null, needsUsername: false };

const listeners = new Set();
const emit = () => { for (const f of listeners) { try { f(state); } catch (e) { console.error(e); } } };
export function onChange(fn) { listeners.add(fn); fn(state); return () => listeners.delete(fn); }

let fb = null, signingUp = false, runKills = 0, chain = Promise.resolve();
const appErr = (code) => Object.assign(new Error(code), { code });
const configured = () => !!(FIREBASE_CONFIG && FIREBASE_CONFIG.apiKey && !/^PASTE/i.test(FIREBASE_CONFIG.apiKey) && FIREBASE_CONFIG.projectId && !/^PASTE/i.test(FIREBASE_CONFIG.projectId));
const need = () => { if (!fb) throw appErr('app/disabled'); };
const num = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
const normalize = (d) => ({ username: String(d.username || '?'), bestScore: num(d.bestScore), bestLevel: num(d.bestLevel, 1), totalKills: num(d.totalKills), gamesPlayed: num(d.gamesPlayed) });

export async function init() {
  if (fb) return;
  if (!configured()) { state.ready = true; emit(); return; }
  try {
    const [appM, authM, fsM] = await Promise.all([import(SDK + 'firebase-app.js'), import(SDK + 'firebase-auth.js'), import(SDK + 'firebase-firestore.js')]);
    const app = appM.initializeApp(FIREBASE_CONFIG);
    fb = { authM, fsM, auth: authM.getAuth(app), db: fsM.getFirestore(app) };
    state.enabled = true;
    authM.onAuthStateChanged(fb.auth, onAuth);        // fires once at start (restores a saved login), then on every sign in / out
  } catch (err) {
    console.warn('Accounts unavailable, playing as guest only:', err);
    fb = null; state.enabled = false; state.ready = true; emit();
  }
}

async function onAuth(user) {
  if (signingUp) return;                              // signUp() sets the state itself once the username is claimed
  state.user = user; state.profile = null; state.needsUsername = false; state.ready = true;
  emit();
  if (user) await loadProfile(user, 0);
}

async function loadProfile(user, tries) {
  const { doc, getDoc } = fb.fsM;
  try {
    const snap = await getDoc(doc(fb.db, 'users', user.uid));
    if (!state.user || state.user.uid !== user.uid) return;       // signed out / switched meanwhile
    if (snap.exists()) state.profile = normalize(snap.data()); else state.needsUsername = true;
    emit();
  } catch (err) {
    if (tries < 5 && state.user && state.user.uid === user.uid) setTimeout(() => loadProfile(user, tries + 1), 3000);
  }
}

// Reserve the username and create the profile in one transaction, so two people can never get the same name.
async function claim(user, username) {
  const { doc, runTransaction, serverTimestamp } = fb.fsM;
  const lower = username.toLowerCase();
  const nameRef = doc(fb.db, 'usernames', lower), userRef = doc(fb.db, 'users', user.uid);
  await runTransaction(fb.db, async (tx) => {
    if ((await tx.get(nameRef)).exists()) throw appErr('app/username-taken');
    tx.set(nameRef, { uid: user.uid });
    tx.set(userRef, { username, usernameLower: lower, bestScore: 0, bestLevel: 1, totalKills: 0, gamesPlayed: 0, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
  });
  return normalize({ username });
}

export async function signUp(username, email, password) {
  need();
  if (!USERNAME_RE.test(username)) throw appErr('app/bad-username');
  const { doc, getDoc } = fb.fsM;
  if ((await getDoc(doc(fb.db, 'usernames', username.toLowerCase()))).exists()) throw appErr('app/username-taken');
  signingUp = true;
  try {
    const cred = await fb.authM.createUserWithEmailAndPassword(fb.auth, email, password);
    try {
      state.profile = await claim(cred.user, username);
      state.user = cred.user; state.needsUsername = false;
    } catch (err) {                                   // somebody grabbed the name a moment ago: undo the account
      try { await fb.authM.deleteUser(cred.user); }
      catch (e) { state.user = cred.user; state.profile = null; state.needsUsername = true; }
      throw err;
    }
  } finally { signingUp = false; emit(); }
}

export async function claimUsername(username) {            // for a signed-in account that has no username yet
  need();
  if (!state.user) throw appErr('app/not-signed-in');
  if (!USERNAME_RE.test(username)) throw appErr('app/bad-username');
  state.profile = await claim(state.user, username);
  state.needsUsername = false;
  emit();
}

export async function logIn(email, password) { need(); await fb.authM.signInWithEmailAndPassword(fb.auth, email, password); }
export async function logOut() { need(); await fb.authM.signOut(fb.auth); }
export async function resetPassword(email) { need(); await fb.authM.sendPasswordResetEmail(fb.auth, email); }

// ---- saving progress ----
export function beginRun() { runKills = 0; }

// Returns 'saved' | 'pending' (queued, will sync when online) | 'skipped' (guest) | 'error'.
// Calls are queued one after another so the cached profile never races itself.
export function saveProgress(run, finished = false) {
  const job = chain.then(() => doSave(run, finished));
  chain = job.catch(() => {});
  return job.catch((err) => { console.warn('Could not save progress:', err); return 'error'; });
}
async function doSave({ score, kills, level }, finished) {
  if (!fb || !state.user || !state.profile) return 'skipped';
  const p = state.profile;
  const addKills = Math.max(0, Math.floor(kills) - runKills);
  const bestScore = Math.max(p.bestScore, Math.floor(score) || 0);
  const bestLevel = Math.max(p.bestLevel, Math.floor(level) || 1);
  if (!finished && addKills === 0 && bestScore === p.bestScore && bestLevel === p.bestLevel) return 'saved';
  const { doc, updateDoc, increment, serverTimestamp } = fb.fsM;
  const write = updateDoc(doc(fb.db, 'users', state.user.uid), {
    bestScore, bestLevel, totalKills: increment(addKills), gamesPlayed: increment(finished ? 1 : 0), updatedAt: serverTimestamp(),
  });
  write.catch(() => {});
  // Offline, Firestore keeps the write queued and the promise just waits, so stop waiting after 8 s.
  const result = await Promise.race([write.then(() => 'saved'), new Promise((r) => setTimeout(() => r('pending'), 8000))]);
  runKills += addKills;
  p.bestScore = bestScore; p.bestLevel = bestLevel; p.totalKills += addKills; if (finished) p.gamesPlayed += 1;
  emit();
  return result;
}

export function friendlyError(err) {
  const c = (err && err.code) || '';
  switch (c) {
    case 'app/disabled': return 'Accounts are not set up on this copy of the game yet.';
    case 'app/username-taken': return 'That username is taken. Try another one.';
    case 'app/bad-username': return 'Username: 3 to 14 letters, numbers or _ only.';
    case 'auth/email-already-in-use': return 'That email already has an account. Try logging in.';
    case 'auth/invalid-email': return 'That email address does not look right.';
    case 'auth/weak-password': return 'Password needs at least 6 characters.';
    case 'auth/missing-password': return 'Enter your password.';
    case 'auth/invalid-credential': case 'auth/wrong-password': case 'auth/user-not-found': case 'auth/invalid-login-credentials':
      return 'Wrong email or password.';
    case 'auth/too-many-requests': return 'Too many tries. Wait a minute and try again.';
    case 'auth/network-request-failed': return 'Network problem. Check your connection.';
    case 'auth/operation-not-allowed': return 'Email sign-in is not switched on in Firebase yet.';
    case 'permission-denied': return 'The database refused that. Check that firestore.rules are published.';
    default: return 'Something went wrong. Please try again.';
  }
}
