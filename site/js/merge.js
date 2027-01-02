// Merging: what another tree has that this one lacks, as a list of proposed edits.
// No page in here, so it can be tested on its own. merge-box.js shows it.
//
// mine, other: { identity, people: [{ id, name, ..., origin }], marriages }, as the script's `whole` gives them.
// origin holds the trees and numbers a person had before, with a space between them.
import { norm, digits } from './model.js';
import { readList, writeList, fits } from './contact.js';

const PLAIN = ['name', 'surname', 'nickname', 'gender', 'place', 'work', 'bio', 'photo'], LISTS = { phones: 5, links: 10 }, SIDES = ['father', 'mother'];
/** Values that only make sense together. */
const TOGETHER = { born: ['born', 'bornHijri'], died: ['died', 'diedHijri'], unsure: ['unsure', 'hint'], drawAs: ['drawAs'], from: ['from', 'fromHijri'], to: ['to', 'toHijri'] };
const val = (o, k) => String(o?.[k] ?? '').trim();
const byId = tree => new Map(tree.people.map(p => [p.id, p]));
export const fresh = id => `new:${id}`;

/** Every tree and number this person is known by. */
export const origins = (p, tree) => [...new Set([...val(p, 'origin').split(/\s+/).filter(Boolean), `${tree.identity}:${p.id}`])];

/** People who are surely the same: one was copied from the other, or both from a third. The other tree's number -> this tree's. */
export function samePeople(mine, other) {
  const at = new Map(), pairs = new Map(), used = new Set();
  for (const p of mine.people) for (const o of origins(p, mine)) if (!at.has(o)) at.set(o, p.id);
  for (const p of other.people) for (const o of origins(p, other)) { const id = at.get(o); if (id && !used.has(id)) { pairs.set(p.id, id); used.add(id); break; } }
  return pairs;
}

/* ---------- people who may be the same ---------- */

function relatives(tree) {
  const people = byId(tree), children = new Map(), spouses = new Map(), put = (m, k, v) => { if (k && v) m.set(k, (m.get(k) || new Set()).add(v)); };
  for (const p of tree.people) { for (const s of SIDES) put(children, p[s], p.id); put(spouses, p.father, p.mother); put(spouses, p.mother, p.father); }
  for (const m of tree.marriages) { put(spouses, m.husband, m.wife); put(spouses, m.wife, m.husband); }
  return { people, children: id => [...children.get(id) || []], spouses: id => [...spouses.get(id) || []] };
}
const year = p => Number(/^\d{4}$/.exec(digits(val(p, 'born')))?.[0]) || 0;

/**
 * Pairs to ask about, the likeliest first, each person at most once: [{ other, mine }]. By the name and the father's name;
 * and the parents of people already paired, whatever their names. refused: `other|mine` of pairs already declined.
 */
export function mayBeSame(mine, other, pairs, refused = new Set()) {
  const a = relatives(mine), b = relatives(other), back = new Map([...pairs].map(([o, m]) => [m, o])), list = [], names = new Map();
  for (const p of mine.people) if (!back.has(p.id)) names.set(norm(p.name), [...names.get(norm(p.name)) || [], p]);
  const same = (x, y) => norm(x.name) === norm(y.name), paired = (o, m) => pairs.get(o) === m, clash = (o, m) => (pairs.has(o) || back.has(m)) && !paired(o, m);
  const score = (o, m) => {
    if (o.gender && m.gender && o.gender !== m.gender) return 0;
    let n = 0; const fo = b.people.get(o.father), fm = a.people.get(m.father), mo = b.people.get(o.mother), mm = a.people.get(m.mother);
    if (fo && fm) {
      if (clash(fo.id, fm.id) || (!paired(fo.id, fm.id) && !same(fo, fm))) return 0;
      n += paired(fo.id, fm.id) ? 4 : 2; const go = b.people.get(fo.father), gm = a.people.get(fm.father); if (go && gm && same(go, gm)) n++;
    }
    if (mo && mm) n += paired(mo.id, mm.id) ? 2 : same(mo, mm) ? 1 : 0;
    const near = (os, ms, sure) => { let k = 0; for (const x of os) for (const y of ms) { if (paired(x, y)) return sure; if (!pairs.has(x) && !back.has(y) && same(b.people.get(x), a.people.get(y))) k++; } return Math.min(k, 2); };
    n += near(b.spouses(o.id), a.spouses(m.id), 3) + near(b.children(o.id), a.children(m.id), 3);
    if (year(o) && year(m) && Math.abs(year(o) - year(m)) > 2) n -= 2;
    return n;
  };
  const offer = (o, m, n) => { if (n >= 2 && !refused.has(`${o.id}|${m.id}`)) list.push({ other: o.id, mine: m.id, n }); };
  for (const o of other.people) if (!pairs.has(o.id)) for (const m of names.get(norm(o.name)) || []) offer(o, m, score(o, m));
  for (const [o, m] of pairs) for (const s of SIDES) { const x = b.people.get(b.people.get(o)[s]), y = a.people.get(a.people.get(m)[s]); if (x && y && !pairs.has(x.id) && !back.has(y.id)) offer(x, y, 3); }
  const seen = new Set();
  return list.sort((x, y) => y.n - x.n).filter(x => { const k = [`o${x.other}`, `m${x.mine}`]; if (k.some(i => seen.has(i))) return false; k.forEach(i => seen.add(i)); return true; }).map(x => ({ other: x.other, mine: x.mine }));
}

/* ---------- the proposed edits ---------- */

/** What o has that m lacks (adds), and where they differ (differs): { key, changes, before }. */
function compare(m, o, plain, together) {
  const adds = [], differs = [], put = (list, key, changes) => list.push({ key, changes, before: Object.fromEntries(Object.keys(changes).map(k => [k, String(m[k] ?? '')])) });
  for (const k of plain) {
    const a = val(m, k), b = val(o, k); if (!b || a === b || (/^(sur)?name$/.test(k) && norm(a) === norm(b))) continue; // أحمد and احمد are one name
    put(a ? differs : adds, k, { [k]: b });
  }
  for (const k of together) {
    const two = TOGETHER[k], a = two.map(x => val(m, x)), b = two.map(x => val(o, x)); if (!b.some(Boolean) || b.every((x, i) => !x || x === a[i])) continue;
    const whole = Object.fromEntries(two.map((x, i) => [x, b[i]]).filter(([, v], i) => v !== a[i]));
    /* "Not certain" is a doubt, not a detail: a name this tree is sure of is not made doubtful without asking. And an empty drawAs is a choice too: the nickname. */
    put(k !== 'unsure' && k !== 'drawAs' && a.every((x, i) => !x || x === b[i]) ? adds : differs, k, whole);
  }
  return { adds, differs };
}
const contactKey = (k, x) => k === 'phones' ? digits(x.value).replace(/\D/g, '') : x.value.replace(/\/$/, '').toLowerCase();
const readable = (k, text) => readList(text).filter(x => fits(k, x.value)).map(x => ({ ...x, label: x.label.slice(0, 40) })), MOST = 15; // MOST: how many earlier numbers of a person are kept

/**
 * people: new ones, [{ id, key, needs }], each after its father. needs: the father it cannot come without, or ''.
 * details: [{ id, kind: 'person' | 'marriage' | 'couple', of, key, changes, before }], what this tree lacks.
 * differences: the same, where both have a value.
 * apart: how many of the other tree's people have no tie to anyone in this one; they are left out.
 */
export function proposals(mine, other, pairs) {
  const a = relatives(mine), b = relatives(other), details = [], differences = [], couple = (h, w) => mine.marriages.find(m => m.husband === h && m.wife === w);
  const reach = new Set(pairs.keys()), queue = [...reach], order = [];
  while (queue.length) { const id = queue.shift(), p = b.people.get(id); for (const x of [p.father, p.mother, ...b.spouses(id), ...b.children(id)]) if (x && b.people.has(x) && !reach.has(x)) { reach.add(x); queue.push(x); } }
  /* The line above someone who is here already hangs from that person, not from its own father. */
  const above = new Set(), up = [...pairs.keys()]; while (up.length) { const p = b.people.get(up.pop()); for (const s of SIDES) if (p[s] && b.people.has(p[s]) && !above.has(p[s])) { above.add(p[s]); up.push(p[s]); } }
  const placed = new Set(), place = p => { if (placed.has(p.id) || pairs.has(p.id) || !reach.has(p.id)) return; placed.add(p.id); const f = b.people.get(p.father); if (f) place(f); order.push({ id: p.id, key: fresh(p.id), needs: f && !pairs.has(f.id) && !above.has(p.id) ? f.id : '' }); };
  other.people.forEach(place);

  const item = (list, kind, of, x) => list.push({ id: `${kind} ${of} ${x.key}`, kind, of, ...x });
  for (const [oid, mid] of pairs) {
    const o = b.people.get(oid), m = a.people.get(mid), { adds, differs } = compare(m, o, PLAIN, ['born', 'died', 'unsure', 'drawAs']);
    for (const [k, most] of Object.entries(LISTS)) {
      const have = readList(m[k]), keys = new Set(have.map(x => contactKey(k, x))), more = readable(k, o[k]).filter(x => !keys.has(contactKey(k, x))).slice(0, Math.max(0, most - have.length));
      if (more.length) adds.push({ key: k, changes: { [k]: writeList([...have, ...more]) }, before: { [k]: String(m[k] ?? '') }, more: writeList(more) });
    }
    for (const s of SIDES) {
      const x = b.people.get(o[s]); if (!x) continue; const to = pairs.get(x.id) || fresh(x.id); if (to === m[s]) continue;
      if (m[s]) differs.push({ key: s, changes: { [s]: to }, before: { [s]: m[s] } }); else if (pairs.has(x.id)) adds.push({ key: s, changes: { [s]: to }, before: { [s]: '' } });
    }
    adds.forEach(x => item(details, 'person', mid, x)); differs.forEach(x => item(differences, 'person', mid, x));
  }
  for (const w of other.marriages) {
    const h = pairs.get(w.husband), i = pairs.get(w.wife); if (!h || !i) continue; // one of them is new: the marriage comes with that person
    const m = couple(h, i); if (!m) { const c = {}; for (const k of ['from', 'fromHijri', 'to', 'toHijri', 'note']) if (val(w, k)) c[k] = val(w, k); details.push({ id: `couple ${h} ${i}`, kind: 'couple', of: h, husband: h, wife: i, key: 'marriage', changes: c, before: {} }); continue; }
    const { adds, differs } = compare(m, w, ['note'], ['from', 'to']); adds.forEach(x => item(details, 'marriage', m.id, x)); differs.forEach(x => item(differences, 'marriage', m.id, x));
  }
  return { people: order, details, differences, apart: other.people.filter(p => !reach.has(p.id)).length };
}

/**
 * What is sent, from what is ticked. off: ids of new people and details that were declined. on: ids of differences where the other value was chosen.
 * matched: pairs the person confirmed, [[other, mine]], so that the next merge knows them.
 * left: new people who were not declined but cannot come: their number -> the father's number, or '' when nobody they are tied to comes.
 */
export function chosen(mine, other, pairs, plan, { off = new Set(), on = new Set(), matched = [] } = {}) {
  const a = relatives(mine), b = relatives(other), come = new Set(plan.people.filter(x => !off.has(x.id)).map(x => x.id)), left = new Map(), sideOn = new Set(plan.differences.filter(x => on.has(x.id)).map(x => `${x.of} ${x.key}`));
  /* A parent of someone here is tied to them only when that place is empty, or the person chose to change it. */
  const tied = (child, s) => { const mid = pairs.get(child.id); return !mid || !a.people.get(mid)[s] || sideOn.has(`${mid} ${s}`); };
  for (let size = -1; size !== come.size;) {
    size = come.size;
    for (const x of plan.people) if (come.has(x.id) && x.needs && !come.has(x.needs)) { come.delete(x.id); left.set(x.id, x.needs); }
    const seen = new Set(pairs.keys()), queue = [...seen], here = id => id && (come.has(id) || pairs.has(id)) && !seen.has(id);
    while (queue.length) {
      const p = b.people.get(queue.pop()), go = id => { if (here(id)) { seen.add(id); queue.push(id); } };
      for (const s of SIDES) if (tied(p, s)) go(p[s]);
      for (const c of b.children(p.id)) { const k = b.people.get(c); if (SIDES.some(s => k[s] === p.id && tied(k, s))) go(c); }
      for (const m of other.marriages) if (m.husband === p.id) go(m.wife); else if (m.wife === p.id) go(m.husband);
    }
    for (const id of [...come]) if (!seen.has(id)) { come.delete(id); left.set(id, ''); }
  }
  const key = id => pairs.get(id) || (come.has(id) ? fresh(id) : ''), facts = (o, list) => Object.fromEntries(list.filter(k => val(o, k)).map(k => [k, val(o, k)]));
  const add = plan.people.filter(x => come.has(x.id)).map(x => {
    const p = b.people.get(x.id), f = facts(p, [...PLAIN, ...TOGETHER.born, ...TOGETHER.died, ...TOGETHER.unsure, ...TOGETHER.drawAs]); for (const [k, most] of Object.entries(LISTS)) { const t = writeList(readable(k, p[k]).slice(0, most)); if (t) f[k] = t; }
    return { key: x.key, father: key(p.father), mother: key(p.mother), facts: f, origin: origins(p, other).slice(-MOST).join(' ') };
  });
  const edits = new Map(), weddings = new Map(), into = (m, id, x) => { const e = m.get(id) || { id, changes: {}, before: {} }; Object.assign(e.changes, x.changes); Object.assign(e.before, x.before); m.set(id, e); };
  const couples = [];
  for (const x of [...plan.details.filter(x => !off.has(x.id)), ...plan.differences.filter(x => on.has(x.id))]) {
    if (x.kind === 'couple') { couples.push({ husband: x.husband, wife: x.wife, facts: x.changes }); continue; }
    const parent = SIDES.includes(x.key) && x.changes[x.key]; if (parent && parent.startsWith('new:') && !come.has(parent.slice(4))) continue;
    into(x.kind === 'marriage' ? weddings : edits, x.of, x);
  }
  /* A new father or mother of someone here takes the empty place. */
  for (const [o, m] of pairs) for (const s of SIDES) { const x = b.people.get(o)[s]; if (come.has(x) && !a.people.get(m)[s]) into(edits, m, { changes: { [s]: fresh(x) }, before: { [s]: '' } }); }
  for (const w of other.marriages) if ((come.has(w.husband) || come.has(w.wife)) && key(w.husband) && key(w.wife)) couples.push({ husband: key(w.husband), wife: key(w.wife), facts: facts(w, ['from', 'fromHijri', 'to', 'toHijri', 'note']) });
  const known = matched.map(([o, m]) => ({ id: m, origin: [...new Set([...origins(a.people.get(m), mine), ...origins(b.people.get(o), other)])].slice(-MOST).join(' ') }));
  const photos = [...new Set([...add.map(x => x.facts.photo), ...[...edits.values()].map(x => x.changes.photo)].filter(Boolean))];
  return { send: { add, edits: [...edits.values()], couples, marriages: [...weddings.values()], origins: known }, photos, left, count: add.length + edits.size + couples.length + weddings.size };
}

/** The same without these pictures: they could not be read from the other tree. */
export function withoutPhotos(send, gone) {
  const clear = o => { if (!gone.has(o.photo)) return o; const { photo, ...rest } = o; return rest; };
  return { ...send, add: send.add.map(x => ({ ...x, facts: clear(x.facts) })), edits: send.edits.map(x => ({ ...x, changes: clear(x.changes) })).filter(x => Object.keys(x.changes).length) };
}
