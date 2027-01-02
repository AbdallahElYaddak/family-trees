// Forms for changing the tree, and the admin's lists: suggestions, members and history.
import { el, button } from './dom.js';
import { fullName, safePicture } from './profile.js';
import { DATES, convert } from './dates.js';
import { cropBox } from './crop.js';
import { openClone } from './clone.js';
import { openMerge } from './merge-box.js';
import { readList, writeList, wholeLink } from './contact.js';
import { t, whole } from './text.js';

const TEXT = ['name', 'surname', 'nickname', 'born', 'bornHijri', 'died', 'diedHijri', 'place', 'work', 'phones', 'links', 'bio', 'hint'];
/** Only what was really changed, and what it replaces. Null when nothing was. */
export function editOp(p, values) {
  const changes = {}, before = {};
  for (const [k, v] of Object.entries(values)) { const old = String(p[k] ?? ''); if (v.trim() !== old) { changes[k] = v.trim(); before[k] = old; } }
  return Object.keys(changes).length ? { kind: 'edit', person: p.id, changes, before } : null;
}

/**
 * dialog, body: the box. family(): the tree now. role(): 'admin' or 'member'. call(action, more): asks the script.
 * tree: its code. cloning(): '' when copying is not allowed, 'photos' when pictures are copied too. photos(), contact(): whether the tree's script knows photos, and nicknames, phones and links. clonePhones(): whether a copy has the phones. picture(id): a promise of one. done(tree): shows a new tree. link: the tree's address, to send to relatives.
 */
export function createEditor({ dialog, body, family, role, call, done, say, link, outdated, photos, contact, picture, tree, cloning, clonePhones }) {
  const suggesting = () => role() !== 'admin';
  const nameOf = id => { const p = family().get(id); return p ? fullName(family(), p) : `${t.number} ${id}`; };

  function open(title, ...inside) {
    const h = el('h2', '', title); h.tabIndex = -1; body.textContent = ''; body.append(h, ...inside);
    if (!dialog.open) dialog.showModal(); body.scrollTop = 0; h.focus();
  }
  /** Runs a request from a button: no second click, and the reason when refused. */
  async function run(b, error, fn) {
    const all = [...body.querySelectorAll('button,input,select,textarea')].filter(x => !x.disabled), word = b.textContent;
    error.textContent = ''; all.forEach(x => { x.disabled = true; }); b.textContent = t.wait;
    try { await fn(); } catch (e) { if (!family()?.get(e.person)) e.person = undefined; /* someone being added has no name to show yet */ if (e.code !== 'closed') error.textContent = t.refused(e, nameOf); if (!e.code) console.error(e); }
    finally { all.forEach(x => { x.disabled = false; }); b.textContent = word; }
  }
  const alertLine = () => { const p = el('p', 'error'); p.setAttribute('role', 'alert'); return p; };

  /* ---------- parts of a form ---------- */

  function field(key, value = '') {
    const l = el('label', key === 'bio' ? 'wide' : ''), i = el(key === 'bio' ? 'textarea' : 'input');
    i.name = key; i.value = value; i.maxLength = key === 'bio' ? 5000 : 200; if (key === 'bio') i.rows = 4; if (key === 'name') i.required = true;
    l.append(el('span', '', t.field[key]));
    l.append(i); return l;
  }
  /** A date: a box for each calendar. An empty one shows, in grey, what the other works out to; that is never sent. */
  function dateField(key, row = {}) {
    const d = el('div', 'date'), pair = el('div', 'pair'), box = {}; d.setAttribute('role', 'group'); d.ariaLabel = t.date[key];
    for (const [c, name] of [['g', key], ['h', DATES[key]]]) {
      const l = el('label'), i = el('input'); i.name = name; i.value = row[name] ?? ''; i.maxLength = 200; i.autocomplete = 'off'; i.ariaLabel = `${t.date[key]}: ${t.calendars[c].name}`;
      l.append(i, el('span', '', t.calendars[c].sign)); pair.append(l); box[c] = i;
    }
    const hint = () => { for (const [c, other] of [['g', 'h'], ['h', 'g']]) { const x = convert(box[other].value, other); box[c].placeholder = x && t.roughly(x); } };
    box.g.oninput = box.h.oninput = hint; hint(); d.append(el('span', '', t.date[key]), pair); return d;
  }
  /** Phones or links: a row for each, and a button for one more. Nothing is sent when nothing was typed. */
  function several(key, value = '') {
    const g = el('div', 'several wide'), rows = el('div'), v = el('input'), phone = key === 'phones', most = phone ? 5 : 10; v.type = 'hidden'; v.name = key; v.value = value; g.setAttribute('role', 'group'); g.ariaLabel = t.field[key];
    const keep = () => { v.value = writeList([...rows.children].map(r => { const [a, b] = r.querySelectorAll('input'); return { value: phone ? a.value : wholeLink(a.value), label: b.value }; })); more.hidden = rows.children.length >= most; };
    const more = button(phone ? t.addPhone : t.addLink, '', () => { row(); rows.lastChild.querySelector('input').focus(); });
    function row(x = { value: '', label: '' }) {
      const r = el('div', 'one'), a = el('input'), b = el('input'), out = button('×', '', () => { r.remove(); keep(); more.focus(); });
      a.value = x.value; a.dir = 'ltr'; a.type = phone ? 'tel' : 'text'; a.inputMode = phone ? 'tel' : 'url'; a.maxLength = phone ? 30 : 500; a.placeholder = phone ? '+20 100 000 0000' : 'https://'; a.ariaLabel = t.field[key]; a.autocomplete = b.autocomplete = 'off';
      b.value = x.label; b.maxLength = 40; b.placeholder = phone ? t.phoneLabel : t.linkLabel; b.ariaLabel = t.label; out.ariaLabel = t.clear; a.oninput = b.oninput = keep; r.append(a, b, out); rows.append(r); more.hidden = rows.children.length >= most;
    }
    readList(value).forEach(row); g.append(el('span', '', t.field[key]), el('small', 'quiet', phone ? t.phonesNote : t.linksNote), rows, more, v); return g;
  }
  function choice(key, label, options, value = '') {
    const l = el('label'), s = el('select'); s.name = key;
    for (const [v, word] of options) { const o = el('option', '', word); o.value = v; s.append(o); }
    s.value = value; l.append(el('span', '', label), s); return l;
  }
  function tick(key, label, on) { const l = el('label', 'tick wide'), i = el('input'); i.type = 'checkbox'; i.name = key; i.checked = on; l.append(i, el('span', '', label)); return l; }
  /** A person chosen by searching. The value is their number, or '' for nobody. */
  function picker(key, label, value = '', fits = () => true) {
    const box = el('div', 'picker'), now = el('div', 'now'), i = el('input'), list = el('div', 'options'), v = el('input');
    v.type = 'hidden'; v.name = key; i.type = 'search'; i.placeholder = t.search; i.ariaLabel = `${label}: ${t.search}`; i.autocomplete = 'off';
    const set = id => { v.value = id; now.textContent = ''; now.append(el('strong', '', id ? nameOf(id) : t.nobody)); if (id) now.append(button(t.clear, '', () => set(''))); i.value = ''; list.textContent = ''; };
    i.oninput = () => { list.textContent = ''; const f = family().search(i.value).filter(fits).slice(0, 8); list.append(...f.map(p => button(nameOf(p.id), '', () => set(p.id)))); if (i.value.trim() && !f.length) list.append(el('p', 'quiet', t.nothing)); };
    i.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); list.querySelector('button')?.click(); } };
    set(value); box.append(el('span', '', label), now, i, list, v); return box;
  }
  function form(word, parts, send) {
    const f = el('form'), b = el('button', 'main', word), error = alertLine(), foot = el('div', 'foot');
    b.type = 'submit'; foot.append(b, button(t.cancel, '', () => dialog.close())); f.append(...parts, error, foot);
    f.onsubmit = e => { e.preventDefault(); if (b.disabled) return; const v = Object.fromEntries([...new FormData(f)].map(([k, x]) => [k, x.replace(/\r\n/g, '\n')]));
      run(b, error, () => send(v)); };
    return f;
  }
  async function send(op) {
    if (suggesting()) { await call('suggest', { op }); dialog.close(); say(t.suggested); return; }
    const r = await call('change', { op }); dialog.close(); done(r.tree); say(t.savedChange);
  }

  /* ---------- a person ---------- */

  const gender = value => choice('gender', t.field.gender, [['', t.choose], ['m', t.man], ['f', t.woman]], value);

  function edit(p) {
    const part = el('div', 'fields'), not = x => x.id !== p.id;
    part.append(field('name', p.name), field('surname', p.surname), ...(contact() ? [field('nickname', p.nickname)] : []), gender(p.gender || ''), dateField('born', p), dateField('died', p), field('place', p.place), field('work', p.work),
      ...(contact() ? [several('phones', p.phones), several('links', p.links)] : []), field('bio', p.bio), picker('father', t.father, p.father, x => not(x) && x.gender !== 'f'), picker('mother', t.mother, p.mother, x => not(x) && x.gender !== 'm'),
      tick('unsure', t.unsure, Boolean(p.unsure)), field('hint', p.hint));
    open(`${suggesting() ? t.suggestEdit : t.edit}: ${nameOf(p.id)}`, ...(suggesting() ? [el('p', 'quiet', t.suggestNote)] : []),
      form(suggesting() ? t.sendSuggestion : t.save, [part], v => {
        v.unsure = v.unsure ? (p.unsure || 'yes') : '';
        const op = editOp(p, v); if (!op) throw Object.assign(new Error(), { code: 'nothing_to_change' });
        return send(op);
      }));
  }

  function add(p) {
    const title = `${suggesting() ? t.suggestAdd : t.add}: ${nameOf(p.id)}`;
    if (!p.gender) return open(title, el('p', '', t.refused({ code: 'gender_needed', person: p.id }, nameOf)));
    const spouse = p.gender === 'f' ? t.husband : t.wife, other = p.gender === 'f' ? 'm' : 'f';
    const kinds = [['son', t.sonOf], ['daughter', t.daughterOf], ['spouse', spouse], ...(p.father ? [] : [['father', t.father]]), ...(p.mother ? [] : [['mother', t.mother]])];
    const part = el('div', 'fields'), which = choice('kind', t.relation, kinds, 'son'), more = el('div', 'fields wide');
    const fresh = () => ['name', 'surname', ...(contact() ? ['nickname'] : []), 'born', 'died', 'place', 'work', ...(contact() ? ['phones', 'links'] : []), 'bio'].map(k => DATES[k] ? dateField(k) : k === 'phones' || k === 'links' ? several(k) : field(k));
    const fill = () => {
      const kind = which.querySelector('select').value, child = kind === 'son' || kind === 'daughter'; more.textContent = '';
      if (child) {
        const spouses = family().families(p.id).filter(m => m.spouse).map(m => [m.spouse.id, nameOf(m.spouse.id)]);
        more.append(choice('other', p.gender === 'f' ? t.father : t.mother, [...spouses, ['', t.notRecorded]], spouses.length === 1 ? spouses[0][0] : ''), ...fresh()); return;
      }
      const wanted = kind === 'spouse' ? other : kind === 'father' ? 'm' : 'f', how = choice('how', t.who, [['new', t.newPerson], ['old', t.oldPerson]], 'new'), rest = el('div', 'fields wide');
      const refill = () => { rest.textContent = ''; if (how.querySelector('select').value === 'new') rest.append(...fresh()); else rest.append(picker('existing', t.oldPerson, '', x => x.id !== p.id && x.gender === wanted)); if (kind === 'spouse') rest.append(dateField('from')); };
      how.querySelector('select').onchange = refill; refill(); more.append(how, rest);
    };
    which.querySelector('select').onchange = fill; fill(); part.append(which, more);
    open(title, ...(suggesting() ? [el('p', 'quiet', t.suggestNote)] : []), form(suggesting() ? t.sendSuggestion : t.add, [part], v => {
      const child = v.kind === 'son' || v.kind === 'daughter', op = { kind: 'add', of: p.id, relation: child ? 'child' : v.kind === 'spouse' ? 'spouse' : 'parent' };
      if (child && v.other) op.other = v.other; for (const k of ['from', 'fromHijri']) if (v[k]?.trim()) op[k] = v[k].trim();
      if (v.how === 'old') { if (!v.existing) throw Object.assign(new Error(), { code: 'choose_person' }); op.existing = v.existing; }
      else { op.changes = { gender: v.kind === 'son' || v.kind === 'father' ? 'm' : v.kind === 'spouse' ? other : 'f' }; for (const k of TEXT) if (v[k]?.trim()) op.changes[k] = v[k].trim(); }
      return send(op);
    }));
  }

  /** Chooses a picture, and the square of it that is kept. */
  function photo(p) {
    const file = el('input'), place = el('div'), error = alertLine(), before = { photo: p.photo || '' }; let crop = null, turn = 0;
    const change = (value, small) => send({ kind: 'edit', person: p.id, changes: { photo: value }, before, small });
    file.type = 'file'; file.accept = 'image/*'; file.hidden = true;
    file.onchange = async () => {
      const f = file.files[0], n = ++turn; file.value = ''; if (!f) return; error.textContent = '';
      try { const c = await cropBox(f); if (n !== turn) return; crop = c; place.replaceChildren(c.box); } catch (e) { if (!e.code) console.error(e); if (n === turn) error.textContent = t.refused(e, nameOf); }
    };
    const row = el('div', 'acts'); row.append(button(t.choosePhoto, '', () => file.click()));
    if (p.photo) { const b = button(t.removePhoto, '', () => run(b, error, () => change(''))); row.append(b); }
    open(`${photoWord(p)}: ${nameOf(p.id)}`, ...(suggesting() ? [el('p', 'quiet', t.suggestNote)] : []), row, error, file,
      form(suggesting() ? t.sendSuggestion : t.save, [place], () => { if (!crop) throw Object.assign(new Error(), { code: 'choose_photo' }); const r = crop.result(); return change(r.picture, r.small); }));
  }
  const photoWord = p => suggesting() ? t.suggestPhoto : p.photo ? t.changePhoto : t.addPhoto;

  function remove(p) { open(`${t.remove}: ${nameOf(p.id)}`, el('p', '', t.removeNote), form(t.remove, [], () => send({ kind: 'delete', person: p.id }))); }

  /** m may be a couple known only from their children: then it has no number, and is recorded now. */
  function editMarriage(p, m) {
    const part = el('div', 'fields'); part.append(dateField('from', m), dateField('to', m), field('note', m.note));
    open(`${t.editMarriage}: ${nameOf(p.id)} ${t.and}${nameOf(m.spouse.id)}`, form(t.save, [part], v => {
      const e = editOp(m, v); if (!e) throw Object.assign(new Error(), { code: 'nothing_to_change' });
      return send({ kind: 'marriage', marriage: m.id, husband: m.husband, wife: m.wife, changes: e.changes, before: e.before });
    }));
  }
  function removeMarriage(p, m) { open(`${t.removeMarriage}: ${nameOf(p.id)} ${t.and}${nameOf(m.spouse.id)}`, el('p', '', t.removeMarriageNote), form(t.removeMarriage, [], () => send({ kind: 'unmarry', marriage: m.id }))); }
  /** The buttons one marriage gets: for admins only. */
  function marriageActions(p, m) {
    if (role() !== 'admin') return [];
    return [button(t.editMarriage, '', () => editMarriage(p, m)), ...(m.id && !m.children.length ? [button(t.removeMarriage, '', () => removeMarriage(p, m))] : [])];
  }

  const clone = person => openClone({ open, run, alertLine, call, tree, person, name: person && nameOf(person.id), photos: cloning() === 'photos', phones: clonePhones() || !contact() });

  /** The buttons a profile gets. */
  function actions(p) {
    if (!role()) return [];
    const branch = cloning() && p.id !== family().root.id ? [button(t.cloneBranch, '', () => clone(p))] : [];
    const own = photos() ? [button(photoWord(p), '', () => photo(p))] : [];
    if (suggesting()) return [button(t.suggestEdit, '', () => edit(p)), button(t.suggestAdd, '', () => add(p)), ...own, ...branch];
    return [button(t.edit, '', () => edit(p)), button(t.add, '', () => add(p)), ...own, ...branch, ...(family().children(p.id).length || p.id === family().root.id ? [] : [button(t.remove, '', () => remove(p))])];
  }

  /* ---------- the admin's lists ---------- */

  const show = (k, v, nameOf_ = nameOf) => v === '' || v === undefined ? t.empty : k === 'gender' ? { m: t.man, f: t.woman }[v] || v : k === 'unsure' ? t.yes : /^(father|mother|husband|wife|root|other|existing)$/.test(k) ? nameOf_(v) : k === 'role' ? t.roles[v] || v : k === 'phones' || k === 'links' ? readList(v).map(x => `\u2066${x.value}\u2069${x.label ? ` (${x.label})` : ''}`).join('\n') : v;
  /** A picture in a list. later: only when asked, because a long list would ask for them all. */
  function shownPicture(id, later, from = picture) {
    const s = el('span', 'shown'); if (!id) { s.textContent = t.empty; return s; }
    const load = () => { s.textContent = t.loading; from(id).then(src => { const i = el('img'); i.src = safePicture(src); i.alt = t.field.photo; s.replaceChildren(i); }, e => { s.textContent = t.refused(e, nameOf); }); };
    if (later) s.append(button(t.showPhoto, '', load)); else load(); return s;
  }
  /** One line for each thing that differs: its name, the old value and the new one. */
  function differences(before, after, later) {
    const d = el('dl', 'diff');
    for (const k of new Set([...Object.keys(before || {}), ...Object.keys(after || {})])) {
      const a = before?.[k] ?? '', b = after?.[k] ?? ''; if (k === 'id' || k === 'key' || k === 'email' || a === b) continue;
      if (k === 'photo') { const dd = el('dd', 'pictures'); if (before) dd.append(shownPicture(a, later)); if (after) dd.append(before ? ' ← ' : '', shownPicture(b, later)); d.append(el('dt', '', t.field.photo), dd); continue; }
      const many = k === 'phones' || k === 'links', dd = el('dd', many ? 'lines' : ''); if (before) dd.append(el('del', '', show(k, a))); if (after) dd.append(before && !many ? ' ← ' : '', el('ins', '', show(k, b))); d.append(el('dt', '', t.field[k] || t[k] || k), dd);
    }
    return d;
  }
  /** One value, as it shows in a list. theirs: { nameOf, picture } when it is from another tree. */
  const shown = (k, v, theirs = {}) => k === 'photo' ? shownPicture(v, true, theirs.picture) : el('span', 'value', show(k, v, theirs.nameOf));
  const merge = () => openMerge({ open, run, alertLine, call, tree, family, done, shown });
  const date = s => new Date(s).toLocaleString('ar-u-nu-latn', { dateStyle: 'medium', timeStyle: 'short' });

  async function list(name) {
    const tabs = el('div', 'tabs'), box = el('div'), error = alertLine(); tabs.setAttribute('role', 'group');
    for (const [k, word] of [['suggestions', t.suggestions], ['members', t.members], ['history', t.history], ['settings', t.settings]]) { const b = button(word, '', () => list(k)); b.setAttribute('aria-pressed', k === name); tabs.append(b); }
    tabs.append(button(t.merge, '', merge));
    box.append(el('p', 'quiet', t.loading)); open(t.manage, tabs, error, box);
    let data; try { data = await call(name); } catch (e) { if (box.isConnected) { box.textContent = ''; if (e.code !== 'closed') error.textContent = t.refused(e, nameOf); } return; }
    if (!box.isConnected) return; // another list was opened meanwhile
    if (outdated()) tabs.after(el('p', 'outdated', t.outdated()));
    box.textContent = ''; ({ suggestions, members, history, settings })[name](data, box, error);
  }

  function suggestions(all, box, error) {
    if (!all.length) box.append(el('p', 'quiet', t.noSuggestions));
    for (const s of all) {
      const c = el('article', 'card'), { op } = s, foot = el('div', 'foot');
      const kind = op.relation === 'child' ? (op.changes?.gender === 'f' ? t.daughterOf : t.sonOf) : op.relation === 'spouse' ? t.spouse : t.parent;
      c.append(el('h3', '', op.kind === 'edit' ? `${t.edit}: ${nameOf(op.person)}` : `${t.adding} ${kind}: ${nameOf(op.of)}`), el('p', 'quiet', `${whole(s.by)} · ${whole(date(s.when))}`),
        op.kind === 'edit' ? differences(s.now, op.changes) : differences(null, { ...op.changes, ...(op.other ? { other: op.other } : {}), ...(op.existing ? { existing: op.existing } : {}), ...(op.from ? { from: op.from } : {}), ...(op.fromHijri ? { fromHijri: op.fromHijri } : {}) }));
      const decide = approve => e => run(e.target, error, async () => {
        try { const r = await call('decide', { suggestion: s.id, approve, now: s.now }); done(r.tree); say(approve ? t.approved : t.declined); }
        catch (x) { if (x.code === 'changed_meanwhile') { await list('suggestions'); body.querySelector('.error').textContent = t.newerValue; return; } throw x; }
        await list('suggestions');
      });
      foot.append(button(t.approve, 'main', decide(true)), button(t.decline, '', decide(false))); c.append(foot); box.append(c);
    }
  }

  function members(all, box, error) {
    const f = el('form', 'invite'), b = el('button', 'main', t.invite), i = el('input'), roles = [['member', t.roles.member], ['admin', t.roles.admin]], r = choice('role', t.role, roles, 'member'), l = el('label');
    const save = (email, role, btn) => run(btn, error, async () => { const now = await call('member', { email, role }); box.textContent = ''; members(now, box, error); say(t.savedChange); });
    i.type = 'email'; i.required = true; i.name = 'email'; i.dir = 'ltr'; b.type = 'submit'; l.append(el('span', '', t.email), i); f.append(l, r, b);
    f.onsubmit = e => { e.preventDefault(); save(i.value, r.querySelector('select').value, b); };
    const share = el('div', 'share'), a = el('code', '', link); a.dir = 'ltr';
    share.append(el('p', '', t.inviteNote), a, button(t.copyLink, '', async () => { try { await navigator.clipboard.writeText(link); say(t.copied); } catch { getSelection().selectAllChildren(a); say(t.copyByHand); } }));
    box.append(f, share);
    for (const m of all) {
      const row = el('div', 'member'), s = choice('role', '', roles, m.role), e = el('span', 'email', m.email); e.dir = 'ltr'; s.querySelector('select').ariaLabel = `${t.role}: ${m.email}`;
      const b2 = button(t.saveRole, '', () => save(m.email, s.querySelector('select').value, b2)); b2.hidden = true; s.querySelector('select').onchange = () => { b2.hidden = s.querySelector('select').value === m.role; };
      const out = button(t.removeMember, '', () => { if (out.dataset.sure) return save(m.email, '', out); out.dataset.sure = 1; out.textContent = t.sure; out.onblur = () => { delete out.dataset.sure; if (!out.disabled) out.textContent = t.removeMember; }; });
      row.append(e, s, b2, out); box.append(row);
    }
  }

  /** Switches. Making the tree public is asked about first. */
  function settings(now, box, error) {
    for (const [k, s] of Object.entries(t.switches)) {
      if (now[k] === undefined) continue; // an older script does not know it
      const c = el('article', 'card'), foot = el('div', 'foot'), on = now[k], ask = el('div');
      const save = b => run(b, error, async () => { const r = await call('setting', { key: k, on: !on }); done(r.tree); box.textContent = ''; settings(r.settings, box, error); say(t.savedChange); });
      const b = button(on ? t.turnOff : t.turnOn, '', () => {
        if (k !== 'public' || on) return save(b);
        const yes = button(t.publicYes, 'main', () => save(yes)), row = el('div', 'foot'); row.append(yes, button(t.cancel, '', () => { ask.textContent = ''; foot.hidden = false; b.focus(); }));
        foot.hidden = true; ask.replaceChildren(el('p', 'outdated', t.publicSure), row); yes.focus();
      });
      if (/^clonePho/.test(k) && !now.cloning) b.disabled = true;
      foot.append(b); c.append(el('h3', '', `${s.name}: ${on ? t.isOn : t.isOff}`), el('p', 'quiet', s.note), foot, ask); box.append(c);
    }
  }

  function history(all, box, error) {
    if (!all.length) box.append(el('p', 'quiet', t.noHistory));
    for (const h of all) {
      const c = el('article', 'card'), [what, n] = h.what.split(' '), foot = el('div', 'foot');
      c.append(el('h3', '', `${h.change}. ${t.changes[what] || what}${what === 'undo' ? ` ${n}` : ''}`), el('p', 'quiet', `${whole(h.by)} · ${whole(date(h.when))}`));
      if (what === 'suggestion') c.append(el('p', 'quiet', t.suggestedBy(h.what.split(' by ')[1])));
      if (what === 'copy') c.append(el('p', '', n ? t.copiedBranch(nameOf(n)) : t.copiedAll));
      const rows = h.rows.filter(r => r.tab !== 'Origins'); let c_ = c; // where people came from is for the site, not for reading
      if (what === 'merge') {
        const n_ = (tab, added) => rows.filter(r => r.tab === tab && !r.before === added).length, more = el('details'); c_ = el('div');
        if (h.what.length > 6) c.append(el('p', '', h.what.slice(6))); c.append(el('p', '', t.mergeCounts(n_('People', true), n_('People', false), rows.filter(r => r.tab === 'Marriages').length))); more.append(el('summary', '', t.details), c_); c.append(more);
      }
      for (const r of rows) { const x = r.after || r.before; if (r.tab === 'Settings' && t.switches[r.key]) { c_.append(el('p', '', `${t.switches[r.key].name}: ${x.value === 'yes' ? t.isOn : t.isOff}`)); continue; } c_.append(el('p', '', r.tab === 'People' ? x.name : r.tab === 'Members' ? x.email : r.tab === 'Marriages' ? t.marriage : t.firstAncestor), differences(r.before, r.after, true)); }
      if (h.undone) c.append(el('p', 'quiet', t.undoneBy(h.undone)));
      else if (h.fixed) { /* there is nothing to undo here */ }
      else if (h.newer) c.append(el('p', 'quiet', t.newerChange(h.newer)));
      else foot.append(button(t.undo, '', e => run(e.target, error, async () => { const r = await call('undo', { change: h.change }); done(r.tree); box.textContent = ''; history(r.history, box, error); say(t.undoDone); })));
      c.append(foot); box.append(c);
    }
  }

  return { actions, marriageActions, clone: () => clone(null), manage: () => list('suggestions') };
}
