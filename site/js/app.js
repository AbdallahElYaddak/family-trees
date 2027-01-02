// The page: picks a theme, moves around the drawing, and opens people.
import { SCRIPT } from './version.js';
import { createFamily, drawnName } from './model.js';
import { drawDiagram } from './diagram.js';
import { drawOlive, loadOlive } from './olive.js';
import { fillProfile, fullName } from './profile.js';
import { makePdf, printDrawing } from './export.js';
import { createSession, goodTree } from './session.js';
import { createEditor } from './editor.js';
import { createFaces } from './faces.js';
import { button } from './dom.js';
import { t } from './text.js';

const $ = id => document.getElementById(id), map = $('map');
const smallScreen = /Android|iPhone|iPad/i.test(navigator.userAgent);
let family, theme = 'olive', focus = '', sel = '', folded = new Set(), drawn = null, V = { x: 0, y: 0, k: 1 }, printing = false;
let couples = false; try { couples = localStorage.getItem('couples') === 'yes'; } catch { /* blocked */ }
let withFaces = true; try { withFaces = localStorage.getItem('faces') !== 'no'; } catch { /* blocked */ }
const NAMES = { real: 'namesReal', nick: 'namesNick', own: 'namesOwn' }; let names = 'own'; try { const n = localStorage.getItem('names'); if (Object.hasOwn(NAMES, n)) names = n; } catch { /* blocked */ }
let fullRibbon = false; try { fullRibbon = localStorage.getItem('ribbon') === 'full'; } catch { /* blocked */ }
const faces = createFaces({ ask: ids => session.smalls(ids), picture: id => session.photo(id), add: list => session.addSmalls(list) });
const face = id => withFaces ? faces.of(family.get(id)?.photo) : '';

/* ---------- drawing ---------- */

/** The name in a circle or a box. */
const nameIn = id => { const p = family.get(id); return p ? drawnName(p, names) : ''; };
function texts(f) {
  const p = family.get(f.i), name = f.i === family.root.id ? `${p.name} ${family.family}`.trim() : fullName(family, p);
  return { title: t.familyTree(name), full: fullRibbon || nameIn(p.id) === p.name ? name : nameIn(p.id) }; // the plaque always has the real name; a nickname stands alone on the ribbon
}
function draw() {
  const f = family.node(focus); for (const n of family.nodes.values()) n.n = nameIn(n.i);
  drawn = theme === 'olive' ? drawOlive({ map, f, nameOf: nameIn, texts, small_screen: smallScreen, face, spouses: family.spouses(f.i), unknown: t.nobody }) : drawDiagram({ map, family, folded, couples, face, nameOf: nameIn });
  const none = ![...family.people.values()].some(p => drawnName(p, 'nick') !== p.name); $('names').hidden = none; $('ribbon').hidden = none || theme !== 'olive'; $('ribbonNick').setAttribute('aria-pressed', !fullRibbon); $('ribbonFull').setAttribute('aria-pressed', fullRibbon);
  for (const [k, id] of Object.entries(NAMES)) $(id).setAttribute('aria-pressed', k === names);
  $('up').hidden = $('top').hidden = theme !== 'olive' || !f.p;
  $('couples').hidden = theme !== 'diagram'; $('alone').setAttribute('aria-pressed', !couples); $('married').setAttribute('aria-pressed', couples);
  $('olive').setAttribute('aria-pressed', theme === 'olive'); $('diagram').setAttribute('aria-pressed', theme === 'diagram');
  mark(); view();
}
/** The photos come after the tree is on the screen, which never waits for them. */
async function loadFaces() {
  const ids = session && smalls ? [...family.people.values()].map(p => p.photo).filter(Boolean) : []; $('faces').hidden = !ids.length; $('faces').textContent = withFaces ? t.hideFaces : t.showFaces;
  if (!withFaces || !ids.length) return;
  await faces.load(ids, role === 'admin', () => { if (family && drawn && !printing) draw(); });
}
/** Children, or a marriage without any: then the olive tree has something to show. */
const hasBranch = n => Boolean(n) && (n.k.length > 0 || family.families(n.i).some(m => !m.children.length));
async function setTheme(next, id) {
  if (next === 'olive') {
    if (id && hasBranch(family.node(id))) focus = id;
    say(t.drawing);
    try { await loadOlive(); } catch { next = 'diagram'; say(t.oliveFailed); }
    await new Promise(r => setTimeout(r, 30));
  }
  theme = next; draw(); fit(); if ($('toast').textContent === t.drawing) hush();
}

/* ---------- moving around ---------- */

function view() { if (printing) drawn.g.removeAttribute('transform'); else drawn.g.setAttribute('transform', `translate(${V.x} ${V.y}) scale(${V.k})`); }
let whole = true; // the whole tree is on the screen, and nobody has moved it since
function fit() {
  whole = true; const w = map.clientWidth, h = map.clientHeight, b = drawn.box, k = Math.min(w / (b[2] - b[0]), h / (b[3] - b[1]), 2);
  V = { k, x: w / 2 - k * (b[0] + b[2]) / 2, y: h / 2 - k * (b[1] + b[3]) / 2 }; view();
}
function zoom(by, cx = map.clientWidth / 2, cy = map.clientHeight / 2) {
  whole = false; const k = Math.max(.08, Math.min(5, V.k * by)), r = k / V.k; V = { k, x: cx - (cx - V.x) * r, y: cy - (cy - V.y) * r }; view();
}
/** Brings a person into view: in the olive tree by drawing the right branch, in the diagram by unfolding and centring. */
async function goTo(id) {
  const n = family.node(id); if (!n) return openProfile(id);
  sel = n.i;
  if (theme === 'olive') {
    const p = family.node(n.p), seen = n.i === focus || n.p === focus || (p && p.p === focus);
    if (!seen) focus = p ? p.p || p.i : n.i;
    return setTheme('olive');
  }
  for (let q = family.node(n.p); q; q = family.node(q.p)) folded.delete(q.i);
  draw(); whole = false; const k = Math.max(V.k, 1.1); V = { k, x: map.clientWidth / 2 - n.x * k, y: map.clientHeight / 2 - n.y * k }; view();
}

const touches = new Map(); let moved = 0, apart = null;
map.addEventListener('pointerdown', e => { if (!touches.size) moved = 0; touches.set(e.pointerId, [e.clientX, e.clientY]); apart = null; });
addEventListener('pointermove', e => {
  const a = touches.get(e.pointerId); if (!a) return; const b = [e.clientX, e.clientY]; touches.set(e.pointerId, b);
  if (touches.size === 1) { moved += Math.abs(b[0] - a[0]) + Math.abs(b[1] - a[1]); if (moved > 5) { whole = false; V.x += b[0] - a[0]; V.y += b[1] - a[1]; view(); } return; }
  moved = 99; const [p, q] = [...touches.values()], d = Math.hypot(p[0] - q[0], p[1] - q[1]), r = map.getBoundingClientRect();
  if (apart) zoom(d / apart, (p[0] + q[0]) / 2 - r.left, (p[1] + q[1]) / 2 - r.top); apart = d;
});
for (const k of ['pointerup', 'pointercancel']) addEventListener(k, e => { touches.delete(e.pointerId); apart = null; });
map.addEventListener('wheel', e => { e.preventDefault(); const r = map.getBoundingClientRect(); zoom(e.deltaY < 0 ? 1.18 : 1 / 1.18, e.clientX - r.left, e.clientY - r.top); }, { passive: false });
map.addEventListener('click', e => { if (moved > 5) return; const n = e.target.closest('.n'); sel = n ? n.dataset.i : ''; mark(); });
map.addEventListener('dblclick', e => { const n = e.target.closest('.n'); if (n) openProfile(n.dataset.i); });

/* ---------- the chosen person ---------- */

function mark() {
  map.querySelectorAll('.n.sel').forEach(e => e.classList.remove('sel')); const bar = $('chosen'); bar.textContent = '';
  const p = family.get(sel), n = family.node(sel); // someone from outside has no place of their own, so no n
  if (!p) { const s = document.createElement('span'); s.className = 'quiet'; s.textContent = `${t.hint} ${t.people(family.people.size)}`; bar.append(s); return; }
  map.querySelectorAll(`.n[data-i="${CSS.escape(p.id)}"]`).forEach(e => e.classList.add('sel'));
  const s = document.createElement('strong'); s.textContent = fullName(family, p); bar.append(s, button(t.profile, 'main', () => openProfile(p.id))); if (!n) return;
  if (hasBranch(n) && !(theme === 'olive' && n.i === focus)) bar.append(button(t.branch, '', () => setTheme('olive', n.i)));
  if (theme === 'diagram' && n.k.length && n.p) bar.append(button(folded.has(n.i) ? t.unfold(n.size - 1) : t.fold, '', () => { folded.has(n.i) ? folded.delete(n.i) : folded.add(n.i); draw(); }));
}

/* ---------- profiles: each has its own address, so Back works and a link can be sent ---------- */

const address = () => new URLSearchParams(location.hash.slice(1)), inAddress = () => address().get('person') || '';
const tree = address().get('tree') || ''; // '' shows the made-up family
function addressWith(person) { const a = new URLSearchParams(); if (tree) a.set('tree', tree); if (person) a.set('person', person); return a.toString(); }
/* Pictures asked for since the page was opened. They are kept nowhere else on the device. */
const pictures = new Map();
function picture(id) {
  if (!pictures.has(id)) { const asked = session.photo(id); pictures.set(id, asked); asked.catch(() => { if (pictures.get(id) === asked) pictures.delete(id); }); }
  return pictures.get(id);
}
function openProfile(id) { if (inAddress() === String(id)) showProfile(); else location.hash = addressWith(id); }
function showProfile(again) {
  const p = family?.get(inAddress()), at = $('who').scrollTop; // an unknown number opens nobody
  const d = $('profile'); if (!p) { if (d.open) d.close(); return; }
  fillProfile($('who'), family, p, { portrait: session && p.photo ? picture(p.photo) : undefined, calendar, calendarSwitch: () => calendarSwitch(true), open: openProfile, show: id => { closeProfile(); goTo(id); }, enlarge, actions: editor ? editor.actions(p) : [], marriageActions: m => editor ? editor.marriageActions(p, m) : [] });
  if (again && d.open) { $('who').scrollTop = at; return; } // the same person with newer facts
  if (!d.open) d.showModal(); $('who').scrollTop = 0; $('who-name').focus();
}
addEventListener('hashchange', () => { if ((address().get('tree') || '') !== tree) location.reload(); else showProfile(); });
function clearAddress() { if (!$('profile').open && inAddress()) history.pushState(null, '', location.pathname + location.search + (tree ? `#${addressWith()}` : '')); }
function closeProfile() { $('profile').close(); clearAddress(); }
$('profile').addEventListener('close', clearAddress); // the Escape key closes it without our buttons
function enlarge(x, alt) { $('big').src = x.src; $('big').alt = alt; $('caption').textContent = x.caption || ''; $('picture').showModal(); }
for (const d of document.querySelectorAll('dialog')) {
  const close = d.id === 'profile' ? closeProfile : d.id === 'door' ? () => { if (family) { d.close(); leaveDoor(); } } : () => d.close();
  d.querySelector('.close').onclick = close; d.querySelector('.close').textContent = t.close;
  d.addEventListener('click', e => { if (e.target === d) close(); });
}

/* ---------- the calendar dates are shown in ---------- */

let calendar = 'g';
const chosenCalendar = () => { try { const c = localStorage.getItem('calendar'); return c === 'g' || c === 'h' ? c : ''; } catch { return ''; } };
function calendarSwitch(inProfile) {
  const s = document.createElement('div'); s.className = 'switch'; s.setAttribute('role', 'group'); s.ariaLabel = t.calendar;
  for (const c of ['g', 'h']) { const b = button(t.calendars[c].sign, '', () => setCalendar(c, inProfile)); b.ariaLabel = t.calendars[c].name; b.setAttribute('aria-pressed', c === calendar); s.append(b); }
  return s;
}
function showCalendar(c) { calendar = c; $('calendars').replaceChildren(calendarSwitch()); }
/** Every date changes at once. The choice is this person's own, and this device keeps it. */
function setCalendar(c, inProfile) {
  try { localStorage.setItem('calendar', c); } catch { /* blocked: it holds until the page is closed */ }
  showCalendar(c); showProfile(true); (inProfile ? $('who') : $('calendars')).querySelector('.switch [aria-pressed=true]')?.focus();
}

/* ---------- search ---------- */

let found = [];
function look() {
  const box = $('found'), q = $('find').value.trim(); found = family.search(q).slice(0, 30); box.textContent = ''; box.hidden = !q;
  if (q && !found.length) { const s = document.createElement('p'); s.className = 'quiet'; s.textContent = t.nothing; box.append(s); }
  box.append(...found.map(p => button(fullName(family, p), '', () => pick(p))));
}
function pick(p) { $('found').hidden = true; $('find').value = ''; goTo(p.id); }
$('find').oninput = look; $('find').onfocus = look;
$('find').onkeydown = e => { if (e.key === 'Enter' && found.length && !$('found').hidden) pick(found[0]); if (e.key === 'Escape') $('found').hidden = true; if (e.key === 'ArrowDown') { e.preventDefault(); $('found').querySelector('button')?.focus(); } };
$('found').onkeydown = e => {
  if (e.key === 'Escape') { $('found').hidden = true; $('find').focus(); }
  const to = { ArrowDown: 'nextElementSibling', ArrowUp: 'previousElementSibling' }[e.key]; if (to) { e.preventDefault(); (document.activeElement[to] || $('find')).focus(); }
};
addEventListener('pointerdown', e => { if (!e.target.closest('.search')) $('found').hidden = true; });

/* ---------- buttons ---------- */

let timer; const hush = () => $('toast').classList.remove('on');
function say(s) { $('toast').textContent = s; $('toast').classList.add('on'); clearTimeout(timer); timer = setTimeout(hush, 4500); }
for (const [id, word] of Object.entries({ olive: t.olive, diagram: t.diagram, alone: t.alone, married: t.withSpouses, fit: t.fit, up: t.up, top: t.top, numbers: t.hideNumbers, pdf: t.pdf, print: t.print, more: t.options, help: t.help, less: t.close, 'options-title': t.options, 'for-view': t.forView, 'for-paper': t.forPaper, 'calendar-name': t.calendar, ribbonNick: t.ribbonNick, ribbonFull: t.ribbonFull })) $(id).textContent = word;
$('zoomIn').ariaLabel = t.zoomIn; $('zoomOut').ariaLabel = t.zoomOut; $('find').placeholder = $('find').ariaLabel = t.search; $('themes').ariaLabel = t.theme;
$('for-tree').querySelector('h3').textContent = t.forTree;
for (const [id, word] of Object.entries({ names: t.names, ribbon: t.ribbon, couples: t.couples })) { $(id).querySelector('span').textContent = word; $(id).querySelector('.switch').ariaLabel = word; }
document.documentElement.dir = t.dir;
$('olive').onclick = () => setTheme('olive', sel); $('diagram').onclick = () => setTheme('diagram');
for (const [id, on] of [['alone', false], ['married', true]]) $(id).onclick = () => { couples = on; try { localStorage.setItem('couples', on ? 'yes' : 'no'); } catch { /* blocked: it holds until the page is closed */ } draw(); fit(); };
$('zoomIn').onclick = () => zoom(1.4); $('zoomOut').onclick = () => zoom(1 / 1.4);
$('fit').onclick = () => { if (theme === 'diagram' && folded.size) { folded.clear(); draw(); } fit(); };
$('up').onclick = () => setTheme('olive', family.node(focus).p); $('top').onclick = () => setTheme('olive', family.root.id);
$('numbers').onclick = () => { $('numbers').textContent = map.classList.toggle('nonum') ? t.showNumbers : t.hideNumbers; };
for (const [k, id] of Object.entries(NAMES)) { $(id).textContent = t.namesAs[k]; $(id).onclick = () => { names = k; try { localStorage.setItem('names', k); } catch { /* blocked: it holds until the page is closed */ } draw(); }; }
for (const [id, on] of [['ribbonNick', false], ['ribbonFull', true]]) $(id).onclick = () => { fullRibbon = on; try { localStorage.setItem('ribbon', on ? 'full' : 'nick'); } catch { /* blocked: it holds until the page is closed */ } draw(); };
/** The panel takes its room from the tree, which stays in the middle of what is left. */
function options(open) {
  const w = map.clientWidth, h = map.clientHeight; $('options').hidden = !open; $('more').setAttribute('aria-expanded', open); if (!drawn) return;
  if (whole) fit(); else { V.x += (map.clientWidth - w) / 2; V.y += (map.clientHeight - h) / 2; view(); }
}
$('more').onclick = () => { options($('options').hidden); if (!$('options').hidden) $('options-title').focus({ preventScroll: true }); };
$('less').onclick = () => { options(false); $('more').focus(); }; $('options').onkeydown = e => { if (e.key === 'Escape') $('less').click(); };
$('faces').onclick = () => { withFaces = !withFaces; try { localStorage.setItem('faces', withFaces ? 'yes' : 'no'); } catch { /* blocked: it holds until the page is closed */ } draw(); loadFaces().catch(console.error); };
$('pdf').onclick = async () => {
  $('pdf').disabled = true; say(t.making); const file = await makePdf(map, drawn.box, drawn.probe); $('pdf').disabled = false;
  if (!file) return say(t.pdfFailed);
  const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = `${family.title}.pdf`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); say(t.saved);
};
$('print').onclick = () => { const was = sel; printDrawing(map, drawn.box, () => { printing = true; sel = ''; mark(); view(); }, () => { printing = false; sel = was; mark(); view(); }); };
let wait; addEventListener('resize', () => { clearTimeout(wait); wait = setTimeout(() => { if (drawn && !printing) fit(); }, 200); });

/* ---------- showing a tree ---------- */

let shown = '', role = '', photos = false, smalls = false, contact = false, drawAs = false, cloning = '', clonePhones = false, editor = null, session = null;
async function use(data) {
  const text = JSON.stringify(data); if (text === shown) return;
  family = createFamily(data); shown = text; photos = Boolean(data.photos); smalls = Boolean(data.smalls); contact = Boolean(data.contact); drawAs = Boolean(data.drawAs); clonePhones = Boolean(data.clonePhones); cloning = tree && data.clone || ''; role = tree ? data.role || '' : ''; document.title = $('title').textContent = family.title; showCalendar(chosenCalendar() || (data.calendar === 'h' ? 'h' : 'g'));
  if (!family.node(focus)) focus = family.root.id; if (!family.get(sel)) sel = ''; folded = new Set([...folded].filter(id => family.node(id)));
  if (drawn) { draw(); if (theme === 'olive') fit(); } else await setTheme('olive');
  showProfile(true);
}
async function show(data) {
  try { await use(data); } catch (e) { console.error(e); $('chosen').textContent = $('door-error').textContent = e.person ? t.dataFailed(e.person) : t.loadFailed; }
}

/* ---------- a private tree ---------- */

let turn = 0, entering = null; // entering: what waits for a sign-in
const nameOf = id => { const p = family?.get(id); return p ? fullName(family, p) : `${t.number} ${id}`; };
function buttons() {
  $('refresh').hidden = !session; $('manage').hidden = role !== 'admin'; $('account').hidden = !session; $('clone').hidden = !role || !cloning; $('for-tree').hidden = !session; $('more').textContent = t.options;
  if (!session) return;
  const waiting = JSON.parse(shown || '{}').waiting; $('manage').textContent = waiting ? `${t.manage} (${waiting})` : t.manage; if (waiting) $('more').textContent = `${t.options} (${waiting})`;
  $('account').textContent = session.token() || session.copy()?.email ? t.signOut : t.signIn;
}
function notice(text, action) { const n = $('notice'); n.textContent = ''; n.hidden = !text; if (text) n.append(text, ' ', ...(action ? [action] : [])); }
function accepted(data) { session.keep(data); notice(''); if ($('door').open && !entering) $('door').close('in'); const p = show(data).then(() => { if (family) loadFaces().catch(console.error); if ($('profile').open && family?.get(inAddress())?.photo && !$('who').querySelector('.face img')) showProfile(true); }); buttons(); return p; }
/** Takes the tree off the screen: someone else signed in here, or this person was removed. */
function forget() { pictures.clear(); faces.clear(); $('faces').hidden = $('names').hidden = $('ribbon').hidden = true; options(false); family = drawn = null; shown = role = ''; for (const d of document.querySelectorAll('dialog[open]')) if (d.id !== 'door') d.close(); map.textContent = $('chosen').textContent = $('title').textContent = ''; document.title = t.private; buttons(); }

async function refresh(asked) {
  const n = ++turn, b = $('refresh'); b.disabled = true; b.textContent = t.refreshing; if (!family) $('chosen').textContent = t.opening;
  try { const data = await session.refresh(); if (n === turn) { await accepted(data); if (asked) say(t.refreshed); } }
  catch (e) {
    if (n !== turn) return; if (!e.code) console.error(e);
    const copy = session.copy(), since = copy && t.savedCopy(new Date(copy.at).toLocaleString('ar-u-nu-latn', { dateStyle: 'medium', timeStyle: 'short' }));
    if (e.code === 'not_allowed' && session.token()) { const who = session.email(); session.signOut(); forget(); openDoor(t.notInvited(who)); }
    else if (/^(not_allowed|bad_sign_in|sign_in_expired)$/.test(e.code)) { if (!family || asked) openDoor(); else notice(`${since} ${t.signInToRefresh}`, button(t.signIn, '', () => openDoor())); }
    else if (family) notice(`${since} ${t.refused(e, nameOf)}`); else openDoor(t.refused(e, nameOf), true);
  } finally { if (n === turn) { b.disabled = false; b.textContent = t.refresh; buttons(); } }
}

function openDoor(problem = '', again = false) {
  const d = $('door'); $('door-error').textContent = problem; $('door-again').hidden = !again; d.querySelector('.close').hidden = !family; if (!d.open) d.showModal();
  session.googleButton($('google'), enter).catch(e => { if (!problem) $('door-error').textContent = t.refused(e, nameOf); $('door-again').hidden = false; });
}
function signIn() { return new Promise((ok, no) => { entering = { ok, no }; openDoor(); }); }
function enter(credential) {
  const had = session.copy(), was = entering; entering = null; session.accept(credential);
  if (had && !session.copy()) { forget(); was?.no(Object.assign(new Error(), { code: 'closed' })); } else was?.ok(); // another person: nothing the first one typed is sent
  if (family) $('door').close('in'); else { $('door-error').textContent = ''; $('google').textContent = t.opening; }
  refresh();
}
$('door').addEventListener('cancel', e => { if (!family) e.preventDefault(); });
/** What waited for the sign-in is told that it will not come. Called at once: the browser's own close event can be late. */
function leaveDoor() { if ($('door').open) return; const was = entering; entering = null; was?.no(Object.assign(new Error(), { code: 'closed' })); if (!family) openDoor($('door-error').textContent); }
$('door').addEventListener('close', leaveDoor);
$('door-again').onclick = () => { $('door-error').textContent = ''; $('door-again').hidden = true; refresh(); };
$('door-title').textContent = t.private; $('door-text').textContent = t.privateNote; $('door-again').textContent = t.again;

$('refresh').onclick = () => refresh(true); $('manage').onclick = () => editor.manage(); $('clone').textContent = t.clone; $('clone').onclick = () => editor.clone();
$('account').onclick = () => { if ($('account').textContent === t.signIn) return openDoor(); session.signOut(); location.reload(); };

/* ---------- start ---------- */

if (!tree) {
  try { const r = await fetch('data/sample.json', { cache: 'no-cache' }); if (!r.ok) throw new Error(`data answered ${r.status}`); await show(await r.json()); }
  catch (e) { console.error(e); $('chosen').textContent = t.loadFailed; }
} else if (!goodTree(tree)) $('chosen').textContent = t.badLink;
else {
  session = createSession(tree, { signIn });
  editor = createEditor({ dialog: $('panel'), body: $('panel-body'), family: () => family, role: () => role, say, picture, tree, photos: () => photos, contact: () => contact, drawAs: () => drawAs, clonePhones: () => clonePhones, cloning: () => cloning, outdated: () => session.script() < SCRIPT, link: `${location.origin}${location.pathname}#tree=${tree}`,
    call: (action, more) => session.call(action, more), done: data => { turn++; $('refresh').disabled = false; $('refresh').textContent = t.refresh; accepted(data); } });
  document.title = t.private; const copy = session.copy();
  if (copy) { await show(copy.data); if (copy.email && !session.token()) session.googleButton($('google'), enter, true).catch(() => { /* the refresh below says what is wrong */ }); }
  else if (!session.token()) openDoor();
  buttons(); refresh();
}
