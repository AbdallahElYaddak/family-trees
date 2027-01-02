import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { editOp } from '../site/js/editor.js';
import { frame, smallest } from '../site/js/crop.js';
import { treeIn } from '../site/js/clone.js';
import { createFaces } from '../site/js/faces.js';
import { readList, writeList, callLink, whatsappLink, safeLink, siteName, wholeLink } from '../site/js/contact.js';
import { convert, dateIn } from '../site/js/dates.js';
import { claims, goodTree } from '../site/js/session.js';
import { CLIENT_ID } from '../site/js/config.js';
import { t, years } from '../site/js/text.js';
import { signIn, CODE } from './fake-google.js';

test('an edit holds only what changed, and the value it replaces', () => {
  const p = { id: '5', name: 'أحمد', bio: 'سطر\nسطر' };
  assert.deepEqual(editOp(p, { name: ' يونس ', bio: 'سطر\nسطر', born: '', place: 'x' }), { kind: 'edit', person: '5', changes: { name: 'يونس', place: 'x' }, before: { name: 'أحمد', place: '' } });
  assert.equal(editOp(p, { name: 'أحمد', born: '' }), null);
});
test('phones and links are read, written and opened safely', () => {
  const list = readList('+20 100 123 4567 | جوال\n\n0100 1234567'); assert.deepEqual(list, [{ value: '+20 100 123 4567', label: 'جوال' }, { value: '0100 1234567', label: '' }]); assert.equal(writeList([...list, { value: ' ', label: 'x' }]), '+20 100 123 4567 | جوال\n0100 1234567'); assert.equal(writeList([{ value: '1234', label: 'a|b' }]), '1234 | a b'); assert.deepEqual(readList(undefined), []);
  assert.equal(callLink('٠١٠٠ 123-4567'), 'tel:01001234567'); for (const s of ['اسأل أخاه', 'x+123', '']) assert.equal(callLink(s), ''); assert.equal(whatsappLink('+20 (100) 123-4567'), 'https://wa.me/201001234567'); assert.equal(whatsappLink('0020 1001234567'), 'https://wa.me/201001234567'); assert.equal(whatsappLink('0100 1234567'), '');
  for (const s of ['javascript:alert(1)', 'data:text/html,x', 'x', '']) assert.equal(safeLink(s), ''); assert.equal(safeLink('https://x.test/a'), 'https://x.test/a'); assert.equal(siteName('https://www.x.test/a'), 'x.test'); assert.deepEqual(['x.test/a', ' https://x.test ', 'javascript:x', ''].map(wholeLink), ['https://x.test/a', 'https://x.test', 'javascript:x', '']);
});
test('years are counted in words as Arabic does', () => {
  assert.deepEqual([1, 2, 3, 10, 12, 60, 103, 120].map(years), ['سنة', 'سنتين', '3 سنوات', '10 سنوات', '12 سنة', '60 سنة', '103 سنوات', '120 سنة']);
});
test('a date is worked out in the other calendar', () => {
  const both = { 1951: '1370/1371', 1943: '1361–1363', '١٩٥١': '1370/1371', '12/3/1951': '4/6/1370', '1951-03-12': '4/6/1370', '12 مارس 1951': '4/6/1370', '31/2/1951': '1370/1371', '1950 أو 1951': '1369–1371', 'نحو 1900': 'نحو 1317/1318' };
  for (const [g, h] of Object.entries(both)) assert.equal(convert(g, 'g'), h, g);
  const back = { 1370: '1950/1951', 11: '632/633', '4/6/1370': '12/3/1951', '٤ جمادى الآخرة ١٣٧٠': '12/3/1951', '1/1/1370': '13/10/1950', '30/12/1370': '2/10/1951', '31/1/1370': '1950/1951', 'نحو 1370': 'نحو 1950/1951' };
  for (const [h, g] of Object.entries(back)) assert.equal(convert(h, 'h'), g, h);
  for (const s of ['', 'غير معروف', '12/3', '12 مارس', '500', '1370 هـ', undefined]) assert.equal(convert(s, 'g'), '');
});
test('every day of two centuries goes to the other calendar and back', () => {
  for (let d = Date.UTC(1860, 0, 1); d < Date.UTC(2060, 0, 1); d += 864e5 * 13) { const x = new Date(d), g = `${x.getUTCDate()}/${x.getUTCMonth() + 1}/${x.getUTCFullYear()}`; assert.equal(convert(convert(g, 'g'), 'h'), g); }
});
test('the switch shows what was typed when it can, and the original beside what it worked out', () => {
  const see = (c, born, bornHijri) => { const r = dateIn(c, { born, bornHijri }, 'born'); return r && [r.text, r.original]; };
  assert.deepEqual(see('g', '1951'), ['1951 م', '']); assert.deepEqual(see('h', '1951'), ['1370/1371 هـ', '1951 م']); assert.deepEqual(see('g', '', '1370'), ['1950/1951 م', '1370 هـ']); assert.deepEqual(see('h', '', '1370'), ['1370 هـ', '']);
  assert.deepEqual(see('g', '1951', '1370'), ['1951 م', '']); assert.deepEqual(see('h', '1951', '1370'), ['1370 هـ', '']); assert.deepEqual(see('h', 'غير معروف'), ['غير معروف', '']); assert.deepEqual(see('h', 1951), ['1370/1371 هـ', '1951 م']); assert.equal(see('h'), null);
});
test('no word is given twice: the second would quietly replace the first', () => {
  const ours = readFileSync(new URL('../site/js/text.js', import.meta.url), 'utf8').split('/* Why something')[0].split('ar: {')[1].replace(/'(?:[^'])*'|`[^`]*`/g, '""'), seen = new Set(), twice = []; let depth = 0;
  for (const m of ours.matchAll(/[{}]|([a-zA-Z]+):/g)) { if (m[0] === '{') depth++; else if (m[0] === '}') depth--; else if (!depth) { if (seen.has(m[1])) twice.push(m[1]); seen.add(m[1]); } }
  assert.ok(seen.size > 100); assert.deepEqual(twice, []);
});
test('the square that is kept never leaves the picture', () => {
  assert.deepEqual(frame(400, 300, { x: 200, y: 150, zoom: 1 }), { side: 300, left: 50, top: 0 }); assert.deepEqual(frame(400, 300, { x: -50, y: 900, zoom: 1 }), { side: 300, left: 0, top: 0 });
  assert.deepEqual(frame(400, 300, { x: 999, y: 999, zoom: 3 }), { side: 100, left: 300, top: 200 }); assert.deepEqual(frame(300, 400, { x: 150, y: 200, zoom: .2 }), { side: 300, left: 0, top: 50 });
});
test('photos for the drawn tree come once each, in parts, and only real pictures', async () => {
  globalThis.document = { baseURI: 'https://x.test/' }; globalThis.location = { origin: 'https://x.test' };
  const calls = []; let down = true; const good = 'data:image/jpeg;base64,/9j/AA', f = createFaces({ ask: async ids => { calls.push(ids.length); if (down && ids.includes('p150')) throw new Error(); return { photos: Object.fromEntries(ids.map(id => [id, id === 'p3' ? 'javascript:alert(1)' : good])), missing: [] }; } });
  const ids = Array.from({ length: 250 }, (_, i) => `p${i}`); let came = 0; const load = async list => { came = 0; await f.load(list, false, () => came++); return came; }; assert.equal(await load([...ids, 'p1', '', undefined]), 1); assert.deepEqual(calls, [100, 100, 50]); assert.equal(f.of('p1'), good); assert.equal(f.of('p3'), ''); assert.equal(f.of('p150'), ''); assert.equal(f.of(undefined), '');
  down = false; assert.equal(await load(ids), 1); assert.deepEqual(calls.slice(3), [100]); assert.equal(f.of('p150'), good); assert.equal(await load(ids), 0); assert.equal(calls.length, 4); f.clear(); assert.equal(f.of('p1'), ''); delete globalThis.document; delete globalThis.location;
});
test('the tree in a link is found, and nothing else is taken for one', () => {
  assert.equal(treeIn(' https://x.test/family-trees/#tree=ABCDEFGHIJ-1_2&person=5 '), 'ABCDEFGHIJ-1_2'); for (const s of ['', 'ABCDEFGHIJ-1_2', 'https://x.test/#tree=ab', 'https://x.test/#tree=a/../../bcdefghijk', undefined, 'https://docs.google.com/spreadsheets/d/x/edit#gid=0']) assert.equal(treeIn(s), '');
});
test('a picture is made smaller until it fits, and no smaller', () => {
  const tried = [], make = (size, q) => { tried.push([size, q]); return 'x'.repeat(Math.round(size * size * q / 4)); };
  assert.ok(smallest(make).length <= 47000); assert.equal(tried.length, 2); assert.ok(smallest(make, 20000).length <= 20000); assert.throws(() => smallest(() => 'x'.repeat(50001)), { code: 'bad_photo' });
});
test('a sign-in says who it is for; rubbish says nothing', () => { assert.equal(claims(signIn('سالم@example.test')).email, 'سالم@example.test'); assert.deepEqual(claims('x'), {}); });
test('a link\'s code is only letters, digits, - and _', () => { assert.ok(goodTree('AKfycb_x-1234')); for (const bad of ['', 'short', 'a/../../evil-site', 'https://evil.test/']) assert.ok(!goodTree(bad)); });
test('every refusal of the script has its own words on the page', () => {
  const codes = new Set([...CODE.matchAll(/fail_\('(\w+)'/g)].map(m => m[1])), other = t.refused({ code: 'x' }); codes.delete('unknown_action'); // only a broken page sends one
  for (const code of codes) assert.notEqual(t.refused({ code }, String), other, code);
});
test('the site and the sheet name the same Google client', () => { assert.equal(CODE.match(/var CLIENT_ID = '(.*)';/)[1], CLIENT_ID); });
test('the script asks for this one sheet, and never for Drive', () => {
  const scopes = JSON.parse(readFileSync(new URL('../sheet/appsscript.json', import.meta.url), 'utf8')).oauthScopes.join(' ');
  assert.match(scopes, /spreadsheets\.currentonly/); assert.doesNotMatch(scopes + CODE, /auth\/drive|DriveApp|auth\/spreadsheets(?!\.currentonly)/);
});
