import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { groupsOf } from '../site/js/olive.js';
import { createFamily, drawnName } from '../site/js/model.js';

const P = (id, name, gender, father, mother, more) => ({ id, name, gender, father, mother, ...more });
/* 1 married 2 and then 3. 4 and 5 are 2's; 6 is 3's. 7 (son of 4) and 8 (daughter of 5) are cousins, and have 9. */
const data = more => ({ title: 't', family: 'ف', root: 1, marriages: [{ husband: 1, wife: 2 }, { husband: 1, wife: 3 }], people: [
  P(1, 'سالم', 'm'), P(2, 'ليلى', 'f'), P(3, 'مريم', 'f'), P(4, 'عمر', 'm', 1, 2), P(5, 'هدى', 'f', 1, 2), P(6, 'يوسف', 'm', 1, 3),
  P(7, 'أحمد', 'm', 4), P(8, 'ندى', 'f', '', 5), P(9, 'آدم', 'm', 7, 8)], ...more });
const ids = a => a.map(p => p.id).join();
const code = d => { try { createFamily(d); return 'accepted'; } catch (e) { return e.code; } };

test('a child of cousins is drawn once, under the father', () => {
  const f = createFamily(data());
  assert.equal(f.node(9).p, '7'); assert.equal(f.node(8).k.length, 0);
  assert.equal(f.node(1).size, 7); assert.equal(f.nodes.size, 7);
});
test('both parents know the child of cousins', () => {
  const f = createFamily(data());
  assert.equal(ids(f.children(7)), '9'); assert.equal(ids(f.children(8)), '9');
});
test('someone who married in has no place in the tree, but is a person', () => {
  const f = createFamily(data()); assert.equal(f.node(2), undefined); assert.equal(f.get(2).name, 'ليلى');
});
test('each marriage holds its own children, in order', () => {
  assert.deepEqual(createFamily(data()).families(1).map(m => [m.spouse.id, ids(m.children)]), [['2', '4,5'], ['3', '6']]);
});
test('a wife sees her own marriage only', () => {
  assert.deepEqual(createFamily(data()).families(3).map(m => [m.spouse.id, ids(m.children)]), [['1', '6']]);
});
test('a couple known only from a child counts as married', () => {
  assert.deepEqual(createFamily(data()).families(8).map(m => [m.spouse.id, ids(m.children)]), [['7', '9']]);
});
test('children with no known other parent are kept', () => {
  assert.deepEqual(createFamily(data()).families(4).map(m => [m.spouse, ids(m.children)]), [[null, '7']]);
});
test('full and half brothers and sisters are told apart', () => {
  const s = createFamily(data()).siblings(4); assert.equal(ids(s.full), '5'); assert.equal(ids(s.half), '6');
});
test('the line through a woman is marked, below her only', () => {
  const f = createFamily(data()); assert.deepEqual([5, 8, 7, 9].map(i => f.node(i).o), [0, 1, 0, 0]);
});
test('the line of fathers', () => assert.equal(ids(createFamily(data()).fathers(9)), '9,7,4,1'));
test('search by name, by name and fathers, with "ibn", and by Arabic number', () => {
  const f = createFamily(data());
  assert.equal(ids(f.search('احمد')), '7'); assert.equal(ids(f.search('آدم بن أحمد بن عمر')), '9');
  assert.equal(ids(f.search('ادم عمر')), ''); assert.equal(ids(f.search('٩')), '9'); assert.equal(ids(f.search(' ')), '');
});
test('the graphs show real names, nicknames, or what each profile says', () => {
  assert.equal(drawnName({ name: 'عمر', nickname: ' أبو خالد ' }), 'أبو خالد'); assert.deepEqual(['real', 'nick', 'own'].map(k => drawnName({ name: 'عمر', nickname: 'أبو خالد' }, k)), ['عمر', 'أبو خالد', 'أبو خالد']); assert.deepEqual(['real', 'nick', 'own'].map(k => drawnName({ name: 'عمر', nickname: 'أبو خالد', drawAs: 'name' }, k)), ['عمر', 'أبو خالد', 'عمر']); assert.equal(drawnName({ name: 'عمر', nickname: 'أبو خالد', drawAs: 'x' }), 'أبو خالد'); assert.equal(drawnName({ name: 'عمر', nickname: ' ' }), 'عمر'); assert.equal(drawnName({ name: 'عمر' }), 'عمر');
});
test('data that cannot be drawn is refused', () => {
  const swap = (id, more) => data({ people: data().people.map(p => p.id === id ? { ...p, ...more } : p) });
  assert.equal(code(swap(1, { father: 9 })), 'parent_loop'); assert.equal(code(swap(4, { father: 4 })), 'parent_loop');
  assert.equal(code(swap(4, { father: 99 })), 'missing_parent'); assert.equal(code(swap(5, { id: 4 })), 'duplicate_id');
  assert.equal(code(data({ root: 99 })), 'missing_root'); assert.equal(code(data({ marriages: [{ husband: 1, wife: 99 }] })), 'missing_spouse');
});
test('the made-up family is complete, and its pictures exist', () => {
  const site = new URL('../site/', import.meta.url), d = JSON.parse(readFileSync(new URL('data/sample.json', site), 'utf8')), f = createFamily(d);
  assert.ok(f.nodes.size > 35);
  assert.ok([...f.people.values()].every(p => p.name && /^[mf]$/.test(p.gender)));
  for (const p of f.people.values()) for (const ph of p.photos || []) assert.ok(existsSync(new URL(ph.src, site)), ph.src);
});
test('the olive tree has a place for everyone someone married, and for children whose mother is not recorded', () => {
  const see = (children, wives) => {
    const f = createFamily({ root: 1, people: [{ id: 1, name: 'سالم', gender: 'm' }, ...[2, 3, 4].map(id => ({ id, name: `زوجة ${id}`, gender: 'f' })), ...children.map((mother, i) => ({ id: 10 + i, name: 'x', gender: 'm', father: 1, mother }))], marriages: wives.map(wife => ({ husband: 1, wife })) });
    const r = groupsOf(f.node(1), f.spouses(1)); return [r.names.join(), r.groups.map(g => `${g.m}:${g.ks.length}`).join()];
  };
  assert.deepEqual(see([2, 2], [2]), ['2', '']); assert.deepEqual(see([], [3]), ['3', '']); assert.deepEqual(see(['', ''], []), ['', '']);
  assert.deepEqual(see([2], [3, 2]), ['2,3', '2:1,3:0']); assert.deepEqual(see([], [3, 4]), ['3,4', '3:0,4:0']);
  assert.deepEqual(see([2, ''], [2]), ['2', '2:1,:1']); assert.deepEqual(see([''], [2]), ['2', '2:0,:1']);
  assert.deepEqual(see([2, '', 3], []), ['2,3', '2:1,3:1,:1']); assert.deepEqual(see([2, ''], [2, 4, 4]), ['2,4', '2:1,4:0,:1']);
});
