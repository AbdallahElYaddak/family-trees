// The family itself: who is whose parent, who married whom, and where each person is drawn.
// No page or browser in here, so it can be tested on its own.

/** Arabic text reduced to what matters in a search: no vowel marks, one form per letter. */
export const norm = s => String(s).replace(/[\u064B-\u0652\u0640]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ة/g, 'ه')
  .replace(/ى/g, 'ي').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي').replace(/\s+/g, '').toLowerCase();
export const digits = s => String(s).replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d));

/** The name in the graphs. names: 'real', 'nick' (the nickname of everyone who has one), or 'own' (the same, except for those whose profile says the real name). */
export const drawnName = (p, names = 'own') => names !== 'real' && !(names === 'own' && p.drawAs === 'name') && String(p.nickname || '').trim() || p.name;

/**
 * @param data { title, family, root, people: [{ id, name, gender, father, mother, ... }],
 *               marriages: [{ husband, wife, from, fromHijri, to, toHijri, note }] }
 * Throws an Error with a .code and the .person it concerns when the data cannot be drawn.
 */
export function createFamily(data) {
  const people = new Map();
  for (const p of data.people) {
    const id = String(p.id);
    if (people.has(id)) throw problem('duplicate_id', id);
    people.set(id, { ...p, id, father: ref(p.father), mother: ref(p.mother) });
  }
  for (const p of people.values()) for (const parent of [p.father, p.mother])
    if (parent && !people.has(parent)) throw problem('missing_parent', p.id);
  refuseLoops(people);

  const get = id => people.get(String(id));
  const children = new Map([...people.keys()].map(id => [id, []]));
  for (const p of people.values()) for (const parent of new Set([p.father, p.mother])) if (parent) children.get(parent).push(p);

  /* Marriages: the listed ones in their order, then any couple known only from their children. */
  const marriages = (data.marriages || []).map(m => {
    const husband = ref(m.husband), wife = ref(m.wife);
    if (!people.has(husband) || !people.has(wife)) throw problem('missing_spouse', husband || wife);
    return { ...m, husband, wife };
  });
  for (const p of people.values())
    if (p.father && p.mother && !marriages.some(m => m.husband === p.father && m.wife === p.mother))
      marriages.push({ husband: p.father, wife: p.mother });

  const root = get(data.root);
  if (!root) throw problem('missing_root', String(data.root));
  const nodes = placeOnTree(root, children, people);

  /** A person's families: each spouse with the children of that marriage, then children with no known other parent. */
  function families(id) {
    const own = children.get(String(id)) || [];
    const other = c => c.father === String(id) ? c.mother : c.father;
    const list = marriages.filter(m => m.husband === String(id) || m.wife === String(id)).map(m => {
      const spouse = m.husband === String(id) ? m.wife : m.husband;
      return { id: m.id || '', husband: m.husband, wife: m.wife, spouse: get(spouse), from: m.from, fromHijri: m.fromHijri, to: m.to, toHijri: m.toHijri, note: m.note, children: own.filter(c => other(c) === spouse) };
    });
    const alone = own.filter(c => !other(c));
    if (alone.length) list.push({ spouse: null, children: alone });
    return list;
  }

  /** Everyone this person married, each once. */
  const spouses = id => [...new Set(families(id).filter(m => m.spouse).map(m => m.spouse.id))];

  /** Full brothers and sisters first, then those who share one parent. */
  function siblings(id) {
    const p = get(id), seen = new Map();
    for (const parent of [p.father, p.mother]) if (parent)
      for (const c of children.get(parent)) if (c.id !== p.id) seen.set(c.id, c);
    const all = [...seen.values()], full = c => Boolean(p.father && p.mother) && c.father === p.father && c.mother === p.mother;
    return { full: all.filter(full), half: all.filter(c => !full(c)) };
  }

  /** The person, the father, his father and so on. */
  function fathers(id, most = 9) {
    const a = [];
    for (let p = get(id); p && a.length < most; p = get(p.father)) a.push(p);
    return a;
  }

  /** People whose name, followed by their fathers' names, starts with the words; or the person with that number. */
  function search(text) {
    const t = digits(text).trim();
    if (!t) return [];
    if (/^\d+$/.test(t)) return get(t) ? [get(t)] : [];
    const q = norm(t.split(/\s+/).filter((w, i) => !i || !/^(بن|ابن|بنت|ابنة)$/.test(w)).join(' '));
    const rank = p => { const n = norm(p.name); return n === q ? 0 : n.startsWith(q) ? 1 : 2; };
    return [...people.values()]
      .filter(p => norm(fathers(p.id).map(x => x.name).join('')).startsWith(q)
        || norm(p.name + (p.surname || '')).startsWith(q) || norm(p.nickname || '').startsWith(q))
      .sort((a, b) => rank(a) - rank(b));
  }

  return { title: data.title, family: data.family || '', people, root, nodes, marriages, get, families, spouses, siblings, fathers, search,
    children: id => children.get(String(id)) || [], node: id => nodes.get(String(id)) };
}

/* ---------- inside ---------- */

const ref = v => v === undefined || v === null || v === '' ? '' : String(v);
function problem(code, person) { const e = new Error(`${code}: ${person}`); e.code = code; e.person = person; return e; }

function refuseLoops(people) {
  const done = new Set();
  for (const start of people.keys()) {
    const path = new Set(), stack = [[start, false]];
    while (stack.length) {
      const [id, leaving] = stack.pop();
      if (leaving) { path.delete(id); done.add(id); continue; }
      if (path.has(id)) throw problem('parent_loop', id);
      if (!id || done.has(id)) continue;
      path.add(id); stack.push([id, true]);
      const p = people.get(id); stack.push([p.father, false], [p.mother, false]);
    }
  }
}

/**
 * Each descendant of the root gets one place. Someone whose father and mother are both
 * descendants (cousins who married) is drawn under the father.
 * Node fields, as the drawing code names them: i id, p parent's id, n name, k children,
 * o 1 when the line passes through a woman, mo the other parent's id, u unsure.
 */
function placeOnTree(root, children, people) {
  const inside = new Set(), queue = [root.id];
  while (queue.length) { const id = queue.pop(); if (!inside.has(id)) { inside.add(id); queue.push(...children.get(id).map(c => c.id)); } }
  const nodes = new Map();
  (function put(person, parent) {
    const n = { i: person.id, p: parent ? parent.i : '', n: person.name, g: person.gender, k: [], size: 1, depth: parent ? parent.depth + 1 : 0,
      o: parent && parent.p !== '' && (parent.o || parent.g === 'f') ? 1 : 0,
      mo: parent ? (person.father === parent.i ? person.mother : person.father) : '', u: person.unsure ? 1 : 0 };
    nodes.set(n.i, n);
    for (const c of children.get(person.id)) {
      const home = c.father && inside.has(c.father) ? c.father : c.mother;
      if (home === person.id) n.k.push(put(c, n));
    }
    n.size += n.k.reduce((a, c) => a + c.size, 0);
    return n;
  })(people.get(root.id), null);
  return nodes;
}
