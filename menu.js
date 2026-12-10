// menu.js - the lobby (main menu), sign-in / profile pop-ups and the "run saved" note on the death screen.
// Game rules and rendering live in logic.js / main.js; this file only talks to them through the callbacks given to init().
import * as Acc from './accounts.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function fmt(n) {
  n = Math.floor(n);
  if (n < 1000) return String(n);
  if (n < 1e6) return (n / 1e3).toFixed(n < 1e4 ? 2 : 1).replace(/\.?0+$/, '') + 'k';
  return (n / 1e6).toFixed(2).replace(/\.?0+$/, '') + 'M';
}

// Blue check shown next to verified players' names (lobby, profile, in-game leaderboard and name tags).
export const VERIFIED = '<svg class="vbadge" viewBox="0 0 24 24" role="img" aria-label="Verified"><title>Verified</title><circle cx="12" cy="12" r="11" fill="#1d9bf0"/><path d="M7 12.5l3.2 3.2L17 8.8" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const named = (p) => esc(p.username) + (p.verified ? VERIFIED : '');

// Game modes. Add an entry here (ready: true) and read selectedMode() in main.js when multiplayer / new modes exist.
export const MODES = [
  { id: 'bots', name: 'Bot Server', desc: 'Solo arena with bots, plays offline', ready: true },
  { id: 'online', name: 'FFA Online', desc: 'Free for all with other players', ready: true },
  { id: 'teams', name: 'Team Battle', desc: 'Two teams, one winner', ready: false },
];
let mode = 'bots';
export const selectedMode = () => mode;

let cb = { onPlay() {}, onSettings() {}, isTouch: () => false };
let guestName = '';                 // guests: kept in memory only, so it is gone when the page is closed
let shownAs = 'guest';
let authTab = 'login';
let prevUid = null;
let askedUsername = false;

// The name the player's tank uses: the account username, otherwise the typed guest name (or a random Guest1234).
export function playerName() {
  const p = Acc.state.profile;
  if (p) return p.username;
  const typed = $('nameInput').value.trim();
  if (typed) guestName = typed;
  if (!guestName) guestName = 'Guest' + (1000 + Math.floor(Math.random() * 9000));
  return guestName;
}

// ---------------------------------------------------------------- pop-ups
const modals = { auth: $('authModal'), profile: $('profileModal'), how: $('howModal'), owner: $('ownerModal'), board: $('boardModal'), index: $('indexModal') };
export const modalOpen = () => Object.values(modals).some((m) => !m.classList.contains('hidden'));
// while connecting to a server: lock the mode list and say what is happening
export function setBusy(on, text) {
  for (const b of $('modes').querySelectorAll('button')) b.disabled = on || b.dataset.soon === '1';
  $('modeBack').disabled = on;
  $('modeTitle').textContent = on && text ? text : 'Choose a mode';
}

export function closeTopModal() {
  for (const k of ['auth', 'profile', 'how', 'owner', 'board', 'index']) if (!modals[k].classList.contains('hidden')) { closeModal(k); return true; }
  if (!$('modeView').classList.contains('hidden')) { showMain(); return true; }       // Esc goes back from the mode list
  return false;
}
function openModal(k) { modals[k].classList.remove('hidden'); }
function closeModal(k) {
  if (k === 'auth') { $('authPass').value = ''; setMsg(''); }
  modals[k].classList.add('hidden');
}
let toastT = 0;
export function toast(msg) {
  const el = $('toast');
  el.textContent = msg;
  el.classList.remove('hidden');
  clearTimeout(toastT);
  toastT = setTimeout(() => el.classList.add('hidden'), 3200);
}

// ---------------------------------------------------------------- lobby
function renderModes() {
  const box = $('modes');
  box.innerHTML = '';
  for (const m of MODES) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'mode' + (m.id === mode ? ' on' : '');
    b.disabled = !m.ready;
    b.dataset.soon = m.ready ? '0' : '1';
    b.setAttribute('role', 'radio');
    b.setAttribute('aria-checked', String(m.id === mode));
    b.innerHTML = `<span class="mn">${esc(m.name)}${m.ready ? '' : '<i class="pill">soon</i>'}</span><span class="md">${esc(m.desc)}</span>`;
    b.addEventListener('click', () => { mode = m.id; cb.onPlay(playerName(), mode); showMain(); });   // picking a mode starts the game
    box.appendChild(b);
  }
}

// the lobby has two views: the big PLAY button, and the mode list that PLAY opens
function showModes() {
  $('mainView').classList.add('hidden');
  $('modeView').classList.remove('hidden');
  if (!cb.isTouch()) { const first = $('modes').querySelector('button:not(:disabled)'); if (first) first.focus(); }
}
export function showMain() {
  $('modeView').classList.add('hidden');
  $('mainView').classList.remove('hidden');
}

function renderAcct() {
  const box = $('acct'), s = Acc.state;
  if (s.profile) {
    box.innerHTML = `<button type="button" class="acct-chip panel" data-act="profile"><span class="avatar">${esc(s.profile.username[0].toUpperCase())}</span>` +
      `<span class="acct-txt"><b>${named(s.profile)}</b><small>Best ${fmt(s.profile.bestScore)} · ${fmt(s.profile.totalKills)} kills</small></span></button>`;
  } else if (s.user && !s.needsUsername) {
    box.innerHTML = '<span class="acct-chip panel"><span class="acct-txt"><b>Loading account…</b></span></span>';
  } else if (s.user) {
    box.innerHTML = '<button type="button" class="btn alt small" data-act="username">Finish sign-up</button>';
  } else {
    box.innerHTML = '<button type="button" class="btn alt small" data-act="signin">Sign in</button>';
  }
}

function renderIdentity() {
  const p = Acc.state.profile, input = $('nameInput'), as = p ? 'user' : 'guest';
  if (as !== shownAs) {
    if (as === 'user') { const t = input.value.trim(); if (t) guestName = t; }
    input.readOnly = as === 'user';
    input.classList.toggle('locked', as === 'user');
    input.value = as === 'user' ? p.username : guestName;
    shownAs = as;
  } else if (p && input.value !== p.username) input.value = p.username;
  $('whoLine').innerHTML = p
    ? `Signed in as <b>${named(p)}</b>. Your score and kills are saved.`
    : Acc.state.user ? 'Loading your account…'
    : 'Guest: your name resets when you leave. <button type="button" class="link" data-act="signin">Sign in</button> to save your progress.';
}

// ---------------------------------------------------------------- sign in / sign up pop-up
function setMsg(text, ok = false) { const el = $('authMsg'); el.textContent = text; el.classList.toggle('ok', ok); }
function setTab(tab) {
  authTab = tab;
  const u = tab === 'username';
  $('authTabs').classList.toggle('hidden', u);
  for (const b of $('authTabs').children) { const on = b.dataset.tab === tab; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); }
  $('fldUser').classList.toggle('hidden', tab === 'login');
  $('fldEmail').classList.toggle('hidden', u);
  $('fldPass').classList.toggle('hidden', u);
  $('authForgot').classList.toggle('hidden', tab !== 'login');
  $('authPass').autocomplete = tab === 'signup' ? 'new-password' : 'current-password';
  $('authTitle').textContent = u ? 'Pick a username' : 'Your account';
  $('authSubmit').textContent = u ? 'Save username' : tab === 'signup' ? 'Create account' : 'Log in';
  $('authCancel').textContent = u ? 'Not now' : 'Continue as guest';
  $('authSubmit').disabled = !Acc.state.enabled;
  setMsg(Acc.state.enabled ? '' : 'Accounts are not set up on this copy of the game yet. Add your Firebase config in firebase-config.js.');
}
function openAuth(tab = 'login', note) {
  setTab(tab);
  $('authNote').textContent = note || 'An account saves your username, best score and kills. You can always play as a guest.';
  openModal('auth');
  if (!cb.isTouch()) (tab === 'login' ? $('authEmail') : $('authUser')).focus();
}
function busy(on) { $('authSubmit').disabled = on || !Acc.state.enabled; $('authForm').classList.toggle('busy', on); }

$('authForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!Acc.state.enabled) return;
  const username = $('authUser').value.trim(), email = $('authEmail').value.trim(), pass = $('authPass').value;
  setMsg('');
  if (authTab !== 'login' && !Acc.USERNAME_RE.test(username)) return setMsg('Username: 3 to 14 letters, numbers or _ only.');
  if (authTab !== 'username') {
    if (!email) return setMsg('Enter your email.');
    if (!pass) return setMsg('Enter your password.');
    if (authTab === 'signup' && pass.length < 6) return setMsg('Password needs at least 6 characters.');
  }
  busy(true);
  try {
    if (authTab === 'signup') await Acc.signUp(username, email, pass);
    else if (authTab === 'login') await Acc.logIn(email, pass);
    else await Acc.claimUsername(username);
  } catch (err) { setMsg(Acc.friendlyError(err)); }
  finally { busy(false); }
});
$('authTabs').addEventListener('click', (e) => { const b = e.target.closest('button[data-tab]'); if (b) setTab(b.dataset.tab); });
$('authForgot').addEventListener('click', async () => {
  const email = $('authEmail').value.trim();
  if (!email) return setMsg('Type your email above first, then tap "Forgot password?".');
  try { await Acc.resetPassword(email); setMsg('If that email has an account, a reset link is on its way.', true); }
  catch (err) { setMsg(Acc.friendlyError(err)); }
});
$('authCancel').addEventListener('click', () => closeModal('auth'));

// ---------------------------------------------------------------- profile pop-up
function fillProfile() {
  const p = Acc.state.profile;
  if (!p) return;
  $('profName').innerHTML = named(p);
  $('profEmail').textContent = Acc.state.user && Acc.state.user.email ? Acc.state.user.email : '';
  $('stScore').textContent = fmt(p.bestScore);
  $('stLevel').textContent = String(p.bestLevel);
  $('stKills').textContent = fmt(p.totalKills);
  $('stGames').textContent = fmt(p.gamesPlayed);
}
function openProfile() { fillProfile(); openModal('profile'); }

// ---------------------------------------------------------------- global leaderboard
async function loadBoard() {
  const list = $('boardList'), msg = $('boardMsg');
  msg.textContent = 'Loading…'; list.innerHTML = '';
  try {
    const rows = await Acc.fetchBoard();
    const me = Acc.state.profile ? Acc.state.profile.username.toLowerCase() : '';
    list.innerHTML = rows.map((r, i) => `<li class="${r.username.toLowerCase() === me ? 'me' : ''}"><i>${i + 1}</i><span>${esc(r.username)}${r.verified ? VERIFIED : ''}</span><b>Lv ${r.level}</b></li>`).join('');
    msg.textContent = rows.length ? '' : 'Nobody is on the board yet. Sign in and play FFA Online to be the first!';
  } catch (err) {
    msg.textContent = err && err.code === 'app/disabled' ? 'The leaderboard needs accounts, which are not set up on this copy of the game.'
      : err && err.code === 'permission-denied' ? 'The database refused that. Publish the leaderboard rules from firestore-rules-additions.txt.' : 'Could not load the leaderboard. Check your connection.';
  }
}
function openBoard() { openModal('board'); loadBoard(); }
$('profLogout').addEventListener('click', async () => { try { await Acc.logOut(); closeModal('profile'); } catch (err) { toast(Acc.friendlyError(err)); } });


// ---------------------------------------------------------------- owner panel (only for the account with the "owner" staff role)
let ownCur = null;
function ownMsg(text, ok = false) { const el = $('ownMsg'); el.textContent = text; el.classList.toggle('ok', ok); }
async function ownFind(name) {
  ownMsg('');
  try {
    ownCur = await Acc.owner.find(name);
    const isOwner = ownCur.role === 'owner';
    $('ownResult').classList.remove('hidden');
    $('ownUser').innerHTML = esc(ownCur.username) + (ownCur.verified ? VERIFIED : '');
    $('ownRole').value = isOwner ? '' : ownCur.role;
    $('ownRole').disabled = isOwner;
    $('ownVerified').checked = ownCur.verified;
    $('ownRoleNote').textContent = isOwner ? 'This is an owner account. Its role can only be changed in the Firebase console.' : '';
  } catch (err) {
    ownCur = null;
    $('ownResult').classList.add('hidden');
    ownMsg(Acc.friendlyError(err));
  }
}
function ownList(box, rows) {
  box.innerHTML = '';
  if (!rows.length) { box.innerHTML = '<p class="small-note">Nobody yet.</p>'; return; }
  for (const r of rows) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'own-row';
    b.dataset.name = r.name;
    b.innerHTML = `<span>${esc(r.label || r.name)}</span>${r.tag ? `<i class="pill role-${esc(r.tag)}">${esc(r.tag)}</i>` : ''}`;
    box.appendChild(b);
  }
}
async function ownRefresh() {
  try {
    const [st, vr] = await Promise.all([Acc.owner.listStaff(), Acc.owner.listVerified()]);
    ownList($('ownStaff'), st.map((s) => ({ name: s.name, tag: s.role })));
    ownList($('ownVerList'), vr.map((v) => ({ name: v.name, label: v.username })));
  } catch (err) { ownMsg(Acc.friendlyError(err)); }
}
function openOwner() { openModal('owner'); ownMsg(''); ownRefresh(); }
$('ownFind').addEventListener('submit', (e) => { e.preventDefault(); ownFind($('ownName').value); });
$('ownSave').addEventListener('click', async () => {
  if (!ownCur) return;
  const who = ownCur;
  $('ownSave').disabled = true;
  try {
    await Acc.owner.save(who, { role: $('ownRole').value, verified: $('ownVerified').checked });
    await ownFind(who.username);
    ownMsg(`Saved changes for ${who.username}.`, true);
    ownRefresh();
  } catch (err) { ownMsg(Acc.friendlyError(err)); }
  finally { $('ownSave').disabled = false; }
});
for (const id of ['ownStaff', 'ownVerList']) $(id).addEventListener('click', (e) => { const r = e.target.closest('.own-row'); if (r) { $('ownName').value = r.dataset.name; ownFind(r.dataset.name); } });

// ---------------------------------------------------------------- death screen
export async function runEnded(run) {
  const msg = $('deadSave'), btn = $('deadSignin');
  if (Acc.state.profile) {
    btn.classList.add('hidden');
    msg.textContent = 'Saving…';
    const r = await Acc.saveProgress(run, true);
    const p = Acc.state.profile;
    msg.textContent = r === 'saved' ? `Saved to ${p.username} · Best score ${fmt(p.bestScore)}`
      : r === 'pending' ? 'Saved on this device. It will sync when you are back online.'
      : 'Could not save this run. Check your connection.';
  } else {
    msg.textContent = 'You are playing as a guest, so this run is not saved.';
    btn.classList.remove('hidden');
  }
}

// ---------------------------------------------------------------- reacting to account changes
function onAcc(s) {
  renderAcct();
  renderIdentity();
  const uid = s.profile && s.user ? s.user.uid : null;
  if (uid && uid !== prevUid) toast(`Signed in as ${s.profile.username}`);
  else if (!uid && prevUid) toast('Signed out');
  prevUid = uid;
  if (s.profile && !modals.auth.classList.contains('hidden')) closeModal('auth');
  if (s.profile && !modals.profile.classList.contains('hidden')) fillProfile();
  $('navOwner').classList.toggle('hidden', !Acc.can('owner'));
  if (!Acc.can('owner') && !modals.owner.classList.contains('hidden')) closeModal('owner');
  if (s.needsUsername && !askedUsername) { askedUsername = true; openAuth('username', 'Almost done. Pick the name other players will see.'); }
  const deadShown = !$('dead').classList.contains('hidden');
  if (deadShown && s.profile && !$('deadSignin').classList.contains('hidden')) {
    $('deadSignin').classList.add('hidden');
    $('deadSave').textContent = `Signed in as ${s.profile.username}. Your next run will be saved.`;
  }
}

// ---------------------------------------------------------------- start up
export function init(callbacks) {
  cb = Object.assign(cb, callbacks);
  renderModes();
  $('playForm').addEventListener('submit', (e) => { e.preventDefault(); showModes(); });
  $('modeBack').addEventListener('click', showMain);
  $('acct').addEventListener('click', (e) => {
    const a = e.target.closest('[data-act]');
    if (!a) return;
    if (a.dataset.act === 'profile') openProfile(); else openAuth(a.dataset.act === 'username' ? 'username' : 'login');
  });
  $('whoLine').addEventListener('click', (e) => { if (e.target.closest('[data-act=signin]')) openAuth('signup', 'Create an account to save your username, score and kills.'); });
  $('deadSignin').addEventListener('click', () => openAuth('login'));
  $('navHow').addEventListener('click', () => openModal('how'));
  $('navStats').addEventListener('click', () => (Acc.state.profile ? openProfile() : openAuth('signup', 'Create an account to track your stats.')));
  $('navBoard').addEventListener('click', openBoard);
  $('boardRefresh').addEventListener('click', loadBoard);
  $('navSettings').addEventListener('click', () => cb.onSettings());
  $('navOwner').addEventListener('click', openOwner);
  for (const el of document.querySelectorAll('[data-close]')) el.addEventListener('click', () => closeModal(el.dataset.close));
  for (const k of ['profile', 'how', 'board']) modals[k].addEventListener('click', (e) => { if (e.target === modals[k]) closeModal(k); });
  Acc.onChange(onAcc);
  Acc.init();
  if (!cb.isTouch()) $('nameInput').focus();
}
