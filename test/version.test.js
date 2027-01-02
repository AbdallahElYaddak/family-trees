// An admin is told when their copy of the script is old. That works only if the number is raised with every change.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { SCRIPT } from '../site/js/version.js';

const read = p => readFileSync(new URL(p, import.meta.url), 'utf8').replaceAll('\r\n', '\n'), code = read('../sheet/Code.gs'), known = JSON.parse(read('./script-version.json'));
test('the script and the site name the same version', () => assert.equal(Number(code.match(/^var VERSION = (\d+);$/m)[1]), SCRIPT));
test('a changed script has a new version', () => {
  const sha = createHash('sha256').update(code).digest('hex');
  assert.deepEqual({ version: SCRIPT, sha }, known, `sheet/Code.gs changed. Raise VERSION there and SCRIPT in site/js/version.js, then put this in test/script-version.json: ${JSON.stringify({ version: SCRIPT, sha })}`);
});
