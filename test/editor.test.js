import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { editOp, splitYear, joinYear } from '../site/js/editor.js';
import { claims, goodTree } from '../site/js/session.js';
import { CLIENT_ID } from '../site/js/config.js';
import { t, years } from '../site/js/text.js';
import { signIn, CODE } from './fake-google.js';

test('an edit holds only what changed, and the value it replaces', () => {
  const p = { id: '5', name: 'أحمد', bio: 'سطر\nسطر' };
  assert.deepEqual(editOp(p, { name: ' يونس ', bio: 'سطر\nسطر', born: '', place: 'x' }), { kind: 'edit', person: '5', changes: { name: 'يونس', place: 'x' }, before: { name: 'أحمد', place: '' } });
  assert.equal(editOp(p, { name: 'أحمد', born: '' }), null);
});
test('years are counted in words as Arabic does', () => {
  assert.deepEqual([1, 2, 3, 10, 12, 60, 103, 120].map(years), ['سنة', 'سنتين', '3 سنوات', '10 سنوات', '12 سنة', '60 سنة', '103 سنوات', '120 سنة']);
});
test('a year and its calendar come apart and go back together unchanged', () => {
  const both = s => { const y = splitYear(s); return [y.text, y.calendar, joinYear(y.text, y.calendar)]; };
  assert.deepEqual(both('1951'), ['1951', 'م', '1951']); assert.deepEqual(both('1370 هـ'), ['1370', 'هـ', '1370 هـ']); assert.deepEqual(both('نحو ١٣٧٠ هـ'), ['نحو ١٣٧٠', 'هـ', 'نحو ١٣٧٠ هـ']);
  for (const s of ['', '53 ق.هـ', '1370 هـ / 1951 م', '12 محرم 1370 هـ', 'غير معروف', '1951 م']) assert.equal(both(s)[2], s);
  assert.equal(splitYear('53 ق.هـ').calendar, 'هـ'); assert.equal(splitYear('1370 هـ / 1951 م').calendar, 'م'); assert.equal(joinYear('1370', 'هـ'), '1370 هـ'); assert.equal(joinYear('', 'هـ'), '');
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
