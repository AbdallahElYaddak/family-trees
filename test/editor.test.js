import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { editOp } from '../site/js/editor.js';
import { claims, goodTree } from '../site/js/session.js';
import { CLIENT_ID } from '../site/js/config.js';
import { t } from '../site/js/text.js';
import { signIn, CODE } from './fake-google.js';

test('an edit holds only what changed, and the value it replaces', () => {
  const p = { id: '5', name: 'أحمد', bio: 'سطر\nسطر' };
  assert.deepEqual(editOp(p, { name: ' يونس ', bio: 'سطر\nسطر', born: '', place: 'x' }), { kind: 'edit', person: '5', changes: { name: 'يونس', place: 'x' }, before: { name: 'أحمد', place: '' } });
  assert.equal(editOp(p, { name: 'أحمد', born: '' }), null);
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
