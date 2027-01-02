// The help page must name things as the site does, and say who can use them.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { help } from '../site/js/help-text.js';
import { t } from '../site/js/text.js';

const rows = help.sections.flatMap(s => s.rows), code = readFileSync(new URL('../sheet/Code.gs', import.meta.url), 'utf8');
const said = r => [r.name, r.why, ...[r.how].flat(), r.works];

test('every row has all its parts, and every section its own address', () => {
  for (const r of rows) { for (const s of said(r)) assert.ok(typeof s === 'string' && s.trim() && !/undefined|\[object|function/.test(s), `${r.name}: ${s}`); assert.ok(Object.hasOwn(help.who, r.who), r.name); if (r.link) assert.match(r.link.href, /^(https:\/\/|\.\/$)/); }
  assert.equal(new Set(help.sections.map(s => s.id)).size, help.sections.length); assert.equal(new Set(rows.map(r => r.name)).size, rows.length);
});
test('every name between «» is on the site or in the sheet', () => {
  const words = new Set(['م', 'هـ', 'ابدأ هنا']), take = v => { if (typeof v === 'string') words.add(v); else if (v && typeof v === 'object') Object.values(v).forEach(take); }; take(t);
  for (const r of rows) for (const s of said(r)) for (const [, name] of s.matchAll(/«([^»]*)»/g)) assert.ok(words.has(name), `${r.name}: «${name}»`);
});
test('the numbers in the help are the ones the sheet checks', () => {
  const all = rows.flatMap(said).join('\n'), n = k => Number(code.match(new RegExp(`\\b${k}: (?:\\{ most: )?(\\d+)`))[1]);
  for (const s of [`${n('maxLife')} سنة`, `زواج قبل ${n('minMarriageAge')} `, `أقل من ${n('minParentAge')} `, `أكثر من ${n('maxMotherAge')} `, `${n('waiting')} اقتراحًا`, `آخر ${code.match(/list\.reverse\(\)\.slice\(0, (\d+)\)/)[1]} `]) assert.ok(all.includes(s), s);
  const [phones, links] = ['phones', 'links'].map(k => code.match(new RegExp(`${k}: \\{ most: (\\d+)`))[1]); assert.ok(all.includes(`حتى ${phones} أرقام و${links} روابط`));
});
test('the start page of the sheet ends with the address of the help page', () => assert.match(code, /SITE \+ 'help\.html'\];/));
