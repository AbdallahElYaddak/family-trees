// A small stand-in for Google, to run sheet/Code.gs on this computer: for the tests, and for
// scripts/rehearse.js. It is our model of Google's services, so a pass here still needs a live check.
import crypto from 'node:crypto';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

export const CODE = readFileSync(new URL('../sheet/Code.gs', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
export const SITE_ID = 'rehearsal.apps.googleusercontent.com';
export const DEPLOYMENT = 'REHEARSAL_TREE-1';
export const address = id => `https://script.google.com/macros/s/${id}/exec`;
export const codeFor = id => crypto.createHash('sha256').update(id).digest('hex');

const b64 = x => Buffer.from(x).toString('base64url');
const { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
const stranger = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey;
const KEYS = { keys: [{ ...publicKey.export({ format: 'jwk' }), kid: 'k1', alg: 'RS256' }] };

/** A signed sign-in, as Google would give it. more: claims to change; how: { head, forged }. */
export function signIn(email, more = {}, how = {}) {
  const text = b64(JSON.stringify({ alg: 'RS256', kid: 'k1', typ: 'JWT', ...how.head })) + '.' + b64(JSON.stringify({
    iss: 'https://accounts.google.com', aud: SITE_ID, exp: Math.floor(Date.now() / 1000) + 3600, email, email_verified: true, nonce: codeFor(DEPLOYMENT), ...more }));
  return text + '.' + crypto.sign('RSA-SHA256', Buffer.from(text), how.forged ? stranger : privateKey).toString('base64url');
}

/** A new spreadsheet with the script in it. answers: what the admin types in the menu's questions. */
export function world({ code = CODE, answers = ['سالم', 'التجريبي'], setup = true } = {}) {
  const tabs = new Map(), log = [], said = [], cache = new Map(); let fetches = 0, locks = 0;
  const stored = v => v[0] === "'" ? v.slice(1) : v[0] === '=' ? '#RAN#' : v;
  const sheet = name => {
    const d = []; let grid = 1000, wide = 26; const self = { d, getMaxColumns: () => wide, deleteColumns(at, n) { wide -= n; }, insertColumnsAfter(_, n) { wide += n; }, getMaxRows: () => Math.max(grid, d.length), insertRowsAfter(_, n) { grid = self.getMaxRows() + n; }, getName: () => name, clear() { d.length = 0; return self; }, getLastRow: () => d.length, setFrozenRows() {}, setColumnWidth() {}, setRightToLeft: () => self,
      setName(n) { tabs.delete(name); name = n; tabs.set(n, self); return self; }, deleteRow(r) { d.splice(r - 1, 1); }, deleteRows(r, n) { if (r < 2 || r + n - 1 > d.length) throw new Error('outside the sheet'); d.splice(r - 1, n); },
      getRange: (r, c, h, w) => { if (r + h - 1 > self.getMaxRows() || c + w - 1 > wide) throw new Error('outside the sheet'); const range = {
        getValues: () => { if (name === 'Photos') self.read = Math.max(self.read || 0, h * w); return range.getDisplayValues(); },
        getDisplayValues: () => Array.from({ length: h }, (_, i) => Array.from({ length: w }, (_, j) => String((d[r - 1 + i] || [])[c - 1 + j] ?? ''))),
        setValues(v) { if (v.some(row => row.some(x => String(x).length > 50000))) throw new Error('a cell holds 50,000 characters'); v.forEach((row, i) => row.forEach((x, j) => { const y = r - 1 + i; while (d.length <= y) d.push([]); d[y][c - 1 + j] = stored(String(x)); })); return range; },
        setFontWeight: () => range, setWrap: () => range, setFontSize: () => range }; return range; } };
    return self;
  };
  const book = { getSheetByName: n => tabs.get(n) || null, getSheets: () => [...tabs.values()], insertSheet: n => { tabs.set(n, sheet(n)); book.active = n; return tabs.get(n); },
    setActiveSheet: s => { book.active = [...tabs].find(([, x]) => x === s)[0]; } };
  tabs.set('Sheet1', sheet('Sheet1'));
  const menu = { addItem: () => menu, addToUi() {} };
  const ui = { Button: { OK: 1 }, ButtonSet: { OK_CANCEL: 1 }, createMenu: () => menu, alert: t => said.push(t), showModalDialog: (page, title) => said.push(`${title}\n${page.html}`),
    prompt: () => { const a = answers.shift(); return { getSelectedButton: () => a === undefined ? 0 : 1, getResponseText: () => a }; } };
  const ctx = vm.createContext({
    console: { error: m => log.push(m) }, BigInt, Date, JSON,
    SpreadsheetApp: { getActiveSpreadsheet: () => book, getUi: () => ui, flush() {} },
    HtmlService: { createHtmlOutput: html => { const page = { html, setWidth: () => page, setHeight: () => page }; return page; } },
    UrlFetchApp: { fetch: u => { if (u !== 'https://www.googleapis.com/oauth2/v3/certs') throw new Error('unexpected address'); fetches++; return { getContentText: () => JSON.stringify(KEYS) }; } },
    CacheService: { getScriptCache: () => ({ get: k => cache.get(k) ?? null, put: (k, v) => cache.set(k, v) }) },
    Utilities: { DigestAlgorithm: { SHA_256: 1 }, getUuid: () => crypto.randomUUID(), computeDigest: (_, s) => [...new Int8Array(crypto.createHash('sha256').update(s, 'utf8').digest())],
      base64DecodeWebSafe: s => { if (!/^[\w-]*={0,2}$/.test(s)) throw new Error('bad base64'); return [...new Int8Array(Buffer.from(s, 'base64url'))]; },
      newBlob: b => ({ getDataAsString: () => Buffer.from(Int8Array.from(b).buffer).toString('utf8') }) },
    LockService: { getScriptLock: () => ({ tryLock: () => { locks++; return true; }, releaseLock() { locks--; } }) },
    Session: { getEffectiveUser: () => ({ getEmail: () => 'Admin@example.test' }) },
    ContentService: { MimeType: { JSON: 1 }, createTextOutput: t => ({ t, setMimeType() { return this; } }) }
  });
  vm.runInContext(code, ctx);
  ctx.CLIENT_ID = SITE_ID;
  const rows = tab => { const [head, ...r] = tabs.get(tab).d; return r.map(x => Object.fromEntries(head.map((h, i) => [h, x[i] ?? '']))); };
  const add = (tab, o) => tabs.get(tab).d.push(tabs.get(tab).d[0].map(h => String(o[h] ?? '')));
  const set = (key, value) => { tabs.get('Settings').d.find(r => r[0] === key)[1] = value; };
  const post = body => JSON.parse(ctx.doPost({ postData: { contents: body } }).t);
  const call = (token, action, more) => post(JSON.stringify({ token, action, ...more }));
  if (setup) { ctx.setup(); answers.push(address(DEPLOYMENT)); ctx.connect(); }
  return { ctx, tabs, active: () => book.active, rows, add, set, call, post, log, said, answers, fetches: () => fetches, locks: () => locks };
}
