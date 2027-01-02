// The sheet's script, run against the stand-in for Google.
// CODE_FILE=<path> tests another copy of the script; scripts/mutate-sheet.js uses it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { world as make, signIn, codeFor, CODE } from './fake-google.js';
import { createFamily } from '../site/js/model.js';
import { copyTree } from '../site/js/clone.js';
import { samePeople, proposals, chosen } from '../site/js/merge.js';
import { sendMerge } from '../site/js/merge-box.js';

const code = process.env.CODE_FILE ? readFileSync(process.env.CODE_FILE, 'utf8') : CODE;
const A = signIn('Admin@Example.test'), M = signIn('member@example.test'), S = signIn('stranger@example.test');
/* 1 سالم and 2 ليلى (married) have 3 عمر and 4 هدى; 5 أحمد is عمر's son. */
function world() {
  const w = make({ code });
  for (const p of [{ id: 2, name: 'ليلى', gender: 'f' }, { id: 3, name: 'عمر', gender: 'm', father: 1, mother: 2 }, { id: 4, name: 'هدى', gender: 'f', father: 1, mother: 2 }, { id: 5, name: 'أحمد', gender: 'm', father: 3 }]) w.add('People', p);
  w.add('Marriages', { id: 1, husband: 1, wife: 2 }); w.add('Members', { email: 'Member@example.test ', role: 'member' });
  return w;
}
const person = (w, id) => w.rows('People').find(p => p.id === String(id));
const edit = (person, changes, before) => ({ op: { kind: 'edit', person, changes, before } });
const add = (relation, of, changes, more) => ({ op: { kind: 'add', relation, of, changes, ...more } });
const error = r => { assert.equal(r.ok, false); return r.error; };
const ok = r => { assert.equal(r.ok, true, r.error); return r.data; };
const ALL = ['tree', 'suggest', 'change', 'suggestions', 'decide', 'members', 'member', 'history', 'undo', 'settings', 'setting', 'whole', 'wholePhotos', 'mergePhotos', 'merge', 'cloned', 'paste', 'pastePhotos', 'addSmalls', 'copy', 'copyPhotos', 'smalls', 'photo'];
const ADMIN = ALL.slice(2, -4);

/* ---------- who gets in ---------- */
test('nobody and strangers get nothing from a private tree', () => {
  const w = world();
  for (const who of [undefined, '', S]) for (const a of ALL) assert.deepEqual(w.call(who, a, edit(5, { name: 'x' }, { name: 'أحمد' })), { ok: false, error: 'not_allowed' });
});
test('a member reads and suggests, and nothing else', () => {
  const w = world(); ok(w.call(M, 'tree')); ok(w.call(M, 'suggest', edit(5, { name: 'يونس' }, { name: 'أحمد' })));
  for (const a of ADMIN) assert.equal(error(w.call(M, a, { suggestion: '1', approve: true, email: 'member@example.test', role: 'admin', change: '1' })), 'not_allowed');
  assert.equal(person(w, 5).name, 'أحمد');
});
test('a public tree can be read, and only read, by anyone', () => {
  const w = world(); w.set('public', 'yes'); assert.equal(ok(w.call(undefined, 'tree')).people.length, 5);
  for (const a of ALL.slice(1, -2)) assert.equal(error(w.call(S, a, edit(5, { name: 'x' }, { name: 'أحمد' }))), 'not_allowed'); assert.equal(error(w.call(S, 'photo', {})), 'no_photo'); for (const who of ['', S]) assert.deepEqual(ok(w.call(who, 'smalls', {})), { photos: {}, missing: [] });
});
test('a removed member is out at once, and an unknown role is no role', () => {
  const w = world(); ok(w.call(A, 'member', { email: 'MEMBER@example.test', role: '' })); assert.equal(error(w.call(M, 'tree')), 'not_allowed');
  w.add('Members', { email: 'stranger@example.test', role: 'guest' }); assert.equal(error(w.call(S, 'tree')), 'not_allowed');
});
test('only a sign-in that Google signed is accepted', () => {
  const w = world(), t = token => error(w.call(token, 'tree')), email = 'admin@example.test';
  assert.equal(t(signIn(email, {}, { forged: true })), 'bad_sign_in');
  const [h, , s] = M.split('.'); assert.equal(t([h, A.split('.')[1], s].join('.')), 'bad_sign_in');
  for (const bad of ['x', 'a.b.c', `${h}.${A.split('.')[1]}.`, 'x'.repeat(6000)]) assert.equal(t(bad), 'bad_sign_in');
  assert.equal(t(signIn(email, {}, { head: { alg: 'none' } })), 'bad_sign_in'); assert.equal(t(signIn(email, {}, { head: { kid: 'other' } })), 'bad_sign_in');
});
test('a sign-in must be current, proven, and made for this site and this tree', () => {
  const w = world(), t = more => error(w.call(signIn('admin@example.test', more), 'tree'));
  assert.equal(t({ nonce: codeFor('ANOTHER') }), 'sign_in_for_another_tree'); assert.equal(t({ nonce: undefined }), 'sign_in_for_another_tree');
  assert.equal(t({ aud: 'other' }), 'bad_sign_in'); assert.equal(t({ iss: 'https://evil.test' }), 'bad_sign_in');
  assert.equal(t({ email_verified: false }), 'bad_sign_in'); assert.equal(t({ exp: 1000 }), 'sign_in_expired');
});
test('made-up key names do not make the script ask Google again and again', () => {
  const w = world(); for (let i = 0; i < 5; i++) w.call(signIn('a@b.test', {}, { head: { kid: 'x' + i } }), 'tree'); assert.equal(w.fetches(), 1);
});
test('nobody can sign in before the sheet is connected', () => { const w = world(); w.set('address', ''); assert.equal(error(w.call(A, 'tree')), 'not_set_up'); });

/* ---------- changing ---------- */
test('an admin edits a person', () => { const w = world(); const r = ok(w.call(A, 'change', edit(5, { name: 'يونس', born: '1950' }, { name: 'أحمد' }))); assert.equal(person(w, 5).name, 'يونس'); assert.equal(r.tree.people.find(p => p.id === '5').born, '1950'); });
test('an edit of something changed meanwhile is refused', () => { const w = world(); assert.equal(error(w.call(A, 'change', edit(5, { name: 'يونس' }, { name: 'قديم' }))), 'changed_meanwhile'); assert.equal(person(w, 5).name, 'أحمد'); });
test('a child is added under both parents', () => { const w = world(); ok(w.call(A, 'change', add('child', 1, { name: 'خالد', gender: 'm' }, { other: 2 }))); const p = person(w, 6); assert.deepEqual([p.father, p.mother], ['1', '2']); });
test('a mother\'s child is hers', () => { const w = world(); ok(w.call(A, 'change', add('child', 4, { name: 'ندى', gender: 'f' }))); assert.deepEqual([person(w, 6).father, person(w, 6).mother], ['', '4']); });
test('a wife, a husband and an existing person can be married once', () => {
  const w = world(); ok(w.call(A, 'change', add('spouse', 3, { name: 'زينب', gender: 'f' }, { from: '1950' }))); ok(w.call(A, 'change', add('spouse', 4, undefined, { existing: 5 })));
  assert.deepEqual(w.rows('Marriages').slice(1).map(m => [m.husband, m.wife, m.from]), [['3', '6', '1950'], ['5', '4', '']]);
  assert.equal(error(w.call(A, 'change', add('spouse', 4, undefined, { existing: 5 }))), 'already_married'); assert.equal(error(w.call(A, 'change', add('spouse', 3, { name: 'x', gender: 'm' }))), 'bad_marriage');
});
test('a marriage is corrected, recorded when known only from children, and removed when it has none', () => {
  const w = world(), c = op => w.call(A, 'change', { op }), m = id => w.rows('Marriages').find(x => x.id === String(id));
  ok(c({ kind: 'marriage', marriage: '1', changes: { from: '=1', to: '1948', husband: '5' }, before: {} })); assert.deepEqual([m(1).husband, m(1).from, m(1).to], ['1', '=1', '1948']);
  assert.equal(error(c({ kind: 'marriage', marriage: '1', changes: { to: '1950' }, before: { to: '1940' } })), 'changed_meanwhile'); assert.equal(error(c({ kind: 'marriage', marriage: '1', changes: { to: '1948' } })), 'nothing_to_change');
  assert.equal(error(c({ kind: 'unmarry', marriage: '1' })), 'marriage_has_children'); assert.equal(error(c({ kind: 'unmarry', marriage: '9' })), 'no_such_marriage'); assert.equal(error(c({ kind: 'marriage', marriage: '9', changes: { to: 'x' } })), 'no_such_marriage');
  w.add('People', { id: 6, name: 'ريم', gender: 'f' }); w.add('People', { id: 7, name: 'كرم', gender: 'm', father: 5, mother: 6 });
  ok(c({ kind: 'marriage', marriage: '', husband: '5', wife: '6', changes: { from: '1970' }, before: {} })); assert.deepEqual([m(2).husband, m(2).wife, m(2).from], ['5', '6', '1970']);
  assert.equal(error(c({ kind: 'marriage', husband: '5', wife: '6', changes: { from: '1971' } })), 'already_married'); assert.equal(error(c({ kind: 'marriage', husband: '5', wife: '99', changes: { from: '1971' } })), 'no_such_person');
  ok(c({ kind: 'delete', person: '7' })); ok(c({ kind: 'unmarry', marriage: '2' })); assert.equal(m(2), undefined); assert.equal(person(w, 6).name, 'ريم');
  ok(w.call(A, 'undo', { change: '4' })); assert.equal(m(2).from, '1970');
  for (const kind of ['marriage', 'unmarry']) assert.equal(error(w.call(M, 'suggest', { op: { kind, marriage: '1', changes: { to: 'x' } } })), 'not_allowed');
});
test('a father above the first ancestor becomes the first ancestor', () => {
  const w = world(), t = ok(w.call(A, 'change', add('parent', 1, { name: 'حسن', gender: 'm' }))).tree; assert.equal(t.root, '6'); assert.equal(createFamily(t).nodes.size, 5);
  assert.equal(error(w.call(A, 'change', add('parent', 1, { name: 'x', gender: 'm' }))), 'has_parent');
});
test('delete: not with children, not the first ancestor, and the marriage goes too', () => {
  const w = world(), del = id => w.call(A, 'change', { op: { kind: 'delete', person: id } });
  assert.equal(error(del(3)), 'has_children'); w.add('People', { id: 9, name: 'زينب', gender: 'f' }); w.add('Marriages', { id: 2, husband: 5, wife: 9 });
  ok(del(9)); assert.equal(w.rows('Marriages').length, 1); assert.equal(person(w, 9), undefined); assert.equal(person(w, 5).name, 'أحمد');
  const alone = make({ code }); assert.equal(error(alone.call(A, 'change', { op: { kind: 'delete', person: 1 } })), 'is_root');
});
test('what makes no sense is refused, and nothing is written', () => {
  const w = world(), before = JSON.stringify(w.rows('People')), e = (id, c, b) => error(w.call(A, 'change', edit(id, c, b)));
  assert.equal(e(1, { father: 5 }, {}), 'parent_loop'); assert.equal(e(2, { mother: 4 }, {}), 'parent_loop'); assert.equal(e(5, { father: 4 }, { father: '3' }), 'no_such_father');
  assert.equal(e(5, { mother: 1 }, {}), 'no_such_mother'); assert.equal(e(5, { father: 99 }, { father: '3' }), 'no_such_father'); assert.equal(e(5, { name: ' ' }, { name: 'أحمد' }), 'name_needed');
  assert.equal(e(3, { gender: 'f' }, { gender: 'm' }), 'no_such_father'); assert.equal(e(99, { name: 'x' }), 'no_such_person'); assert.equal(e(5, { id: 7, x: 1 }), 'nothing_to_change');
  assert.equal(e(5, { name: 'x'.repeat(201) }, { name: 'أحمد' }), 'too_long'); assert.equal(error(w.call(A, 'change', add('child', 1, { name: 'x' }))), 'gender_needed');
  assert.equal(JSON.stringify(w.rows('People')), before); assert.equal(w.rows('History').length, 0);
});
test('a formula stays text everywhere it is written', () => {
  const w = world(), f = '=IMPORTXML("http://x")'; ok(w.call(A, 'change', edit(5, { name: f, bio: '=1+1' }, { name: 'أحمد' }))); ok(w.call(A, 'change', add('spouse', 5, { name: '=1', gender: 'f' }, { from: '=2' })));
  assert.equal(person(w, 5).name, f); assert.equal(w.rows('Marriages')[1].from, '=2'); assert.ok(![...w.tabs.values()].some(s => JSON.stringify(s.d).includes('#RAN#')));
});

/* ---------- years ---------- */
test('the years in this family: a wife who died before her birth and married before it', () => {
  const w = world(), wife = (born, died, from) => w.call(A, 'change', add('spouse', 3, { name: 'سعاد', gender: 'f', born, died }, { from }));
  assert.equal(error(wife('1951', '1950', '1949')), 'died_before_born'); assert.equal(error(wife('1951', '', '1949')), 'married_before_born'); assert.equal(error(wife('1930', '1950', '1951')), 'married_after_died');
  assert.equal(w.rows('People').length, 5); assert.equal(w.rows('Marriages').length, 1); ok(wife('1930', '1950', '1949'));
});
test('impossible years are refused between parents, children and marriages', () => {
  const w = world(), set = (id, c) => w.call(A, 'change', edit(id, c, {})); ok(set(1, { born: '1900', died: '1950' })); ok(set(2, { born: '1905', died: '1940' }));
  assert.equal(error(set(3, { born: '1900' })), 'born_before_parent'); assert.equal(error(set(3, { born: '1941' })), 'born_after_mother'); assert.equal(error(set(5, { born: '2999' })), 'year_in_future');
  ok(set(3, { born: '1925', died: '1950' })); assert.equal(error(set(5, { born: '1952' })), 'born_after_father'); ok(set(5, { born: '1951' }));
  const m = (changes, before) => w.call(A, 'change', { op: { kind: 'marriage', marriage: '1', changes, before } });
  assert.equal(error(m({ from: '1930', to: '1929' })), 'marriage_ends_first'); assert.equal(error(m({ to: '1945' })), 'married_after_died'); assert.equal(error(m({ from: '2999' })), 'year_in_future'); ok(m({ from: '1924', to: '1940' }));
  assert.equal(error(w.call(M, 'suggest', edit(5, { died: '1900' }, {}))), 'died_before_born');
});
test('years are read as people write them, in either calendar', () => {
  const w = make({ code }), y = (s, hijri) => { const r = w.ctx.years_(s, hijri); return r && [...r]; };
  assert.deepEqual(y('1951'), [1951, 1951]); assert.deepEqual(y('١٩٥١'), [1951, 1951]); assert.deepEqual(y('12/3/1951'), [1951, 1951]); assert.deepEqual(y('12 مارس 1951'), [1951, 1951]); assert.deepEqual(y('1950 أو 1952'), [1950, 1952]); assert.deepEqual(y('نحو 1900'), [1890, 1910]);
  assert.deepEqual(y('1370', true), [1950, 1951]); assert.deepEqual(y('١/١/١٣٧٠', true), [1950, 1951]); assert.deepEqual(y('11', true), [632, 633]); assert.deepEqual(y('1370 هـ'), [1950, 1951]); assert.deepEqual(y('1951 م', true), [1951, 1951]); assert.deepEqual(y('53 ق.هـ', true), [571, 572]);
  for (const s of ['', 'غير معروف', '12/3', '12 مارس', '12345']) assert.equal(y(s), null);
});
test('a Hijri year has its own column, counts in every check, and must agree with the other one', () => {
  const w = world(), set = (id, c, b = {}) => w.call(A, 'change', edit(id, c, b));
  ok(set(5, { bornHijri: '1370 هـ' })); assert.deepEqual([person(w, 5).born, person(w, 5).bornHijri], ['', '1370']); assert.equal(error(set(5, { died: '1949' })), 'died_before_born'); assert.equal(error(set(5, { born: '1949' })), 'calendars_differ'); assert.equal(error(set(5, { born: '1952' })), 'calendars_differ');
  ok(set(5, { born: '1951 م' })); assert.equal(person(w, 5).born, '1951'); assert.equal(error(set(5, { diedHijri: '1369' })), 'died_before_born');
  assert.equal(error(set(5, { born: '1370 هـ' }, { born: '1951' })), 'wrong_calendar'); assert.equal(error(set(5, { bornHijri: '1951م' }, { bornHijri: '1370' })), 'wrong_calendar'); ok(set(5, { work: 'x 5 م' }));
  const m = changes => w.call(A, 'change', { op: { kind: 'marriage', marriage: '1', changes } }); assert.equal(error(m({ from: '1924', fromHijri: '1350' })), 'calendars_differ'); assert.equal(error(m({ to: '1940', toHijri: '1350' })), 'calendars_differ'); ok(m({ fromHijri: '1342', toHijri: '1359' })); assert.equal(w.rows('Marriages')[0].toHijri, '1359');
  ok(w.call(A, 'change', add('spouse', 5, { name: 'ريم', gender: 'f', bornHijri: '1375' }, { fromHijri: '1395 هـ' }))); assert.equal(w.rows('Marriages')[1].fromHijri, '1395'); assert.equal(error(w.call(A, 'change', add('spouse', 5, { name: 'ريم', gender: 'f' }, { from: '1395 هـ' }))), 'wrong_calendar');
  ok(w.call(M, 'suggest', add('spouse', 5, { name: 'منى', gender: 'f' }, { fromHijri: '1400' }))); ok(w.call(A, 'decide', { suggestion: '1', approve: true })); assert.equal(w.rows('Marriages')[2].fromHijri, '1400');
  ok(w.call(A, 'change', { op: { kind: 'marriage', husband: '5', wife: '4', changes: { toHijri: '1420' } } })); assert.equal(w.rows('Marriages')[3].toHijri, '1420');
});
test('a date whose calendar was written by hand in the sheet can still be corrected', () => {
  const w = world(), d = w.tabs.get('People').d; d.find(r => r[0] === '5')[d[0].indexOf('born')] = '1370 هـ'; ok(w.call(M, 'suggest', edit(5, { born: '1951' }, { born: '1370 هـ' }))); ok(w.call(A, 'decide', { suggestion: '1', approve: true, now: { born: '1370 هـ' } })); assert.equal(person(w, 5).born, '1951');
});
test('moved, renamed or missing columns stop everything, and nothing is written', () => {
  for (const spoil of [d => d.forEach(r => r.splice(7, 1)), d => { d[0][1] = 'الاسم'; }, d => d.forEach(r => r.unshift(''))]) {
    const w = world(), d = w.tabs.get('People').d; spoil(d); const was = JSON.stringify(d), r = w.call(A, 'change', edit(5, { name: 'يونس' }, { name: 'أحمد' })); assert.deepEqual([r.error, r.limit], ['wrong_columns', 'People']); assert.equal(w.call(A, 'tree').error, 'wrong_columns'); assert.equal(JSON.stringify(d), was);
  }
  const w = world(); w.tabs.get('People').d[0].push('ملاحظاتي'); ok(w.call(A, 'tree')); // a column of the admin's own, after ours, is fine
});
test('the calendar people see first is a setting', () => {
  const w = world(); assert.equal(ok(w.call(A, 'tree')).calendar, 'g'); w.set('calendar', 'هـ'); assert.equal(ok(w.call(A, 'tree')).calendar, 'h'); w.set('calendar', ''); assert.equal(ok(w.call(A, 'tree')).calendar, 'g');
});
test('unlikely years are refused: a life over 120, a marriage before 10, a parent under 12, a mother over 60', () => {
  const w = world(), set = (id, c) => w.call(A, 'change', edit(id, c, {})), wife = (born, from) => w.call(A, 'change', add('spouse', 4, { name: 'كرم', gender: 'm', born }, { from }));
  assert.equal(error(set(5, { born: '1800', died: '1921' })), 'lived_too_long'); ok(set(5, { born: '1920' })); assert.equal(error(set(3, { born: '1700' })), 'lived_too_long');
  assert.equal(error(wife('1370', '1949')), 'lived_too_long'); assert.equal(error(wife('1940', '1949')), 'married_too_young'); ok(w.call(A, 'change', add('spouse', 4, { name: 'كرم', gender: 'm', bornHijri: '1370' }, { from: '1961' })));
  assert.equal(error(set(3, { born: '1909' })), 'parent_too_young'); ok(set(3, { born: '1908' })); assert.equal(error(set(2, { born: '1847' })), 'mother_too_old'); ok(set(2, { born: '1848' })); ok(set(1, { born: '1840' }));
});
test('a spouse who died too young is refused without a marriage year, and so are lives that never met', () => {
  const w = world(), wife = (born, died, more = {}) => w.call(A, 'change', add('spouse', 5, { name: 'سعاد', gender: 'f', born, died, ...more }));
  const r = wife('1908', '1909'); assert.deepEqual([r.error, r.limit], ['spouse_died_young', 10]); assert.equal(error(wife('1908', '1908')), 'spouse_died_young'); assert.equal(error(wife('1908', '1917')), 'spouse_died_young'); assert.equal(error(wife('', '', { bornHijri: '1326', diedHijri: '1330' })), 'spouse_died_young'); assert.equal(w.rows('People').length, 5); ok(wife('1908', '1918'));
  ok(w.call(A, 'change', edit(5, { born: '1900', died: '1930' }, {}))); assert.equal(error(wife('1921', '')), 'spouses_apart'); assert.equal(error(wife('', '1909')), 'spouses_apart'); ok(wife('1920', '')); ok(wife('', '1910')); ok(wife('', ''));
  const m = changes => w.call(A, 'change', { op: { kind: 'marriage', marriage: '2', changes } }); assert.equal(error(m({ to: '1917' })), 'married_too_young'); assert.equal(error(m({ from: '1908' })), 'married_too_young'); ok(m({ to: '1918' }));
  w.set('minMarriageAge', ''); ok(wife('1929', '1930')); assert.equal(error(wife('1931', '')), 'spouses_apart');
});
test('a parent who died too young is refused without the child\'s birth, and so are parents whose lives never met', () => {
  const w = world(), set = (id, c, b = {}) => w.call(A, 'change', edit(id, c, b));
  const r = set(1, { born: '1900', died: '1910' }); assert.deepEqual([r.error, r.limit], ['parent_died_young', 12]); ok(set(1, { born: '1900', died: '1911' })); assert.equal(error(set(2, { born: '1900', died: '1911' })), 'parent_died_young');
  assert.equal(error(set(2, { born: '1901' })), 'parents_apart'); assert.equal(error(set(2, { died: '1911' })), 'parents_apart'); ok(set(2, { died: '1912' }));
  assert.equal(error(set(4, { died: '1911' })), 'parent_too_young'); ok(set(4, { died: '1912' })); assert.equal(error(set(3, { died: '1912' })), 'generations_close'); // 3 has a son, 4 has nobody
});
test('generations too close together are refused, whoever between them has no year', () => {
  const w = world(), set = (id, c, b = {}) => w.call(A, 'change', edit(id, c, b)), close = r => assert.deepEqual([r.error, r.limit], ['generations_close', 12]); // 5 is the son of 3, who is the son of 1 and 2
  ok(set(1, { born: '1950' })); close(set(5, { born: '1955' })); close(set(5, { born: '1973' })); close(set(5, { died: '1973' })); close(set(5, { bornHijri: '1392' })); close(set(3, { died: '1972' })); ok(set(5, { born: '1974' }));
  close(set(1, { born: '1951' }, { born: '1950' })); ok(w.call(A, 'change', add('child', 5, { name: 'آدم', gender: 'm' }))); close(w.call(A, 'change', add('child', 6, { name: 'نوح', gender: 'm', born: '1997' }))); ok(w.call(A, 'change', add('child', 6, { name: 'نوح', gender: 'm', born: '1998' })));
  const wed = from => w.call(A, 'change', add('spouse', 4, { name: 'كرم', gender: 'm' }, { from })); close(wed('1971')); close(w.call(A, 'change', add('spouse', 4, { name: 'زيد', gender: 'm', died: '1971' }))); ok(w.call(A, 'change', add('spouse', 4, { name: 'زيد', gender: 'm' }))); close(set(4, { died: '1971' })); ok(wed('1972'));
  w.set('minParentAge', ''); ok(set(3, { died: '1974' }));
});
test('generations too far apart are refused, and only when nothing could fill the time', () => {
  const w = world(), set = (id, c, b = {}) => w.call(A, 'change', edit(id, c, b)), far = r => assert.equal(r.error, 'generations_far');
  ok(set(1, { died: '1800' })); far(set(5, { born: '1950' })); far(set(5, { born: '1923' })); ok(set(5, { born: '1922' })); // a father born in 1801 at the latest, dead by 1921, and a year
  far(set(3, { died: '1922' })); far(w.call(A, 'change', add('spouse', 4, { name: 'كرم', gender: 'm' }, { from: '1922' }))); ok(w.call(A, 'change', add('spouse', 4, { name: 'كرم', gender: 'm' }, { from: '1921' })));
  far(w.call(A, 'change', add('child', 4, { name: 'نوح', gender: 'm', born: '1862' }))); ok(w.call(A, 'change', add('child', 4, { name: 'نوح', gender: 'm', born: '1861' }))); // through a mother: 60 years at most
  w.set('maxMotherAge', ''); w.set('maxLife', ''); ok(set(5, { born: '1950' }, { born: '1922' }));
});
test('a loop typed in the sheet by hand is refused, not followed for ever', () => {
  const w = world(), d = w.tabs.get('People').d; d.find(r => r[0] === '1')[d[0].indexOf('father')] = '5'; assert.equal(error(w.call(A, 'change', edit(4, { work: 'x' }, {}))), 'parent_loop');
});
test('the limits are the Settings tab\'s: changed, switched off, missing or nonsense', () => {
  const w = world(), set = (id, c) => w.call(A, 'change', edit(id, c, {})), rows = () => w.tabs.get('Settings').d;
  assert.deepEqual(w.rows('Settings').slice(-4).map(r => [r.key, r.value, Boolean(r.note)]), [['maxLife', '120', true], ['minMarriageAge', '10', true], ['minParentAge', '12', true], ['maxMotherAge', '60', true]]);
  ok(set(3, { born: '1900' })); w.set('minParentAge', '٢٠'); const r = set(5, { born: '1919' }); assert.deepEqual([r.error, r.limit], ['parent_too_young', 20]); w.set('minParentAge', ''); ok(set(5, { born: '1905' }));
  w.set('maxLife', 'كثير'); assert.equal(set(5, { died: '2026' }).limit, 120); w.set('maxLife', '130'); ok(set(5, { died: '2026' }));
  w.set('maxMotherAge', '50'); assert.equal(set(2, { born: '1849' }).limit, 50); rows().splice(rows().findIndex(x => x[0] === 'maxMotherAge'), 1); ok(set(2, { born: '1849' })); assert.equal(w.call(A, 'change', edit(2, { born: '1839' }, { born: '1849' })).limit, 60);
  w.set('minMarriageAge', '18'); assert.equal(w.call(A, 'change', { op: { kind: 'marriage', marriage: '1', changes: { from: '1866' } } }).limit, 18);
});
test('a sheet whose limits were deleted still works, with the usual ones', () => {
  const w = world(), d = w.tabs.get('Settings').d; d.splice(d.findIndex(r => r[0] === 'maxLife')); assert.ok(d.some(r => r[0] === 'address'));
  assert.equal(w.call(A, 'change', edit(5, { born: '1800', died: '1921' }, {})).limit, 120); ok(w.call(A, 'change', edit(5, { born: '1920' }, {}))); ok(w.call(A, 'change', add('parent', 1, { name: 'حسن', gender: 'm' })));
});
test('a new first ancestor keeps the notes in the Settings tab, and can be undone', () => {
  const w = world(), note = () => w.rows('Settings').find(r => r.key === 'root').note, was = note(); assert.ok(was); ok(w.call(A, 'change', add('parent', 1, { name: 'حسن', gender: 'm' }))); assert.equal(note(), was); ok(w.call(A, 'undo', { change: '1' })); assert.equal(note(), was);
});
test('bad years already in the sheet do not stop other work, and can be put right one at a time', () => {
  const w = world(); w.add('People', { id: 6, name: 'سعاد', gender: 'f', born: '1951', died: '1950' }); w.add('Marriages', { id: 2, husband: 3, wife: 6, from: '1949' });
  ok(w.call(A, 'change', edit(5, { work: 'x' }, {}))); ok(w.call(A, 'change', edit(6, { bio: 'x' }, {}))); ok(w.call(A, 'change', edit(6, { died: '2010' }, { died: '1950' })));
  assert.equal(error(w.call(A, 'change', edit(6, { born: '1952' }, { born: '1951' }))), 'married_before_born'); ok(w.call(A, 'change', { op: { kind: 'marriage', marriage: '2', changes: { from: '1975' }, before: { from: '1949' } } }));
  for (const n of [4, 3]) ok(w.call(A, 'undo', { change: n })); assert.equal(person(w, 6).died, '1950');
});
test('the made-up family has no impossible year', () => {
  const w = make({ code }), d = JSON.parse(readFileSync(new URL('../site/data/sample.json', import.meta.url), 'utf8')), text = r => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, String(v)]));
  const t = { People: d.people.map(p => ({ born: '', died: '', ...text(p) })), Marriages: d.marriages.map(m => ({ from: '', to: '', ...text(m) })), Settings: [] }; assert.deepEqual(Object.keys(w.ctx.impossible_(t)), []);
});

/* ---------- suggestions ---------- */
test('a suggestion waits, shows old and new, and is applied once when approved', () => {
  const w = world(); ok(w.call(M, 'suggest', edit(5, { name: 'يونس' }, { name: 'أحمد' }))); assert.equal(person(w, 5).name, 'أحمد');
  const [s] = ok(w.call(A, 'suggestions')); assert.deepEqual([s.by, s.now.name, s.op.changes.name], ['member@example.test', 'أحمد', 'يونس']); assert.equal(ok(w.call(A, 'tree')).waiting, 1);
  const go = { suggestion: s.id, approve: true, now: s.now }; ok(w.call(A, 'decide', go)); assert.equal(person(w, 5).name, 'يونس'); assert.equal(error(w.call(A, 'decide', go)), 'not_waiting');
});
test('a declined suggestion changes nothing', () => { const w = world(); ok(w.call(M, 'suggest', add('child', 5, { name: 'آدم', gender: 'm' }))); ok(w.call(A, 'decide', { suggestion: '1', approve: false })); assert.equal(w.rows('People').length, 5); assert.equal(ok(w.call(A, 'suggestions')).length, 0); });
test('approving over a newer value is refused, and the suggestion keeps waiting', () => {
  const w = world(); ok(w.call(M, 'suggest', edit(5, { name: 'يونس' }, { name: 'أحمد' }))); ok(w.call(A, 'change', edit(5, { name: 'أنس' }, { name: 'أحمد' })));
  assert.equal(error(w.call(A, 'decide', { suggestion: '1', approve: true, now: { name: 'أحمد' } })), 'changed_meanwhile'); assert.equal(ok(w.call(A, 'suggestions'))[0].now.name, 'أنس');
});
test('deleting cannot be suggested, nonsense neither, and 50 may wait', () => {
  const w = world(); assert.equal(error(w.call(M, 'suggest', { op: { kind: 'delete', person: 5 } })), 'not_allowed'); assert.equal(error(w.call(M, 'suggest', edit(1, { father: 5 }, {}))), 'parent_loop');
  for (let i = 0; i < 50; i++) w.add('Suggestions', { id: i + 1, by: 'member@example.test', op: '{}', status: 'waiting' });
  assert.equal(error(w.call(M, 'suggest', edit(5, { name: 'x' }, { name: 'أحمد' }))), 'too_many');
});

/* ---------- nickname, phones and links ---------- */
const contact = { nickname: 'أبو عمر', phones: '٠١٠٠ 123-4567|جوال\n\n +20 (100) 000 0000 ', links: 'https://example.test/a?b=1 | صفحته\nhttp://x.test' }, tidyPhones = '0100 123-4567 | جوال\n+20 (100) 000 0000', tidyLinks = 'https://example.test/a?b=1 | صفحته\nhttp://x.test';
test('a nickname, phones and links are kept tidy, and suggested like anything else', () => {
  const w = world(), tree = ok(w.call(A, 'change', edit(5, contact, {}))).tree, p = tree.people.find(x => x.id === '5'); assert.equal(tree.contact, true); assert.deepEqual([p.nickname, p.phones, p.links], ['أبو عمر', tidyPhones, tidyLinks]);
  ok(w.call(M, 'suggest', edit(5, { phones: '123' }, { phones: tidyPhones }))); ok(w.call(A, 'decide', { suggestion: '1', approve: true, now: { phones: tidyPhones } })); assert.equal(person(w, 5).phones, '123'); ok(w.call(A, 'change', edit(5, { phones: '' }, { phones: '123' }))); assert.equal(person(w, 5).phones, '');
  ok(w.call(A, 'change', add('child', 3, { name: 'x', gender: 'm', ...contact }))); assert.equal(person(w, 6).phones, tidyPhones);
});
test('which name the tree shows is kept, suggested, seen by visitors, and copied', async () => {
  const w = world(), tree = ok(w.call(A, 'change', edit(5, { nickname: 'أبو عمر', drawAs: 'name' }, {}))).tree; assert.equal(tree.drawAs, true); assert.equal(person(w, 5).drawAs, 'name'); w.set('public', 'yes'); assert.equal(ok(w.call('', 'tree')).people.find(x => x.id === '5').drawAs, 'name');
  ok(w.call(M, 'suggest', edit(5, { drawAs: '' }, { drawAs: 'name' }))); ok(w.call(A, 'decide', { suggestion: '1', approve: true, now: { drawAs: 'name' } })); assert.equal(person(w, 5).drawAs, ''); ok(w.call(A, 'undo', { change: '2' })); assert.equal(person(w, 5).drawAs, 'name');
  const c = big(['cloning']), n = fresh(); ok(c.call(A, 'change', edit(5, { nickname: 'x', drawAs: 'name' }, {}))); await clone(c, n); assert.equal(n.rows('People').find(p => p.id === '5').drawAs, 'name');
});
test('what is not a phone or a link is refused', () => {
  const w = world(), t = (k, v) => error(w.call(A, 'change', edit(5, { [k]: v }, {})));
  for (const v of ['غير معروف', '12', '1'.repeat(40), 'tel:123456', '=1+1']) assert.equal(t('phones', v), 'bad_phone', v); for (const v of ['javascript:alert(1)', 'example.test', 'https://a b', 'https://x.test/"><script>', 'data:text/html,x']) assert.equal(t('links', v), 'bad_link', v);
  assert.equal(t('phones', '1234\n'.repeat(6)), 'too_long'); assert.equal(t('links', 'https://x.test\n'.repeat(11)), 'too_long'); assert.equal(t('phones', `1234|${'x'.repeat(41)}`), 'too_long'); assert.equal(t('links', 'x'.repeat(6001)), 'too_long');
});
test('a public tree never gives phones or links to visitors', () => {
  const w = world(); ok(w.call(A, 'change', edit(5, contact, {}))); w.set('public', 'yes');
  for (const who of ['', S]) { const p = ok(w.call(who, 'tree')).people.find(x => x.id === '5'); assert.equal(p.phones, undefined); assert.equal(p.links, undefined); assert.equal(p.nickname, 'أبو عمر'); } for (const who of [M, A]) { const p = ok(w.call(who, 'tree')).people.find(x => x.id === '5'); assert.equal(p.phones, tidyPhones); assert.equal(p.links, tidyLinks); }
});
test('a tree from before these columns gets their headings with the first change, whatever it is', () => {
  const w = world(), s = w.tabs.get('People'), d = s.d, heads = d[0].slice(15); for (const r of d) r.length = Math.min(r.length, 16); s.deleteColumns(17, 10); assert.equal(ok(w.call(M, 'tree')).people.length, 5); assert.equal(d[0].length, 16);
  ok(w.call(A, 'change', edit(5, { nickname: 'x' }, {}))); assert.deepEqual(d[0].slice(15), heads); assert.equal(ok(w.call(M, 'tree')).people.find(x => x.id === '5').nickname, 'x');
  const o = world(), e = o.tabs.get('People').d; for (const r of e) r.length = Math.min(r.length, 16); e[2][17] = 'my note'; assert.equal(error(o.call(A, 'tree')), 'wrong_columns'); assert.equal(e[2][17], 'my note');
});

/* ---------- photos ---------- */
const jpeg = (n, size = 1000) => 'data:image/jpeg;base64,/9j/' + String(n).padEnd(size, 'A'), photo = (id, picture, was = '') => ({ op: { kind: 'edit', person: id, changes: { photo: picture }, before: { photo: was } } });
test('a photo is kept in its own tab, and the tree holds only its number', () => {
  const w = world(), tree = ok(w.call(A, 'change', photo(5, jpeg(1)))).tree, id = tree.people.find(p => p.id === '5').photo; assert.match(id, /^[0-9a-f-]{36}$/); assert.ok(!JSON.stringify(tree).includes('/9j/')); assert.equal(tree.photos, true);
  for (const who of [A, M]) assert.equal(ok(w.call(who, 'photo', { photo: id })).picture, jpeg(1)); assert.deepEqual(w.rows('Photos').map(p => [p.person, p.by]), [['5', 'admin@example.test']]);
  assert.ok(!JSON.stringify(w.rows('History')).includes('/9j/')); ok(w.call(A, 'change', photo(4, jpeg(2)))); const two = person(w, 4).photo; assert.equal(ok(w.call(M, 'photo', { photo: two })).picture, jpeg(2)); assert.equal(ok(w.call(M, 'photo', { photo: id })).picture, jpeg(1));
  for (let i = 3; i < 40; i++) w.add('Photos', { id: `x${i}`, picture: jpeg(i) }); w.tabs.get('Photos').read = 0; ok(w.call(M, 'photo', { photo: id })); assert.ok(w.tabs.get('Photos').read < 42, 'only the numbers and one picture are read');
});
test('photos stay private: nobody, strangers, and members for one that is not in the tree', () => {
  const w = world(); ok(w.call(A, 'change', photo(5, jpeg(1)))); const first = person(w, 5).photo;
  for (const who of ['', S]) assert.equal(error(w.call(who, 'photo', { photo: first })), 'not_allowed');
  ok(w.call(A, 'change', photo(5, jpeg(2), first))); assert.equal(error(w.call(M, 'photo', { photo: first })), 'no_photo'); assert.equal(ok(w.call(A, 'photo', { photo: first })).picture, jpeg(1));
  ok(w.call(M, 'suggest', photo(4, jpeg(3)))); const waiting = w.rows('Photos')[2].id; assert.equal(error(w.call(M, 'photo', { photo: waiting })), 'no_photo'); assert.equal(ok(w.call(A, 'photo', { photo: waiting })).picture, jpeg(3));
  for (const bad of ['', undefined, 'id', 'x']) for (const who of [A, M]) assert.equal(error(w.call(who, 'photo', { photo: bad })), 'no_photo');
  w.set('public', 'yes'); assert.equal(ok(w.call('', 'photo', { photo: person(w, 5).photo })).picture, jpeg(2)); assert.equal(error(w.call('', 'photo', { photo: waiting })), 'no_photo');
});
test('only a small JPEG is taken, only for someone in the tree, and a refusal leaves nothing behind', () => {
  const w = world(), none = (r, why) => { assert.equal(error(r), why); assert.equal(w.rows('Photos').length, 0); };
  for (const bad of ['x', 'https://evil.test/a.jpg', 'data:image/svg+xml;base64,/9j/AAAA', 'data:text/html;base64,/9j/AAAA', 'data:image/jpeg;base64,AAAA', jpeg('"><b>'), jpeg(1) + '\n', jpeg(1, 48000), null]) for (const [who, a] of [[A, 'change'], [M, 'suggest']]) none(w.call(who, a, photo(5, bad)), 'bad_photo');
  for (const [who, a] of [[A, 'change'], [M, 'suggest']]) { none(w.call(who, a, photo(99, jpeg(1))), 'no_such_person'); none(w.call(who, a, photo(5, jpeg(1), 'older')), 'changed_meanwhile'); none(w.call(who, a, add('child', 5, { name: 'آدم', gender: 'm', photo: jpeg(1) })), 'bad_photo'); }
  ok(w.call(A, 'change', photo(5, jpeg(1, 47900)))); const id = person(w, 5).photo; assert.equal(error(w.call(A, 'change', photo(4, id))), 'bad_photo'); // one person's photo cannot be named for another
});
test('a suggested photo waits for an admin; a declined one is removed', () => {
  const w = world(); ok(w.call(M, 'suggest', photo(5, jpeg(1)))); assert.equal(person(w, 5).photo, ''); assert.ok(!JSON.stringify(w.rows('Suggestions')).includes('/9j/'));
  const [s] = ok(w.call(A, 'suggestions')); assert.equal(s.op.changes.photo, w.rows('Photos')[0].id); assert.equal(s.now.photo, '');
  ok(w.call(A, 'decide', { suggestion: s.id, approve: true, now: s.now })); assert.equal(ok(w.call(M, 'photo', { photo: person(w, 5).photo })).picture, jpeg(1));
  ok(w.call(M, 'suggest', photo(4, jpeg(2)))); ok(w.call(A, 'decide', { suggestion: '2', approve: false })); assert.deepEqual(w.rows('Photos').map(p => p.person), ['5']); assert.equal(person(w, 4).photo, '');
  ok(w.call(M, 'suggest', edit(5, { work: 'x' }, { work: '' }))); ok(w.call(A, 'decide', { suggestion: '3', approve: false })); assert.equal(w.rows('Photos').length, 1);
});
test('a photo can be replaced, removed and brought back', () => {
  const w = world(), now = () => person(w, 5).photo; ok(w.call(A, 'change', photo(5, jpeg(1)))); const one = now(); ok(w.call(A, 'change', photo(5, jpeg(2), one))); ok(w.call(A, 'undo', { change: '2' })); assert.equal(now(), one);
  ok(w.call(A, 'change', photo(5, '', one))); assert.equal(now(), ''); ok(w.call(A, 'undo', { change: '4' })); assert.equal(ok(w.call(M, 'photo', { photo: now() })).picture, jpeg(1));
  ok(w.call(A, 'change', edit(5, { work: 'x' }, {}))); assert.equal(now(), one);
});
test('a tree from before photos goes on as it was, and its first photo adds what is missing', () => {
  const w = world(), d = w.tabs.get('People').d; ok(w.call(A, 'change', edit(5, { work: 'x' }, {}))); for (const r of d) r.length = 15; w.tabs.delete('Photos');
  for (const r of w.tabs.get('History').d.slice(1)) for (const c of [6, 7]) if (r[c]) { const o = JSON.parse(r[c]); for (const k of ['photo', 'nickname', 'phones', 'links', 'drawAs']) delete o[k]; r[c] = JSON.stringify(o); }
  ok(w.call(M, 'tree')); assert.equal(error(w.call(M, 'photo', { photo: 'x' })), 'no_photo'); assert.equal(ok(w.call(A, 'history'))[0].newer, undefined); ok(w.call(A, 'undo', { change: '1' })); assert.equal(person(w, 5).work, ''); assert.equal(d[0][15], 'photo'); for (const r of d) r.length = 15;
  ok(w.call(A, 'change', photo(5, jpeg(1)))); assert.equal(d[0][15], 'photo'); assert.equal(ok(w.call(M, 'photo', { photo: person(w, 5).photo })).picture, jpeg(1));
  const q = world(); q.tabs.get('Photos').d[0] = ['my own']; assert.deepEqual([q.call(A, 'change', photo(5, jpeg(1)))].map(r => [r.error, r.limit]), [['wrong_columns', 'Photos']]); assert.equal(q.tabs.get('Photos').d.length, 1);
  const o = world(), e = o.tabs.get('People').d; for (const r of e) r.length = 15; e[1][15] = 'a note of the admin'; const was = JSON.stringify(e); assert.equal(error(o.call(M, 'tree')), 'wrong_columns'); assert.equal(error(o.call(A, 'change', photo(5, jpeg(1)))), 'wrong_columns'); assert.equal(JSON.stringify(e), was);
});

const withSmall = (id, n, was = '') => { const p = photo(id, jpeg(n), was); p.op.small = jpeg(`s${n}`, 300); return p; };
test('the tiny copy is kept beside its picture, and given to those who see the tree', () => {
  const w = world(); ok(w.call(A, 'change', withSmall(5, 1))); ok(w.call(A, 'change', photo(4, jpeg(2)))); ok(w.call(M, 'suggest', withSmall(3, 3))); const [five, four, waiting] = w.rows('Photos').map(p => p.id), all = [five, four, waiting, 'x'];
  for (const who of [A, M]) assert.deepEqual(ok(w.call(who, 'smalls', { photos: all })), { photos: { [five]: jpeg('s1', 300) }, missing: who === A ? [four] : [] });
  assert.deepEqual(ok(w.call(A, 'smalls', { photos: [four] })), { photos: {}, missing: [four] }); assert.deepEqual(ok(w.call(M, 'smalls')), { photos: {}, missing: [] }); for (const who of ['', S]) assert.equal(error(w.call(who, 'smalls', { photos: all })), 'not_allowed');
  assert.ok(!JSON.stringify([w.rows('History'), w.rows('Suggestions'), ok(w.call(A, 'tree'))]).includes('/9j/')); ok(w.call(A, 'decide', { suggestion: '1', approve: true, now: { photo: '' } })); assert.equal(ok(w.call(M, 'smalls', { photos: all })).photos[waiting], jpeg('s3', 300));
  for (const bad of ['x', 'https://evil.test/a.jpg', jpeg(1, 8000)]) { const p = photo(5, jpeg(9), five); p.op.small = bad; assert.equal(error(w.call(A, 'change', p)), 'bad_photo'); } assert.equal(w.rows('Photos').length, 3);
});
test('an admin adds the tiny copies that are missing, and never replaces one', () => {
  const w = world(); ok(w.call(A, 'change', withSmall(5, 1))); ok(w.call(A, 'change', photo(4, jpeg(2)))); const [five, four] = w.rows('Photos').map(p => p.id), add = (...list) => w.call(A, 'addSmalls', { photos: list });
  assert.deepEqual(ok(add({ id: five, small: jpeg('new', 300) }, { id: four, small: jpeg('s2', 300) }, { id: 'x', small: 'x' }, null)), { added: 1 }); assert.deepEqual(w.rows('Photos').map(p => p.small), [jpeg('s1', 300), jpeg('s2', 300)]); assert.deepEqual(w.rows('Photos').map(p => p.picture), [jpeg(1), jpeg(2)]);
  ok(w.call(A, 'change', photo(3, jpeg(3)))); const three = w.rows('Photos')[2].id; for (const small of ['https://evil.test/a', jpeg(1, 8000), undefined]) assert.equal(error(add({ id: three, small })), 'bad_photo'); assert.equal(w.rows('Photos')[2].small, ''); assert.deepEqual(ok(w.call(A, 'addSmalls')), { added: 0 });
});
test('a Photos tab from before tiny copies gets the column when it is needed', () => {
  const w = world(), d = w.tabs.get('Photos').d; ok(w.call(A, 'change', photo(5, jpeg(1)))); for (const r of d) r.length = 5; const id = d[1][0]; assert.deepEqual(ok(w.call(A, 'smalls', { photos: [id] })), { photos: {}, missing: [id] }); assert.equal(d[0].length, 5);
  ok(w.call(A, 'addSmalls', { photos: [{ id, small: jpeg('s', 300) }] })); assert.equal(d[0][5], 'small'); assert.equal(ok(w.call(M, 'smalls', { photos: [id] })).photos[id], jpeg('s', 300)); for (const r of d) r.length = 5; ok(w.call(A, 'change', withSmall(4, 2))); assert.equal(d[0][5], 'small');
  d[0][5] = 'my notes'; d[1][5] = 'a note'; assert.deepEqual(ok(w.call(M, 'smalls', { photos: [id] })).photos, {}); assert.equal(error(w.call(A, 'change', withSmall(3, 3))), 'wrong_columns'); assert.equal(error(w.call(A, 'addSmalls', { photos: [{ id, small: jpeg('s', 300) }] })), 'wrong_columns'); assert.equal(d[1][5], 'a note'); assert.equal(d.length, 3);
});

/* ---------- settings ---------- */
test('an admin turns the switches on and off, and nothing else this way', () => {
  const w = world(); assert.deepEqual(ok(w.call(A, 'settings')), { cloning: false, clonePhotos: false, clonePhones: false, public: false }); assert.equal(error(w.call('', 'tree')), 'not_allowed');
  assert.deepEqual(ok(w.call(A, 'setting', { key: 'public', on: true })).settings, { cloning: false, clonePhotos: false, clonePhones: false, public: true }); ok(w.call('', 'tree'));
  ok(w.call(A, 'setting', { key: 'public', on: true })); assert.equal(w.rows('History').length, 1); ok(w.call(A, 'setting', { key: 'public', on: 'yes' })); assert.equal(error(w.call('', 'tree')), 'not_allowed');
  for (const key of ['root', 'address', 'x', undefined, '__proto__']) assert.equal(error(w.call(A, 'setting', { key, on: true })), 'unknown_action');
  assert.equal(ok(w.call(A, 'history'))[0].fixed, true); assert.equal(error(w.call(A, 'undo', { change: '2' })), 'not_waiting'); assert.equal(error(w.call('', 'tree')), 'not_allowed');
  const d = w.tabs.get('Settings').d; d.splice(d.findIndex(r => r[0] === 'cloning'), 1); assert.equal(ok(w.call(A, 'setting', { key: 'cloning', on: true })).tree.clone, 'yes'); assert.ok(w.rows('Settings').find(r => r.key === 'cloning').note); // a tree from before
});

/* ---------- cloning ---------- */
const OLD = 'REHEARSAL_TREE-1';
/* 1 سالم + 2 ليلى: 3 عمر, 4 هدى. 3 + 6 سعاد: 5 أحمد, 7 منى. 4 + 8 خالد (an outsider): 9 زيد. 5 + 10 ندى, who is 4's and so from the other branch: 11 بدر. 3 + 12 رنا: no children. 13 سمير: سعاد's, from before. */
function big(switches = ['cloning', 'clonePhotos']) {
  const w = world(); w.tabs.get('People').d.length = 5;
  for (const p of [{ id: 5, name: 'أحمد', gender: 'm', father: 3, mother: 6, bio: '=1+1' }, { id: 6, name: 'سعاد', gender: 'f' }, { id: 7, name: 'منى', gender: 'f', father: 3, mother: 6 }, { id: 8, name: 'خالد', surname: 'الآخر', gender: 'm' }, { id: 9, name: 'زيد', gender: 'm', father: 8, mother: 4 },
    { id: 10, name: 'ندى', gender: 'f', father: 8, mother: 4 }, { id: 11, name: 'بدر', gender: 'm', father: 5, mother: 10 }, { id: 12, name: 'رنا', gender: 'f' }, { id: 13, name: 'سمير', gender: 'm', mother: 6 }]) w.add('People', p);
  w.add('Marriages', { id: 2, husband: 3, wife: 12, from: '1950' }); for (const k of switches) w.set(k, 'yes'); return w;
}
const fresh = () => { const w = make({ code, answers: ['مؤقت', 'المؤقت'] }); return w; };
/* The site's own steps, between two stand-ins. */
const clone = (from, to, person = '', more = {}) => copyTree({ from: OLD, person, going: () => true, tell() {}, source: async (a, m) => answer(from.call(M, a, m)), target: async (a, m) => answer(to.call(A, a, m)), ...more });
const answer = r => { if (!r.ok) throw Object.assign(new Error(r.error), { code: r.error }); return JSON.parse(JSON.stringify(r.data)); };
const ids = w => w.rows('People').map(p => p.id).sort((a, b) => a - b).join(), refused = (p, code) => assert.rejects(p, { code });
test('only members copy, and only when the admin allows it', async () => {
  const off = big([]); for (const who of [A, M]) for (const a of ['copy', 'copyPhotos']) assert.equal(error(off.call(who, a)), 'clone_off'); assert.equal(ok(off.call(M, 'tree')).clone, undefined); assert.equal(off.rows('History').length, 0);
  const w = big(); w.set('public', 'yes'); for (const who of ['', S]) { for (const a of ['copy', 'copyPhotos']) assert.equal(error(w.call(who, a)), 'not_allowed'); assert.equal(ok(w.call(who, 'tree')).clone, undefined); }
  assert.equal(ok(w.call(M, 'tree')).clone, 'photos'); ok(w.call(M, 'copy')); const people = big(['cloning']); assert.equal(ok(people.call(M, 'tree')).clone, 'yes'); ok(people.call(M, 'copy')); assert.equal(error(people.call(M, 'copyPhotos', { photos: [] })), 'clone_off');
});
test('a whole tree is copied with its photos, and nothing of who was in it', async () => {
  const w = big(), n = fresh(); ok(w.call(A, 'change', withSmall(5, 5))); ok(w.call(A, 'change', photo(8, jpeg(8)))); ok(w.call(M, 'suggest', edit(5, { work: 'x' }, { work: '' })));
  const before = w.rows('People'), r = await clone(w, n); assert.deepEqual(r, { people: 13, photos: 2, missing: 0 });
  assert.deepEqual(n.rows('People'), before); assert.deepEqual(n.rows('Marriages'), w.rows('Marriages')); assert.deepEqual(w.rows('People'), before); for (const i of [5, 8]) assert.equal(ok(n.call(A, 'photo', { photo: person(n, i).photo })).picture, jpeg(i));
  assert.deepEqual(n.rows('Photos').map(p => p.small), [jpeg('s5', 300), '']);
  assert.deepEqual(n.rows('Members').map(m => m.email), ['admin@example.test']); assert.equal(n.rows('Suggestions').length, 0); assert.deepEqual(n.rows('History').map(h => h.what), ['clone']); assert.ok(!JSON.stringify([...n.tabs.values()].map(s => s.d)).includes('member@'));
  const tree = ok(n.call(A, 'tree')); assert.equal(tree.family, 'التجريبي'); assert.equal(tree.title, 'شجرة عائلة المؤقت'); assert.equal(createFamily(tree).nodes.size, createFamily(ok(w.call(A, 'tree'))).nodes.size); assert.equal(n.rows('Settings').some(s => s.key === 'copying'), false); assert.equal(ok(n.call(A, 'cloned')).state, 'used');
  ok(n.call(A, 'change', edit(5, { name: 'يونس' }, { name: 'أحمد' }))); assert.equal(person(w, 5).name, 'أحمد'); assert.equal(ok(n.call(A, 'change', add('child', 5, { name: 'آدم', gender: 'm' }))).tree.people.length, 14);
});
test('links are copied with a tree, and phones only when the admin allows it', async () => {
  for (const on of [false, true]) { const w = big(on ? ['cloning', 'clonePhones'] : ['cloning']), n = fresh(); ok(w.call(A, 'change', edit(5, contact, {}))); assert.equal(ok(w.call(M, 'tree')).clonePhones, on || undefined); await clone(w, n); assert.deepEqual([person(n, 5).nickname, person(n, 5).phones, person(n, 5).links], ['أبو عمر', on ? tidyPhones : '', tidyLinks]); }
  const n = fresh(), d = n.tabs.get('People').d; for (const r of d) r.length = 15; const w = big(['cloning']); ok(w.call(A, 'change', edit(5, contact, {}))); await clone(w, n); assert.equal(d[0][18], 'links'); assert.equal(person(n, 5).links, tidyLinks); assert.equal(big([]).call(M, 'tree').data.clonePhones, undefined);
});
test('the original says who copied what, and that cannot be undone', async () => {
  const w = big(); await clone(w, fresh()); await clone(w, fresh(), '5'); const h = ok(w.call(A, 'history')); assert.deepEqual(h.map(x => [x.what, x.by, x.fixed, x.rows.length]), [['copy 5', 'member@example.test', true, 0], ['copy', 'member@example.test', true, 0]]);
  for (const change of ['1', '2']) assert.equal(error(w.call(A, 'undo', { change })), 'not_waiting'); ok(w.call(A, 'change', edit(5, { work: 'x' }, { work: '' }))); ok(w.call(A, 'undo', { change: '3' }));
});
test('a branch: the person, all descendants, everyone they married, and the fathers above', async () => {
  const of = async id => { const n = fresh(); await clone(big(), n, id); createFamily(ok(n.call(A, 'tree'))); return n; };
  const three = await of('3'); assert.equal(ids(three), '1,3,5,6,7,10,11,12'); assert.equal(person(three, 3).father, '1'); assert.equal(person(three, 3).mother, ''); assert.deepEqual([person(three, 10).father, person(three, 10).mother], ['', '']); assert.deepEqual([person(three, 11).father, person(three, 11).mother], ['5', '10']); assert.deepEqual(three.rows('Marriages').map(m => [m.husband, m.wife, m.from]), [['3', '12', '1950']]);
  const four = await of('4'); assert.equal(ids(four), '1,4,5,8,9,10,11'); assert.deepEqual([person(four, 5).father, person(four, 5).mother], ['', '']); assert.equal(person(four, 10).father, '8'); assert.equal(four.rows('Marriages').length, 0); assert.equal(four.rows('Settings').find(s => s.key === 'root').value, '1');
  const nine = await of('9'); assert.equal(ids(nine), '8,9'); assert.deepEqual(nine.rows('Settings').filter(s => /^(root|family)$/.test(s.key)).map(s => s.value), ['الآخر', '8']); // his line of fathers is the other family's
  assert.equal(ids(await of('7')), '1,3,7'); const lone = await of('12'); assert.equal(ids(lone), '3,12'); await refused(clone(big(), fresh(), '99'), 'no_such_person');
});
test('a copy goes into a new tree only', async () => {
  for (const spoil of [n => n.add('People', { id: 2, name: 'x' }), n => n.add('Marriages', { id: 1, husband: 1, wife: 1 }), n => n.add('Suggestions', { id: 1, status: 'waiting', op: '{}' })]) { const w = big(), n = fresh(); spoil(n); const was = JSON.stringify(n.rows('People')); await refused(clone(w, n), 'clone_used'); assert.equal(JSON.stringify(n.rows('People')), was); assert.equal(w.rows('History').length, 0); assert.equal(error(n.call(A, 'paste', { from: OLD, people: [], marriages: [] })), 'clone_used'); }
  const n = fresh(); await clone(big(), n); await refused(clone(big(), n), 'clone_used'); assert.equal(error(n.call(A, 'pastePhotos', { photos: [], done: true })), 'clone_used');
});
test('a copy that stops goes on where it was, without anyone twice', async () => {
  const w = big(), n = fresh(); for (let i = 20; i < 65; i++) { w.add('People', { id: i, name: `ا${i}`, gender: 'm', father: 3, photo: `00000000-0000-0000-0000-0000000000${i}` }); w.add('Photos', { id: `00000000-0000-0000-0000-0000000000${i}`, person: i, picture: jpeg(i) }); }
  let asked = 0; const stop = { target: async (a, m) => { if (a === 'pastePhotos' && ++asked === 2) throw Object.assign(new Error(), { code: 'offline' }); return answer(n.call(A, a, m)); } };
  await refused(clone(w, n, '', stop), 'offline'); assert.equal(n.rows('Photos').length, 20); assert.deepEqual([ok(n.call(A, 'cloned')).state, ok(n.call(A, 'cloned')).photos.length], ['photos', 25]); await refused(clone(w, n, '', { from: 'ANOTHER_TREE-1' }), 'clone_used');
  const lost = n.rows('People').find(p => p.photo && !n.rows('Photos').some(x => x.id === p.photo)); assert.equal(error(n.call(A, 'photo', { photo: lost.photo })), 'no_photo'); w.tabs.get('Photos').d.splice(45, 1);
  assert.deepEqual(await clone(w, n), { people: 58, photos: 24, missing: 1 }); assert.equal(n.rows('Photos').length, 44); assert.equal(n.rows('People').length, 58); assert.equal(n.rows('People').filter(p => p.photo).length, 44); assert.equal(w.rows('History').length, 1); assert.deepEqual(n.rows('Photos').map(p => p.picture), n.rows('Photos').map(p => jpeg(p.person)));
  const c = fresh(); let open = true; await refused(clone(w, c, '', { going: () => open, tell() { open = false; } }), 'closed'); assert.equal(c.rows('People').length, 58); assert.equal(c.rows('Photos').length, 0);
});
test('photos stay behind when the admin says so, also halfway', async () => {
  const w = big(['cloning']), n = fresh(); ok(w.call(A, 'change', photo(5, jpeg(1)))); assert.deepEqual(await clone(w, n), { people: 13, photos: 0, missing: 0 }); assert.equal(person(n, 5).photo, '');
  w.set('clonePhotos', 'yes'); const c = fresh(); assert.deepEqual(await clone(w, c, '', { tell() { w.set('clonePhotos', 'no'); } }), { people: 13, photos: 0, missing: 1 }); assert.equal(person(c, 5).photo, '');
  w.set('clonePhotos', 'yes'); ok(w.call(M, 'suggest', photo(4, jpeg(2)))); const waiting = w.rows('Photos')[1].id, mine = person(w, 5).photo; assert.deepEqual(ok(w.call(M, 'copyPhotos', { photos: [waiting, 'x', '', mine] })).map(x => x.id), [mine]); assert.deepEqual(ok(w.call(M, 'copyPhotos', { photos: 'x' })), []);
});
test('everyone copied keeps where they first came from, through a second copy too', async () => {
  const w = big(), n = fresh(), c = fresh(); await clone(w, n); const one = w.rows('Settings').find(s => s.key === 'identity').value; assert.deepEqual(n.rows('Origins').map(o => o.origin), w.rows('People').map(p => `${one}:${p.id}`));
  n.set('cloning', 'yes'); n.add('Members', { email: 'member@example.test', role: 'member' }); ok(n.call(A, 'change', add('child', 5, { name: 'آدم', gender: 'm' }))); await clone(n, c); const two = n.rows('Settings').find(s => s.key === 'identity').value; assert.notEqual(one, two);
  const o = Object.fromEntries(c.rows('Origins').map(r => [r.id, r.origin])); assert.equal(o['5'], `${one}:5`); assert.equal(o['14'], `${two}:14`); await clone(w, fresh()); assert.equal(w.rows('Settings').filter(s => s.key === 'identity').length, 1);
});
test('what a stranger\'s script sends is checked before anything is written', () => {
  const good = () => ({ from: OLD, root: '1', family: 'x', people: [{ id: '1', name: 'سالم', gender: 'm', origin: '00000000-0000-0000-0000-000000000000:1' }], marriages: [] });
  const bad = (spoil, why = 'bad_clone') => { const n = fresh(), was = JSON.stringify([...n.tabs.values()].map(s => s.d)), x = good(); spoil(x); assert.equal(error(n.call(A, 'paste', x)), why); assert.equal(JSON.stringify([...n.tabs.values()].map(s => s.d)), was); };
  for (const s of [x => { x.from = '../x'; }, x => { x.people = 'x'; }, x => { x.marriages = null; }, x => { x.people.push(null); }, x => { x.people[0].id = 'a b'; }, x => { x.people[0].name = 'x'.repeat(201); }, x => { x.people[0].photo = 'https://evil.test/a'; }, x => { x.people[0].origin = 'x'; }]) bad(s);
  bad(x => { x.root = '9'; }, 'is_root'); bad(x => { x.people[0].father = '5'; }, 'no_such_father'); bad(x => { x.people.push(x.people[0]); }, 'duplicate_id'); bad(x => { x.people = []; }, 'is_root');
  const n = fresh(), x = good(); x.people[0].bio = '=IMPORTXML("x")'; x.people[0].photo = '00000000-0000-0000-0000-000000000001'; ok(n.call(A, 'paste', x)); assert.equal(person(n, 1).bio, '=IMPORTXML("x")');
  assert.equal(error(n.call(A, 'pastePhotos', { photos: [{ id: x.people[0].photo, picture: 'https://evil.test/a' }] })), 'bad_photo'); const m = fresh(); ok(m.call(A, 'paste', x)); ok(m.call(A, 'pastePhotos', { photos: [{ id: x.people[0].photo, picture: jpeg(1), small: 'https://evil.test/a' }] })); assert.equal(m.rows('Photos')[0].small, ''); assert.equal(ok(n.call(A, 'pastePhotos', { photos: [{ id: 'other', picture: jpeg(1) }, null] })).photos.length, 1); assert.equal(n.rows('Photos').length, 0);
});
test('more people than a new tab has rows, and trees from before cloning', async () => {
  const w = big(), n = fresh(); for (let i = 20; i < 1300; i++) w.add('People', { id: i, name: 'ا', gender: 'm', father: 3 }); for (const x of [w, n]) x.tabs.delete('Origins'); assert.equal((await clone(w, n)).people, 1293); assert.equal(n.rows('Origins').length, 1293); ok(n.call(A, 'change', add('child', 5, { name: 'آدم', gender: 'm' }))); assert.equal(n.rows('People').length, 1294);
  const o = fresh(); for (let i = 1; i < 1000; i++) o.add('History', { change: 1, tab: 'People', key: 1, what: 'edit' }); ok(o.call(A, 'change', edit(1, { work: 'x' }, { work: '' }))); assert.equal(o.rows('History').length, 1000);
});

/* ---------- members and history ---------- */
test('an admin invites and changes roles; the last admin stays', () => {
  const w = world(); ok(w.call(A, 'member', { email: ' Stranger@Example.test', role: 'member' })); ok(w.call(S, 'tree')); assert.equal(error(w.call(A, 'member', { email: 'nonsense', role: 'member' })), 'bad_email');
  assert.equal(error(w.call(A, 'member', { email: 'admin@example.test', role: 'member' })), 'last_admin'); assert.equal(error(w.call(A, 'member', { email: 'admin@example.test', role: '' })), 'last_admin');
});
test('every kind of change can be undone, and the undo too', () => {
  const w = world(), all = () => JSON.stringify(['People', 'Marriages', 'Members', 'Settings'].map(t => w.rows(t).sort((a, b) => JSON.stringify(a) < JSON.stringify(b) ? -1 : 1))), start = all(); let n = 0;
  for (const [a, b] of [['change', edit(5, { name: 'يونس' }, { name: 'أحمد' })], ['change', add('spouse', 5, { name: 'ريم', gender: 'f' })], ['change', add('parent', 1, { name: 'حسن', gender: 'm' })], ['change', { op: { kind: 'delete', person: 5 } }], ['member', { email: 'new@example.test', role: 'member' }]]) {
    ok(w.call(A, a, b)); const after = all(); assert.notEqual(after, start); ok(w.call(A, 'undo', { change: ++n })); assert.equal(all(), start); assert.equal(error(w.call(A, 'undo', { change: n })), 'not_waiting');
    ok(w.call(A, 'undo', { change: ++n })); assert.equal(all(), after); ok(w.call(A, 'undo', { change: ++n })); assert.equal(all(), start); n++; // the last undo is a change too
  }
});
test('an undo that would lose newer work is refused', () => {
  const w = world(); ok(w.call(A, 'change', edit(5, { name: 'يونس' }, { name: 'أحمد' }))); ok(w.call(A, 'change', edit(5, { name: 'أنس' }, { name: 'يونس' }))); assert.equal(error(w.call(A, 'undo', { change: '1' })), 'changed_meanwhile');
  ok(w.call(A, 'change', add('child', 5, { name: 'آدم', gender: 'm' }))); ok(w.call(A, 'change', add('child', 6, { name: 'كرم', gender: 'm' }))); assert.equal(error(w.call(A, 'undo', { change: '3' })), 'no_such_father');
});
test('the history says what stands in the way of an undo, and only then', () => {
  const w = world(), died = (to, was) => ok(w.call(A, 'change', edit(5, { died: to }, { died: was }))), newer = () => ok(w.call(A, 'history')).map(h => h.newer).reverse(), undo = n => w.call(A, 'undo', { change: n });
  died('1970', ''); died('1971', '1970'); assert.deepEqual(newer(), ['2', undefined]); ok(w.call(A, 'change', edit(4, { work: 'x' }, {}))); assert.deepEqual(newer(), ['2', undefined, undefined]);
  died('1970', '1971'); assert.deepEqual(newer(), [undefined, '4', undefined, undefined]); // back to what change 1 saved
  died('1972', '1970'); assert.deepEqual(newer(), ['5', '5', undefined, '5', undefined]); assert.equal(error(undo('1')), 'changed_meanwhile'); ok(undo('5')); assert.deepEqual(newer(), [undefined, '4', undefined, undefined, undefined, undefined]); ok(undo('1'));
  const c = world(), cut = n => ok(c.call(A, 'undo', { change: n })); for (const [x, y] of [['1970', ''], ['1971', '1970']]) ok(c.call(A, 'change', edit(5, { died: x }, { died: y }))); cut('2'); cut('1'); assert.equal(ok(c.call(A, 'history')).find(h => h.change === '3').newer, '4'); // 4 undid something older than 3
  const b = world(); ok(b.call(A, 'change', add('spouse', 5, { name: 'ريم', gender: 'f' }))); ok(b.call(A, 'change', edit(6, { work: 'x' }, {}))); assert.equal(ok(b.call(A, 'history'))[1].newer, '2'); // two rows, one of them changed
  const d = b.tabs.get('People').d; d.find(r => r[0] === '6')[d[0].indexOf('work')] = 'y'; assert.equal(ok(b.call(A, 'history'))[0].newer, 'sheet');
});
test('undoing what the history names always leads back to the change, in any order', () => {
  let seed = 7; const some = n => (seed = seed * 48271 % 2147483647) % n;
  for (let round = 0; round < 6; round++) {
    const w = world(), list = () => ok(w.call(A, 'history')), undo = n => ok(w.call(A, 'undo', { change: n }));
    for (let i = 0; i < 9; i++) { const can = list().filter(h => !h.undone && !h.newer), was = person(w, 5).died; if (can.length && some(5) < 2) undo(can[some(can.length)].change); else ok(w.call(A, 'change', edit(5, { died: String((Number(was) || 1970) + 1 + some(3)) }, { died: was }))); }
    const first = list().filter(h => !h.undone).pop(); let steps = 0;
    for (let h; (h = list().find(x => x.change === first.change)).newer;) { assert.ok(++steps < 12, 'goes round in circles'); undo(h.newer); }
    undo(first.change);
  }
});
test('only an admin is told the script\'s version', () => { const w = world(); assert.ok(w.call(A, 'tree').script > 1); assert.equal('script' in w.call(M, 'tree'), false); });
test('the history says who, when and the old value', () => { const w = world(); ok(w.call(A, 'change', edit(5, { name: 'يونس' }, { name: 'أحمد' }))); const [h] = ok(w.call(A, 'history')); assert.equal(h.by, 'admin@example.test'); assert.ok(Date.parse(h.when)); assert.equal(h.rows[0].before.name, 'أحمد'); });
test('the number of someone deleted is not used again', () => { const w = world(); ok(w.call(A, 'change', { op: { kind: 'delete', person: 5 } })); ok(w.call(A, 'change', add('child', 3, { name: 'آدم', gender: 'm' }))); assert.equal(person(w, 5), undefined); assert.equal(person(w, 6).name, 'آدم'); });

/* ---------- the sheet itself ---------- */
test('setup makes a tree the site can draw, and never touches a used sheet', () => {
  const w = make({ code }), t = ok(w.call(A, 'tree')); assert.equal(createFamily(t).root.name, 'سالم'); assert.equal(t.title, 'شجرة عائلة التجريبي'); assert.match(w.said.at(-1), /^رابط شجرتك\n.*<a [^>]*href="https:\/\/abdallahelyaddak\.github\.io\/family-trees\/#tree=REHEARSAL_TREE-1">/);
  const before = JSON.stringify([...w.tabs.values()].map(s => s.d)); w.answers.push('x', 'y'); w.ctx.setup(); assert.equal(JSON.stringify([...w.tabs.values()].map(s => s.d)), before);
});
test('the start page begins with making a copy, can be renewed, and never covers anything else', () => {
  const w = make({ code, setup: false }), first = () => [...w.tabs.values()][0]; w.ctx.makeStartPage(); const page = first().d.map(r => r[0]);
  assert.match(page[1], /^١\. .*Make a copy/); assert.match(page[2], /^٢\. .*«١\. تجهيز الشجرة»/); page.slice(1, 10).forEach((l, i) => assert.ok(l.startsWith('١٢٣٤٥٦٧٨٩'[i] + '. '), l));
  first().d.push(['old line']); w.ctx.makeStartPage(); assert.deepEqual(first().d.map(r => r[0]), page);
  const other = make({ code, setup: false }); [...other.tabs.values()][0].d.push(['mine']); assert.throws(() => other.ctx.makeStartPage(), /not empty/); assert.deepEqual([...other.tabs.values()][0].d, [['mine']]);
});
test('after setup the admin is back on the start page, where the next step is', () => {
  const w = make({ code, setup: false }); w.ctx.makeStartPage(); w.ctx.setup(); assert.equal(w.rows('People').length, 1); assert.equal(w.active(), 'ابدأ هنا');
});
test('a wrong address is not accepted', () => { const w = make({ code }); w.answers.push('https://evil.test/macros/s/x/exec'); w.ctx.connect(); assert.match(w.rows('Settings').find(s => s.key === 'address').value, /REHEARSAL/); });
test('errors say nothing about the inside, and the lock is released', () => {
  const w = world(); assert.deepEqual(w.post('not json'), { ok: false, error: 'failed' }); assert.equal(w.log.length, 1); assert.equal(error(w.call(A, 'constructor')), 'unknown_action');
  w.call(A, 'change', edit(99, { name: 'x' })); assert.equal(w.locks(), 0);
});

/* ---------- merging ---------- */
/** The site's own steps between two stand-ins. same: pairs the admin confirmed, [[other, mine]]. */
const merged = async (mine, other, { same = [], off = [], on = [], ...more } = {}) => {
  const a = ok(mine.call(A, 'whole')), b = ok(other.call(A, 'whole')), pairs = samePeople(a, b); for (const [o, m] of same) pairs.set(o, m);
  const plan = proposals(a, b, pairs), choice = chosen(a, b, pairs, plan, { off: new Set(off), on: new Set(on), matched: same });
  if (choice.count) choice.r = await sendMerge({ choice, title: b.title, source: async (x, m) => answer(other.call(A, x, m)), target: async (x, m) => answer(mine.call(A, x, m)), tell() {}, going: () => true, ...more }); return { plan, ...choice };
};
const two = async () => { const w = big(), n = fresh(); await clone(w, n); return [w, n]; };
const tabs = (w, ...names) => JSON.stringify(names.map(n => w.rows(n))), kept = w => tabs(w, 'People', 'Marriages', 'Origins', 'Settings');
test('a merge brings the new people, what was missing and what was chosen, as one change that one undo takes back', async () => {
  const [w, n] = await two(); ok(w.call(A, 'change', add('child', 3, { name: 'لمى', gender: 'f' }))); // number 14 here is someone else than number 14 there
  ok(n.call(A, 'change', add('child', 5, { name: 'آدم', gender: 'm', ...contact }, { other: 10 }))); ok(n.call(A, 'change', edit(5, { work: 'طبيب', born: '1950' }, {}))); ok(n.call(A, 'change', withSmall(7, 7))); ok(n.call(A, 'change', edit(9, { name: 'زياد' }, { name: 'زيد' })));
  ok(w.call(A, 'whole')); w.tabs.get('Origins').d.length = 1; const before = kept(w), source = tabs(n, 'People', 'Marriages', 'Photos', 'History'), { plan, r } = await merged(w, n);
  assert.deepEqual([plan.people.length, plan.details.map(x => `${x.of} ${x.key}`).sort(), plan.differences.map(x => `${x.of} ${x.key}`)], [1, ['5 born', '5 work', '7 photo'], ['9 name']]);
  const p = person(w, 15); assert.deepEqual([p.name, p.father, p.mother, p.phones, p.links], ['آدم', '5', '10', tidyPhones, tidyLinks]); assert.equal(person(w, 5).work, 'طبيب'); assert.equal(person(w, 9).name, 'زيد'); assert.equal(person(w, 14).name, 'لمى'); assert.equal(r.tree.people.length, 15); createFamily(r.tree);
  const photoId = person(w, 7).photo; assert.equal(ok(w.call(M, 'photo', { photo: photoId })).picture, jpeg(7)); assert.deepEqual(w.rows('Photos').map(x => [x.id, x.person, x.small]), [[photoId, '7', jpeg('s7', 300)]]); assert.equal(tabs(n, 'People', 'Marriages', 'Photos', 'History'), source);
  const h = ok(w.call(A, 'history'))[0]; assert.deepEqual([h.what, h.newer], ['merge شجرة عائلة المؤقت', undefined]); assert.equal((await merged(w, n)).count, 0);
  ok(w.call(A, 'undo', { change: h.change })); assert.equal(kept(w), before); assert.equal((await merged(w, n, { on: ['person 9 name'], off: ['14', 'person 5 work'] })).count, 3); assert.deepEqual([person(w, 9).name, person(w, 5).work, person(w, 5).born, w.rows('People').length], ['زياد', '', '1950', 14]);
});
test('a merge undone after something it added was changed again is refused', async () => {
  const [w, n] = await two(); ok(n.call(A, 'change', add('child', 5, { name: 'آدم', gender: 'm' }))); await merged(w, n); ok(w.call(A, 'change', edit(14, { work: 'x' }, {}))); const was = kept(w);
  assert.equal(error(w.call(A, 'undo', { change: ok(w.call(A, 'history'))[1].change })), 'changed_meanwhile'); assert.equal(kept(w), was);
});
test('marriages are merged, and a father above the first ancestor becomes the first', async () => {
  const [w, n] = await two(); ok(n.call(A, 'change', add('spouse', 7, { name: 'حسن', gender: 'm' }, { from: '1990' }))); ok(n.call(A, 'change', { op: { kind: 'marriage', marriage: '2', changes: { to: '1960', note: 'x' }, before: {} } })); ok(n.call(A, 'change', { op: { kind: 'marriage', husband: '8', wife: '4', changes: { from: '1940' }, before: {} } }));
  ok(n.call(A, 'change', add('parent', 1, { name: 'عيسى', gender: 'm' }))); ok(n.call(A, 'change', add('parent', 15, { name: 'موسى', gender: 'm' }))); const was = kept(w); ok(w.call(A, 'whole')); await merged(w, n);
  const m = w.rows('Marriages').map(x => [x.husband, x.wife, x.from, x.to, x.note]); assert.deepEqual(m.slice(1), [['3', '12', '1950', '1960', 'x'], ['8', '4', '1940', '', ''], ['14', '7', '1990', '', '']].sort((a, b) => m.findIndex(x => x[0] === a[0]) - m.findIndex(x => x[0] === b[0])));
  const root = ok(w.call(A, 'tree')).root; assert.equal(person(w, root).name, 'موسى'); assert.equal(person(w, person(w, 1).father).father, root); ok(w.call(A, 'undo', { change: ok(w.call(A, 'history'))[0].change })); assert.equal(w.rows('Settings').find(s => s.key === 'root').value, '1'); assert.equal(w.rows('People').length, JSON.parse(was)[0].length);
});
test('two trees made apart are joined by the people who were confirmed, and know each other afterwards', async () => {
  const w = world(), n = world(); ok(n.call(A, 'change', add('child', 5, { name: 'آدم', gender: 'm' }))); ok(n.call(A, 'change', edit(5, { place: 'القاهرة' }, {}))); assert.equal((await merged(w, n)).count, 0);
  const same = [['1', '1'], ['2', '2'], ['3', '3'], ['4', '4'], ['5', '5']], r = await merged(w, n, { same }); assert.equal(r.send.add.length, 1); assert.equal(w.rows('People').length, 6); assert.equal(person(w, 5).place, 'القاهرة');
  assert.equal(samePeople(ok(w.call(A, 'whole')), ok(n.call(A, 'whole'))).size, 6); const c = fresh(); w.set('cloning', 'yes'); await clone(w, c); assert.equal(samePeople(ok(c.call(A, 'whole')), ok(n.call(A, 'whole'))).size, 6); // also through a copy
  ok(w.call(A, 'undo', { change: '1' })); assert.equal(samePeople(ok(w.call(A, 'whole')), ok(n.call(A, 'whole'))).size, 0); // a wrong pair is undone too
});
test('what a merge brings is checked like anything typed here, and a refusal writes nothing', () => {
  const w = world(), id = '00000000-0000-0000-0000-000000000000', full = { add: [], edits: [], couples: [], marriages: [], origins: [] }, one = (more = {}, facts = {}) => ({ key: 'new:7', father: '5', mother: '', facts: { name: 'x', gender: 'm', ...facts }, origin: `${id}:7`, ...more });
  ok(w.call(A, 'whole')); ok(w.call(A, 'mergePhotos', { photos: [] })); const was = kept(w), no = (more, code, person_) => { const r = w.call(A, 'merge', { ...full, ...more }); assert.equal(r.error, code, JSON.stringify(more)); if (person_) assert.equal(r.person, person_); assert.equal(kept(w), was); assert.equal(w.rows('History').length, 0); };
  for (const k of Object.keys(full)) no({ add: [one()], [k]: undefined }, 'bad_merge'); no({}, 'nothing_to_change'); no({ origins: [{ id: '5', origin: `${id}:5` }] }, 'nothing_to_change');
  no({ add: [one({ key: '7' })] }, 'bad_merge'); no({ add: [one(), one()] }, 'bad_merge'); no({ add: [null] }, 'bad_merge'); no({ add: [one({ father: 'new:9' })] }, 'bad_merge'); no({ add: [one({ father: '99' })] }, 'no_such_person'); no({ add: [one({ origin: 'x' })] }, 'bad_merge', 'new:7'); no({ add: [one()], origins: [{ id: '5', origin: 'x' }] }, 'bad_merge'); no({ add: [one()], origins: [{ id: '99', origin: `${id}:5` }] }, 'no_such_person');
  no({ add: [one({}, { phones: 'x' })] }, 'bad_phone', 'new:7'); no({ add: [one({}, { name: '' })] }, 'name_needed', 'new:7'); no({ add: [one({}, { born: '3000' })] }, 'year_in_future', 'new:7'); no({ add: [one({}, { photo: id })] }, 'no_photo', 'new:7'); no({ add: [one({ father: '4' })] }, 'no_such_father', 'new:7'); no({ add: [one({ father: 'new:7' })] }, 'parent_loop', 'new:7');
  const e = (changes, before = {}) => ({ id: '5', changes, before }); no({ edits: [e({ name: 'y' }, { name: 'old' })] }, 'changed_meanwhile', '5'); no({ edits: [e({ work: 'y' }), e({ place: 'y' })] }, 'bad_merge'); no({ edits: [{ ...e({ work: 'y' }), id: '99' }] }, 'no_such_person'); no({ edits: [e({ photo: id })] }, 'no_photo', '5'); no({ edits: [e({ links: 'x' })] }, 'bad_link', '5');
  no({ couples: [{ husband: '1', wife: '2', facts: {} }] }, 'already_married'); no({ couples: [{ husband: '3', wife: '' }] }, 'bad_merge'); no({ couples: [{ husband: '3', wife: '5' }] }, 'bad_marriage'); no({ marriages: [{ id: '9', changes: { from: '1950' } }] }, 'no_such_marriage'); const m = { id: '1', changes: { from: '1950' }, before: {} }; no({ marriages: [m, m] }, 'bad_merge'); no({ marriages: [{ ...m, before: { from: '1' } }] }, 'changed_meanwhile', '1');
  ok(w.call(A, 'merge', { ...full, add: [one({}, { bio: '=1+1', id: '1' })], couples: [{ husband: 'new:7', wife: '4', facts: {} }, { husband: 'new:7', wife: '4', facts: {} }] })); assert.equal(person(w, 6).bio, '=1+1'); assert.equal(w.rows('Marriages').length, 2);
});
test('pictures of a merge that never came do not stay, and one in use always does', async () => {
  const w = world(), at = n => `00000000-0000-0000-0000-0000000000${n}`, bring = (...ns) => w.call(A, 'mergePhotos', { photos: ns.map(n => ({ id: at(n), picture: jpeg(n), small: 'x' })) }), here = () => w.rows('Photos').map(p => p.id); ok(w.call(A, 'change', photo(5, jpeg(1)))); const own = person(w, 5).photo;
  ok(bring(10, 11, 12)); ok(bring(11)); assert.deepEqual(here(), [own, at(10), at(11), at(12)]); assert.equal(w.rows('Photos')[1].small, ''); assert.equal(error(w.call(M, 'photo', { photo: at(10) })), 'no_photo'); w.tabs.get('People').d.find(r => r[0] === '4')[15] = at(10);
  assert.deepEqual(ok(w.call(A, 'mergePhotos', { want: [at(12), at(13)] })), { need: [at(13)] }); assert.deepEqual(here(), [own, at(10), at(12)]);
  assert.equal(error(w.call(A, 'mergePhotos', { photos: [{ id: 'x', picture: jpeg(1) }] })), 'bad_photo'); assert.equal(error(w.call(A, 'mergePhotos', { photos: [{ id: at(14), picture: 'x' }] })), 'bad_photo'); assert.equal(here().length, 3);
});
test('a replaced picture stays through the clearing of a merge, so an undo can bring it back', () => {
  const w = world(); ok(w.call(A, 'change', photo(5, jpeg(1)))); const old = person(w, 5).photo; ok(w.call(A, 'change', { op: { kind: 'edit', person: '5', changes: { photo: jpeg(2) }, before: { photo: old } } })); ok(w.call(A, 'mergePhotos', { want: [] }));
  assert.equal(w.rows('Photos').length, 2); ok(w.call(A, 'undo', { change: '2' })); assert.equal(ok(w.call(M, 'photo', { photo: person(w, 5).photo })).picture, jpeg(1));
});
test('rows apart from each other are deleted, and the ones between them stay', () => {
  const w = world(); for (const id of [6, 7]) w.add('People', { id, name: 'x', gender: 'f' }); for (const [id, husband, wife] of [[2, 5, 6], [3, 3, 7], [4, 1, 6]]) w.add('Marriages', { id, husband, wife });
  ok(w.call(A, 'change', { op: { kind: 'delete', person: '6' } })); assert.deepEqual(w.rows('Marriages').map(m => m.id), ['1', '3']); assert.deepEqual(w.rows('People').map(m => m.id), ['1', '2', '3', '4', '5', '7']);
});
test('a picture that the other tree lost is left out, and closing the window stops before anything changes', async () => {
  const [w, n] = await two(); ok(n.call(A, 'change', withSmall(7, 7))); ok(n.call(A, 'change', edit(5, { work: 'x' }, {}))); const was = kept(w); await refused(merged(w, n, { going: () => false }), 'closed'); assert.equal(JSON.parse(kept(w))[0].length, JSON.parse(was)[0].length); assert.equal(person(w, 5).work, '');
  n.tabs.get('Photos').d.length = 1; const { r } = await merged(w, n); assert.equal(r.missing, 1); assert.equal(person(w, 7).photo, ''); assert.equal(person(w, 5).work, 'x');
});
test('a merge of a thousand people writes in a few blocks, and its undo too', async () => {
  const [w, n] = await two(); for (let i = 20; i < 1300; i++) n.add('People', { id: i, name: 'ا', gender: 'm', father: 3 }); ok(w.call(A, 'whole')); const was = w.rows('People'); let calls = 0;
  for (const s of w.tabs.values()) { const g = s.getRange; s.getRange = (...a) => { calls++; return g(...a); }; const d = s.deleteRows; s.deleteRows = (...a) => { calls++; return d(...a); }; }
  assert.equal((await merged(w, n)).r.tree.people.length, 1293); assert.ok(calls < 60, `${calls} calls`); calls = 0; ok(w.call(A, 'undo', { change: ok(w.call(A, 'history'))[0].change })); assert.deepEqual(w.rows('People'), was); assert.equal(w.rows('Origins').length, 0); assert.ok(calls < 60, `${calls} calls`);
});
