// The page: picks a theme, moves around the drawing, and opens people.
import { createFamily } from './model.js';
import { drawDiagram } from './diagram.js';
import { drawOlive, loadOlive } from './olive.js';
import { fillProfile, fullName } from './profile.js';
import { makePdf, printDrawing } from './export.js';
import { t } from './text.js';

const $ = id => document.getElementById(id), map = $('map');
const smallScreen = /Android|iPhone|iPad/i.test(navigator.userAgent);
let family, theme = 'olive', focus = '', sel = '', folded = new Set(), drawn = null, V = { x: 0, y: 0, k: 1 }, printing = false;

/* ---------- drawing ---------- */

const other = id => family.get(id)?.name || '';
function texts(f) {
  const p = family.get(f.i), name = f.i === family.root.id ? `${p.name} ${family.family}`.trim() : fullName(family, p);
  return { title: t.familyTree(name), full: name };
}
function draw() {
  const f = family.node(focus);
  drawn = theme === 'olive' ? drawOlive({ map, f, nameOf: other, texts, small_screen: smallScreen }) : drawDiagram({ map, family, folded });
  $('up').hidden = $('top').hidden = theme !== 'olive' || !f.p;
  $('olive').setAttribute('aria-pressed', theme === 'olive'); $('diagram').setAttribute('aria-pressed', theme === 'diagram');
  mark(); view();
}
async function setTheme(next, id) {
  if (next === 'olive') {
    if (id && family.node(id).k.length) focus = id;
    say(t.drawing);
    try { await loadOlive(); } catch { next = 'diagram'; say(t.oliveFailed); }
    await new Promise(r => setTimeout(r, 30));
  }
  theme = next; draw(); fit(); if ($('toast').textContent === t.drawing) hush();
}

/* ---------- moving around ---------- */

function view() { if (printing) drawn.g.removeAttribute('transform'); else drawn.g.setAttribute('transform', `translate(${V.x} ${V.y}) scale(${V.k})`); }
function fit() {
  const w = map.clientWidth, h = map.clientHeight, b = drawn.box, k = Math.min(w / (b[2] - b[0]), h / (b[3] - b[1]), 2);
  V = { k, x: w / 2 - k * (b[0] + b[2]) / 2, y: h / 2 - k * (b[1] + b[3]) / 2 }; view();
}
function zoom(by, cx = map.clientWidth / 2, cy = map.clientHeight / 2) {
  const k = Math.max(.08, Math.min(5, V.k * by)), r = k / V.k; V = { k, x: cx - (cx - V.x) * r, y: cy - (cy - V.y) * r }; view();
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
  draw(); const k = Math.max(V.k, 1.1); V = { k, x: map.clientWidth / 2 - n.x * k, y: map.clientHeight / 2 - n.y * k }; view();
}

const touches = new Map(); let moved = 0, apart = null;
map.addEventListener('pointerdown', e => { if (!touches.size) moved = 0; touches.set(e.pointerId, [e.clientX, e.clientY]); apart = null; });
addEventListener('pointermove', e => {
  const a = touches.get(e.pointerId); if (!a) return; const b = [e.clientX, e.clientY]; touches.set(e.pointerId, b);
  if (touches.size === 1) { moved += Math.abs(b[0] - a[0]) + Math.abs(b[1] - a[1]); if (moved > 5) { V.x += b[0] - a[0]; V.y += b[1] - a[1]; view(); } return; }
  moved = 99; const [p, q] = [...touches.values()], d = Math.hypot(p[0] - q[0], p[1] - q[1]), r = map.getBoundingClientRect();
  if (apart) zoom(d / apart, (p[0] + q[0]) / 2 - r.left, (p[1] + q[1]) / 2 - r.top); apart = d;
});
for (const k of ['pointerup', 'pointercancel']) addEventListener(k, e => { touches.delete(e.pointerId); apart = null; });
map.addEventListener('wheel', e => { e.preventDefault(); const r = map.getBoundingClientRect(); zoom(e.deltaY < 0 ? 1.18 : 1 / 1.18, e.clientX - r.left, e.clientY - r.top); }, { passive: false });
map.addEventListener('click', e => { if (moved > 5) return; const n = e.target.closest('.n'); sel = n ? n.dataset.i : ''; mark(); });
map.addEventListener('dblclick', e => { const n = e.target.closest('.n'); if (n) openProfile(n.dataset.i); });

/* ---------- the chosen person ---------- */

function button(text, cls, fn) { const b = document.createElement('button'); b.type = 'button'; b.className = cls; b.textContent = text; b.onclick = fn; return b; }
function mark() {
  map.querySelectorAll('.n.sel').forEach(e => e.classList.remove('sel')); const bar = $('chosen'); bar.textContent = '';
  const n = family.node(sel);
  if (!n) { const s = document.createElement('span'); s.className = 'quiet'; s.textContent = `${t.hint} ${t.people(family.people.size)}`; bar.append(s); return; }
  map.querySelectorAll(`.n[data-i="${CSS.escape(n.i)}"]`).forEach(e => e.classList.add('sel'));
  const s = document.createElement('strong'); s.textContent = fullName(family, family.get(n.i)); bar.append(s, button(t.profile, 'main', () => openProfile(n.i)));
  if (n.k.length && !(theme === 'olive' && n.i === focus)) bar.append(button(t.branch, '', () => setTheme('olive', n.i)));
  if (theme === 'diagram' && n.k.length && n.p) bar.append(button(folded.has(n.i) ? t.unfold(n.size - 1) : t.fold, '', () => { folded.has(n.i) ? folded.delete(n.i) : folded.add(n.i); draw(); }));
}

/* ---------- profiles: each has its own address, so Back works and a link can be sent ---------- */

const inAddress = () => decodeURIComponent((location.hash.match(/^#person=(.+)$/) || [])[1] || '');
function openProfile(id) { if (inAddress() === String(id)) showProfile(); else location.hash = `person=${encodeURIComponent(id)}`; }
function showProfile() {
  let p; try { p = family.get(inAddress()); } catch { /* a broken address opens nobody */ }
  const d = $('profile'); if (!p) { if (d.open) d.close(); return; }
  fillProfile($('who'), family, p, { open: openProfile, show: id => { closeProfile(); goTo(id); }, enlarge });
  if (!d.open) d.showModal(); $('who').scrollTop = 0; $('who-name').focus();
}
addEventListener('hashchange', showProfile);
function clearAddress() { if (!$('profile').open && location.hash) history.pushState(null, '', location.pathname + location.search); }
function closeProfile() { $('profile').close(); clearAddress(); }
$('profile').addEventListener('close', clearAddress); // the Escape key closes it without our buttons
function enlarge(x, alt) { $('big').src = x.src; $('big').alt = alt; $('caption').textContent = x.caption || ''; $('picture').showModal(); }
for (const d of document.querySelectorAll('dialog')) {
  const close = d.id === 'profile' ? closeProfile : () => d.close();
  d.querySelector('.close').onclick = close; d.querySelector('.close').textContent = t.close;
  d.addEventListener('click', e => { if (e.target === d) close(); });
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
for (const [id, word] of Object.entries({ olive: t.olive, diagram: t.diagram, fit: t.fit, up: t.up, top: t.top, numbers: t.hideNumbers, pdf: t.pdf, print: t.print })) $(id).textContent = word;
$('zoomIn').ariaLabel = t.zoomIn; $('zoomOut').ariaLabel = t.zoomOut; $('find').placeholder = $('find').ariaLabel = t.search; $('themes').ariaLabel = t.theme;
document.documentElement.dir = t.dir;
$('olive').onclick = () => setTheme('olive', sel); $('diagram').onclick = () => setTheme('diagram');
$('zoomIn').onclick = () => zoom(1.4); $('zoomOut').onclick = () => zoom(1 / 1.4);
$('fit').onclick = () => { if (theme === 'diagram' && folded.size) { folded.clear(); draw(); } fit(); };
$('up').onclick = () => setTheme('olive', family.node(focus).p); $('top').onclick = () => setTheme('olive', family.root.id);
$('numbers').onclick = () => { $('numbers').textContent = map.classList.toggle('nonum') ? t.showNumbers : t.hideNumbers; };
$('pdf').onclick = async () => {
  $('pdf').disabled = true; say(t.making); const file = await makePdf(map, drawn.box, drawn.probe); $('pdf').disabled = false;
  if (!file) return say(t.pdfFailed);
  const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = `${family.title}.pdf`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); say(t.saved);
};
$('print').onclick = () => { const was = sel; printDrawing(map, drawn.box, () => { printing = true; sel = ''; mark(); view(); }, () => { printing = false; sel = was; mark(); view(); }); };
let wait; addEventListener('resize', () => { clearTimeout(wait); wait = setTimeout(() => { if (drawn && !printing) fit(); }, 200); });

/* ---------- start ---------- */

try {
  const r = await fetch('data/sample.json', { cache: 'no-cache' }); if (!r.ok) throw new Error(`data answered ${r.status}`);
  family = createFamily(await r.json()); focus = family.root.id; document.title = family.title; $('title').textContent = family.title;
  await setTheme('olive'); showProfile();
} catch (e) { console.error(e); $('chosen').textContent = e.person ? t.dataFailed(e.person) : t.loadFailed; }
