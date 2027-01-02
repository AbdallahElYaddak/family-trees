// Comparing two trees, without any page or sheet.
import test from 'node:test';
import assert from 'node:assert/strict';
import { samePeople, mayBeSame, proposals, chosen, withoutPhotos, origins } from '../site/js/merge.js';
import { fits } from '../site/js/contact.js';

const tree = (identity, people, marriages = []) => ({ identity, people, marriages }), P = (id, name, more = {}) => ({ id, name, gender: 'm', ...more });
const plan = (a, b, pairs = samePeople(a, b), pick = {}) => { const p = proposals(a, b, pairs); return { ...p, ...chosen(a, b, pairs, p, pick) }; };
const ids = list => list.map(x => x.id);

test('people are the same when one tree, or a third, gave them to the other', () => {
  assert.deepEqual([...samePeople(tree('a', [P('1', 'x'), P('2', 'y')]), tree('b', [P('8', 'x', { origin: 'a:1' }), P('9', 'y')]))], [['8', '1']]);
  assert.deepEqual([...samePeople(tree('a', [P('1', 'x', { origin: 'c:5' })]), tree('b', [P('8', 'z', { origin: 'd:1 c:5' }), P('9', 'z', { origin: 'c:5' })]))], [['8', '1']]); assert.equal(samePeople(tree('a', [P('1', 'x')]), tree('b', [P('1', 'x')])).size, 0); assert.deepEqual(origins(P('1', 'x', { origin: 'c:5 a:1' }), { identity: 'a' }), ['c:5', 'a:1']);
});
test('people who may be the same are asked about: name and father, never with another father or gender', () => {
  const a = tree('a', [P('1', 'سالم'), P('2', 'أحمد', { father: '1' }), P('3', 'عمر'), P('4', 'احمد', { father: '3' })]), b = tree('b', [P('7', 'سالم'), P('8', 'احمد', { father: '7' })]);
  assert.deepEqual(mayBeSame(a, b, new Map()), [{ other: '8', mine: '2' }]); // the father has no father to compare, so he is asked about after his son
  assert.deepEqual(mayBeSame(a, b, new Map([['7', '1']])), [{ other: '8', mine: '2' }]); assert.deepEqual(mayBeSame(a, b, new Map([['7', '1']]), new Set(['8|2'])), []); assert.deepEqual(mayBeSame(a, tree('b', [P('8', 'أحمد')]), new Map()), []); // a name alone is not enough
  assert.deepEqual(mayBeSame(a, tree('b', [P('7', 'سالم'), P('8', 'أحمد', { father: '7', gender: 'f' })]), new Map([['7', '1']])), []);
  assert.deepEqual(mayBeSame(a, tree('b', [P('7', 'صالح'), P('8', 'أحمد', { father: '7' })]), new Map([['8', '2']])), [{ other: '7', mine: '1' }]); // the fathers of one person, whatever they are called
});
test('blanks are filled, other values are only offered, and one name in two spellings is one name', () => {
  const a = tree('a', [P('1', 'أحمد', { work: 'x', born: '1950', phones: '123 | م' })]), b = tree('b', [P('5', 'احمد', { origin: 'a:1', work: 'y', place: 'z', born: '1950', bornHijri: '1369', died: '2000', unsure: 'yes', phones: '1-2-3\n456 | ع\nغير معروف', links: 'https://x.test/' })]), r = plan(a, b);
  assert.deepEqual(r.details.map(x => x.key).sort(), ['born', 'died', 'links', 'phones', 'place']); assert.deepEqual(r.differences.map(x => x.key), ['work', 'unsure']); assert.deepEqual(r.send.edits, [{ id: '1', changes: { place: 'z', bornHijri: '1369', died: '2000', phones: '123 | م\n456 | ع', links: 'https://x.test/' }, before: { place: '', bornHijri: '', died: '', phones: '123 | م', links: '' } }]);
  assert.equal(plan(a, b, undefined, { on: new Set(['person 1 work']) }).send.edits[0].changes.work, 'y'); assert.equal(plan(a, b, undefined, { off: new Set(['person 1 place']) }).send.edits[0].changes.place, undefined);
  const full = Array.from({ length: 5 }, (_, i) => `100${i}`).join('\n'); assert.equal(plan(tree('a', [P('1', 'x', { phones: full })]), tree('b', [P('5', 'x', { origin: 'a:1', phones: '999' })])).count, 0);
});
test('which name the tree shows comes with a new person, and is only offered for someone who is here', () => {
  const b = tree('b', [P('5', 'x', { origin: 'a:1', drawAs: 'name' }), P('6', 'y', { father: '5', nickname: 'z', drawAs: 'name' })]), r = plan(tree('a', [P('1', 'x')]), b); assert.equal(r.details.length, 0); assert.deepEqual(r.differences.map(x => [x.key, x.changes, x.before]), [['drawAs', { drawAs: 'name' }, { drawAs: '' }]]); assert.equal(r.send.edits.length, 0); assert.equal(r.send.add[0].facts.drawAs, 'name');
  assert.equal(plan(tree('a', [P('1', 'x', { drawAs: 'name' })]), tree('b', [P('5', 'x', { origin: 'a:1' })])).count, 0);
});
test('a date is chosen whole: both calendars from one tree', () => {
  const r = plan(tree('a', [P('1', 'x', { born: '1950' })]), tree('b', [P('5', 'x', { origin: 'a:1', bornHijri: '1380' })])); assert.equal(r.details.length, 0); assert.deepEqual(r.differences[0].changes, { born: '', bornHijri: '1380' });
});
test('new people come under their fathers, and without the father they stay out', () => {
  const a = tree('a', [P('1', 'x')]), b = tree('b', [P('9', 'حفيد', { father: '8', mother: '7' }), P('5', 'x', { origin: 'a:1' }), P('8', 'ابن', { father: '5' }), P('7', 'زوجة', { gender: 'f' }), P('3', 'غريب')], [{ id: '1', husband: '8', wife: '7', from: '1990' }]), r = plan(a, b);
  assert.deepEqual(r.people.map(x => [x.id, x.needs]), [['8', ''], ['9', '8'], ['7', '']]); assert.equal(r.apart, 1); assert.deepEqual(r.send.add.map(x => [x.key, x.father, x.mother]), [['new:8', '1', ''], ['new:9', 'new:8', 'new:7'], ['new:7', '', '']]); assert.deepEqual(r.send.couples, [{ husband: 'new:8', wife: 'new:7', facts: { from: '1990' } }]);
  const no = plan(a, b, undefined, { off: new Set(['8']) }); assert.deepEqual([...no.left], [['9', '8'], ['7', '']]); assert.equal(no.count, 0); const wife = plan(a, b, undefined, { off: new Set(['7']) }); assert.deepEqual(wife.send.add.map(x => x.mother), ['', '']); assert.equal(wife.send.couples.length, 0);
});
test('a new father goes above someone here; where there is one already, he comes only when chosen', () => {
  const b = tree('b', [P('5', 'x', { origin: 'a:1', father: '6' }), P('6', 'أب')]), r = plan(tree('a', [P('1', 'x')]), b); assert.deepEqual(r.people[0].needs, ''); assert.deepEqual(r.send.edits, [{ id: '1', changes: { father: 'new:6' }, before: { father: '' } }]);
  const a = tree('a', [P('1', 'x', { father: '2' }), P('2', 'y')]), keep = plan(a, b); assert.equal(keep.differences[0].key, 'father'); assert.deepEqual([...keep.left], [['6', '']]); assert.equal(keep.count, 0); const take = plan(a, b, undefined, { on: new Set(['person 1 father']) }); assert.deepEqual(take.send.edits[0].changes, { father: 'new:6' }); assert.equal(take.send.add.length, 1);
  assert.equal(plan(a, b, undefined, { on: new Set(['person 1 father']), off: new Set(['6']) }).count, 0);
});
test('a marriage between two people who are here is added or filled', () => {
  const two = [P('1', 'x'), P('2', 'y', { gender: 'f' })], from = [P('5', 'x', { origin: 'a:1' }), P('6', 'y', { gender: 'f', origin: 'a:2' })], w = { id: '9', husband: '5', wife: '6', from: '1950' };
  assert.deepEqual(plan(tree('a', two), tree('b', from, [w])).send.couples, [{ husband: '1', wife: '2', facts: { from: '1950' } }]); const r = plan(tree('a', two, [{ id: '4', husband: '1', wife: '2', note: 'n' }]), tree('b', from, [{ ...w, note: 'm' }])); assert.deepEqual(r.send.marriages, [{ id: '4', changes: { from: '1950' }, before: { from: '' } }]); assert.equal(r.differences[0].key, 'note');
});
test('the same tree twice offers nothing, and lost pictures are taken out', () => {
  const people = [P('1', 'x', { photo: 'p', bio: 'b' }), P('2', 'y', { father: '1' })], a = tree('a', people), b = tree('b', people.map(p => ({ ...p, origin: `a:${p.id}` }))); assert.equal(plan(a, b).count, 0);
  const s = withoutPhotos({ add: [{ facts: { name: 'x', photo: 'p' } }], edits: [{ id: '1', changes: { photo: 'p' } }, { id: '2', changes: { photo: 'q', work: 'w' } }] }, new Set(['p'])); assert.deepEqual(s, { add: [{ facts: { name: 'x' } }], edits: [{ id: '2', changes: { photo: 'q', work: 'w' } }] });
  assert.deepEqual(['٠١٠٠ 123', '12', 'x'].map(v => fits('phones', v)), [true, false, false]); assert.deepEqual(['https://x.test', 'javascript:x'].map(v => fits('links', v)), [true, false]);
});
