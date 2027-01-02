// Merging, as the admin sees it: reading the other tree, confirming who is who, and choosing what to take. merge.js does the comparing.
import { el, button } from './dom.js';
import { createSession } from './session.js';
import { createFamily } from './model.js';
import { createPicker } from './picker.js';
import { fullName } from './profile.js';
import { treeIn } from './clone.js';
import { samePeople, mayBeSame, proposals, chosen, withoutPhotos } from './merge.js';
import { t } from './text.js';

const AT_ONCE = 20, fault = (code, more) => Object.assign(new Error(code), { code, ...more });

/**
 * Sends what was chosen: first the pictures this tree lacks, then everything else as one change.
 * target, source: ask this tree's script and the other's. going(): false once nobody is waiting any more.
 */
export async function sendMerge({ choice, title, source, target, tell, going }) {
  let { send, photos } = choice; const gone = new Set();
  if (photos.length) {
    const { need } = await target('mergePhotos', { want: photos });
    for (let n = 0; n < need.length; n += AT_ONCE) {
      tell(t.mergePhotos(n, need.length)); if (!going()) throw fault('closed');
      const some = need.slice(n, n + AT_ONCE), got = await source('wholePhotos', { photos: some }); if (got.length) await target('mergePhotos', { photos: got });
      for (const id of some) if (!got.some(x => x.id === id)) gone.add(id);
    }
    send = withoutPhotos(send, gone);
  }
  if (!going()) throw fault('closed'); tell(t.mergeSaving);
  return { ...await target('merge', { ...send, title: String(title || '').slice(0, 100) }), missing: gone.size };
}

/** open, run, alertLine, shown: the editor's own. family(): this tree now. done(tree): shows a new tree. */
export function openMerge({ open, run, alertLine, call, tree, family, done, shown }) {
  const i = el('input'), l = el('label'), place = el('div', 'progress'), error = alertLine(); let other = null, last = '';
  place.setAttribute('role', 'status'); i.dir = 'ltr'; i.autocomplete = 'off'; i.name = 'link'; l.append(el('span', '', t.mergeLink), i);

  const signIn = () => new Promise((ok, no) => {
    const g = el('div', 'google'); place.replaceChildren(el('p', '', t.mergeSignIn), g);
    other.googleButton(g, c => { other.accept(c); place.textContent = t.mergeReading; ok(); }).catch(no);
  });
  const source = async (action, more) => {
    try { return await other.call(action, more); }
    catch (e) { if (e.code === 'not_allowed') { other.signOut(); throw fault('merge_account'); } if (e.code === 'unknown_action') throw fault('merge_old'); throw e; }
  };
  const b = button(t.mergeRead, 'main', () => run(b, error, async () => {
    const id = treeIn(i.value); if (!id) throw fault('clone_link'); if (id === tree) throw fault('merge_same');
    if (id !== last) { other = createSession(id, { signIn }); last = id; }
    place.textContent = t.mergeReading;
    try {
      const a = await call('whole'), b_ = await source('whole'); if (!place.isConnected) throw fault('closed');
      let theirs; try { theirs = createFamily(b_); } catch (e) { throw e.code ? fault('merge_broken', { of: e.person }) : e; }
      compare(a, b_, theirs);
    } catch (e) { place.textContent = ''; throw e; }
  }));
  const foot = el('div', 'foot'); foot.append(b); i.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); if (!b.disabled) b.click(); } };
  open(t.merge, el('p', '', t.mergeNote), l, place, error, foot);

  /* ---------- who is who ---------- */

  function compare(mine, theirs, them) {
    const pairs = samePeople(mine, theirs), sure = pairs.size, matched = [], refused = new Set(), us = createFamily(mine);
    const line = (f, id) => { const p = f.get(id), born = p.born || p.bornHijri; return `${fullName(f, p)}${born ? ` (${t.bornIn(born)})` : ''}`; };
    const next = () => choose(mine, theirs, us, them, pairs, matched);
    if (pairs.size && !mayBeSame(mine, theirs, pairs, refused).length) return next();
    const list = el('div'), linked = el('div'), hand = el('div'), none = el('p', 'quiet', t.mergeNoTie), ask = el('p', 'quiet', t.mergePairsNote(sure)), go = button(t.goOn, 'main', next), on = el('div', 'foot'); on.append(go);
    const same = (o, m) => { pairs.set(o, m); matched.push([o, m]); draw(true); };
    /** A card with one person from each tree. */
    const card = (o, m, ...buttons) => {
      const c = el('article', 'card'), d = el('dl', 'same'), row = el('div', 'foot');
      d.append(el('dt', '', t.here), el('dd', '', line(us, m)), el('dt', '', t.there), el('dd', '', line(them, o))); row.append(...buttons); c.append(d, row); return c;
    };
    const byHand = () => {
      const c = el('article', 'card'), row = el('div', 'foot'), v = k => c.querySelector(`[name=${k}]`).value, taken = new Set(pairs.values());
      const agree = (p, other) => !p.gender || !other?.gender || p.gender === other.gender, see = () => { b.disabled = !v('mine') || !v('other'); };
      const b = button(t.link, '', () => same(v('other'), v('mine')));
      c.append(el('h3', '', t.linkByHand), el('p', 'quiet', t.linkNote),
        createPicker({ key: 'mine', label: t.here, none: t.notChosen, family: () => us, nameOf: id => line(us, id), changed: see, fits: p => !taken.has(p.id) && agree(p, them.get(v('other'))) }),
        createPicker({ key: 'other', label: t.there, none: t.notChosen, family: () => them, nameOf: id => line(them, id), changed: see, fits: p => !pairs.has(p.id) && agree(p, us.get(v('mine'))) }), row);
      row.append(b); see(); hand.replaceChildren(c);
    };
    const draw = focus => {
      const all = mayBeSame(mine, theirs, pairs, refused);
      list.replaceChildren(...all.map(x => card(x.other, x.mine, button(t.samePerson, '', () => same(x.other, x.mine)), button(t.notSame, '', () => { refused.add(`${x.other}|${x.mine}`); draw(true); }))), ...(all.length || !pairs.size ? [] : [el('p', 'quiet', t.pairsDone)]));
      linked.replaceChildren(...(matched.length ? [el('h3', '', t.linked)] : []), ...matched.map(x => card(...x, button(t.unlink, '', () => { pairs.delete(x[0]); matched.splice(matched.indexOf(x), 1); draw(true); }))));
      none.hidden = pairs.size > 0 || all.length > 0; ask.hidden = !all.length; go.disabled = !pairs.size; byHand();
      if (focus) (list.querySelector('button') || (go.disabled ? hand.querySelector('input') : go)).focus();
    };
    draw(); open(t.mergePairs, ask, none, list, hand, linked, on);
  }

  /* ---------- what to take ---------- */

  function choose(mine, theirs, us, them, pairs, matched) {
    const plan = proposals(mine, theirs, pairs), apart = plan.apart ? [el('p', 'quiet', t.mergeApart(plan.apart))] : [];
    if (!plan.people.length && !plan.details.length && !plan.differences.length) return open(t.merge, el('p', '', t.mergeNothing), ...apart);
    const off = new Set(), on = new Set(), rows = new Map(), error_ = alertLine(), place_ = el('div', 'progress'); place_.setAttribute('role', 'status');
    const theirName = id => { const mineId = String(id).startsWith('new:') ? '' : id, x = mineId ? us.get(mineId) : them.get(String(id).slice(4)); return x ? fullName(mineId ? us : them, x) : `${t.number} ${id}`; };
    const from = { nameOf: theirName, picture: id => other.photo(id) };
    const nameOf = x => x.kind === 'person' ? theirName(x.of) : (m => `${t.marriage}: ${theirName(m.husband)} ${t.and}${theirName(m.wife)}`)(x.kind === 'couple' ? x : mine.marriages.find(m => m.id === x.of));
    const values = (changes, side) => Object.entries(changes).map(([k, v]) => { const s = el('div'); s.append(`${t.field[k]}: `, shown(k, v, side)); return s; });

    /** A group with a tick for all of it. set: the ids whose tick is not as it began. */
    const group = (title, items, all, set, begins, note, make) => {
      if (!items.length) return [];
      const g = el('section', 'group'), top = el('label'), a = el('input'), ul = el('ul'), ticks = []; a.type = 'checkbox'; a.checked = begins; top.append(a, el('strong', '', all));
      const see = () => { a.checked = ticks.every(x => x.on()); a.indeterminate = !a.checked && ticks.some(x => x.on()); };
      for (const x of items) {
        const li = el('li'), turn = yes => { if (yes === begins) set.delete(x.id); else set.add(x.id); };
        ticks.push(make(x, li, yes => { turn(yes); see(); count(); }, turn)); ul.append(li);
      }
      a.onchange = () => { const yes = a.checked; for (const x of ticks) x.put(yes); see(); count(); };
      g.append(el('h3', '', title), ...(note ? [el('p', 'quiet', note)] : []), top, ul); return [g];
    };
    const ticked = text => (x, li, changed, turn) => {
      const label = el('label'), c = el('input'), body = el('div'); c.type = 'checkbox'; c.checked = true; c.onchange = () => changed(c.checked); text(x, body, li); label.append(c, body); li.append(label);
      return { on: () => c.checked, put: yes => { c.checked = yes; turn(yes); } };
    };
    /** Whom someone without a father is tied to: a name alone would not say who it is. */
    const tie = id => {
      const p = them.get(id), s = them.spouses(id)[0], c = them.children(id)[0]; if (p.father || !s && !c) return [];
      return [el('small', 'quiet', `${s ? p.gender === 'f' ? t.husband : t.wife : t.children}: ${fullName(them, them.get(s || c.id))}`)];
    };
    const depth = new Map(); for (const x of plan.people) depth.set(x.id, x.needs ? Math.min(6, (depth.get(x.needs) ?? 0) + 1) : 0);
    const people = group(t.mergePeople(plan.people.length), plan.people, t.approveAll, off, true, '', ticked((x, body, li) => { const why = el('small', 'quiet'); body.append(el('span', '', theirName(x.key)), ...tie(x.id), why); li.style.paddingInlineStart = `${depth.get(x.id) * 18}px`; rows.set(x.id, { li, why }); }));
    const details = group(t.mergeDetails(plan.details.length), plan.details, t.approveAll, off, true, '', ticked((x, body) => { body.append(el('strong', '', nameOf(x)), ...values(x.more ? { [x.key]: x.more } : x.changes, from)); }));
    let n_ = 0;
    const differs = group(t.mergeDiffers(plan.differences.length), plan.differences, t.theirsAll, on, false, t.mergeDiffersNote, (x, li, changed, turn) => {
      const two = el('div', 'two'), name = `differs${n_++}`; two.setAttribute('role', 'radiogroup'); two.ariaLabel = nameOf(x);
      const side = (word, parts, yes) => { const label = el('label'), r = el('input'), body = el('div'); r.type = 'radio'; r.name = name; r.checked = !yes; r.onchange = () => changed(yes); body.append(el('small', 'quiet', word), ...parts); label.append(r, body); two.append(label); return r; };
      side(t.yours, values(x.before), false).checked = true; const r = side(t.theirs, values(x.changes, from), true); li.append(el('strong', '', nameOf(x)), two);
      return { on: () => r.checked, put: yes => { two.querySelectorAll('input[type=radio]')[yes ? 1 : 0].checked = true; turn(yes); } };
    });

    let choice; const go = button(t.mergeStart, 'main', () => run(go, error_, async () => {
      try {
        const r = await sendMerge({ choice, title: theirs.title, source, target: call, tell: s => { place_.textContent = s; }, going: () => place_.isConnected });
        done(r.tree); const { send } = choice;
        open(t.mergeDone, el('p', '', t.mergeCounts(send.add.length, send.edits.length, send.couples.length + send.marriages.length)), ...(r.missing ? [el('p', 'quiet', t.mergeMissing(r.missing))] : []), el('p', 'quiet', t.mergeUndo));
      } catch (e) {
        place_.textContent = ''; const who = e.person && (String(e.person).startsWith('new:') ? them.get(String(e.person).slice(4)) : us.get(e.person));
        if (who) throw fault('merge_person', { name: theirName(e.person), why: t.refused({ code: e.code, limit: e.limit }) }); throw e;
      }
    }));
    function count() {
      choice = chosen(mine, theirs, pairs, plan, { off, on, matched }); go.disabled = !choice.count;
      for (const [id, { li, why }] of rows) { const left = choice.left.get(id); li.classList.toggle('left', left !== undefined); why.textContent = left === undefined ? '' : left ? t.leftFather : t.leftAlone; }
    }
    count(); const foot_ = el('div', 'foot'); foot_.append(go);
    open(t.mergeChoose, ...people, ...details, ...differs, ...apart, place_, error_, foot_);
  }
}
