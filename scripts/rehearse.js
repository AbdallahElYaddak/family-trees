// The whole site with a made-up private tree, on this computer only and without Google:
//   node scripts/rehearse.js [port]
// The sheet's real script runs against the stand-in in test/fake-google.js. The sign-in box
// offers three made-up people. What is changed is forgotten when this stops.
import http from 'node:http';
import { readFileSync } from 'node:fs';
import { page } from './serve.js';
import { world, signIn, address, codeFor, DEPLOYMENT, SITE_ID } from '../test/fake-google.js';

const port = Number(process.argv[2]) || 8797, slow = Number(process.env.SLOW_MS) || 300, FRESH = 'REHEARSAL_NEW-1', COPY = 'REHEARSAL_COPY-1', RELATED = 'REHEARSAL_RELATED-1', APART = 'REHEARSAL_APART-1';
const sample = JSON.parse(readFileSync(new URL('../site/data/sample.json', import.meta.url), 'utf8'));
const trees = { [DEPLOYMENT]: world(), [FRESH]: world(), [COPY]: world(), [RELATED]: world(), [APART]: world() }, full = trees[DEPLOYMENT];
trees[FRESH].set('address', address(FRESH));
trees[COPY].set('address', address(COPY)); trees[COPY].add('Members', { email: 'member@example.test', role: 'admin' }); // member's own new tree, to copy into
full.tabs.get('People').d.length = 1;
for (const p of sample.people) full.add('People', { ...p, unsure: p.unsure ? 'yes' : '' });
sample.marriages.forEach((m, i) => full.add('Marriages', { id: i + 1, ...m }));
full.set('root', sample.root); full.set('title', sample.title); full.set('family', sample.family);
full.add('Members', { email: 'member@example.test', role: 'member' });
/* Two to merge from: the same family copied and then changed, and one typed apart from it. */
const post = (w, id, action, more) => { const r = w.call(signIn('admin@example.test', { nonce: codeFor(id) }), action, more); if (!r.ok) throw new Error(`${action}: ${r.error}`); return r.data; };
const related = trees[RELATED]; related.set('address', address(RELATED)); full.set('cloning', 'yes'); post(related, RELATED, 'paste', { ...post(full, DEPLOYMENT, 'copy'), from: DEPLOYMENT }); post(related, RELATED, 'pastePhotos', { photos: [], done: true }); full.set('cloning', 'no');
const change = op => post(related, RELATED, 'change', { op }), firstSon = sample.people.find(p => p.father && !sample.people.some(c => c.father === p.id || c.mother === p.id) && p.gender === 'm');
change({ kind: 'add', relation: 'child', of: firstSon.id, changes: { name: 'نوح', gender: 'm', born: '2001' } }); const noah = related.rows('People').at(-1).id; change({ kind: 'add', relation: 'child', of: noah, changes: { name: 'سلمى', gender: 'f' } });
change({ kind: 'add', relation: 'spouse', of: noah, changes: { name: 'هند', gender: 'f' }, from: '2024' }); change({ kind: 'edit', person: firstSon.id, changes: { nickname: 'أبو نوح', phones: '+20 100 000 0000 | جوال', work: 'طبيب', name: 'يوسف' }, before: { name: firstSon.name, work: firstSon.work || '' } });
const apart = trees[APART]; apart.set('address', address(APART)); apart.tabs.get('People').d.length = 1;
for (const [id, name, gender, father] of [[1, sample.people.find(p => p.id === sample.root).name, 'm'], [2, sample.people.find(p => p.father === sample.root).name, sample.people.find(p => p.father === sample.root).gender, 1], [3, 'جديد', 'm', 1]]) apart.add('People', { id, name, gender, father });

const CONFIG = `export const TEMPLATE = 'about:blank', CLIENT_ID = '${SITE_ID}', SIGN_IN_SCRIPT = '/rehearsal/google.js', apiFor = tree => '/rehearsal/' + tree;`;
const GOOGLE = `let o; globalThis.google = { accounts: { id: { initialize: x => { o = x; }, prompt() {}, disableAutoSelect() {}, renderButton(box) {
  for (const who of ['admin', 'member', 'stranger']) { const b = document.createElement('button'); b.type = 'button'; b.textContent = who;
    b.onclick = async () => o.callback({ credential: await (await fetch('/rehearsal/sign-in?' + new URLSearchParams({ who, nonce: o.nonce }))).text() }); box.append(b); } } } } };`;

http.createServer(async (q, r) => {
  const u = new URL(q.url, 'http://localhost'), send = (type, body) => { r.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-store' }); r.end(body); };
  if (u.pathname === '/js/config.js') return send('text/javascript', CONFIG);
  if (u.pathname === '/rehearsal/google.js') return send('text/javascript', GOOGLE);
  if (u.pathname === '/rehearsal/sign-in') return send('text/plain', signIn(`${u.searchParams.get('who')}@example.test`, { nonce: u.searchParams.get('nonce') }));
  const w = trees[u.pathname.replace('/rehearsal/', '')];
  if (!w || q.method !== 'POST') return page(q, r);
  let body = ''; for await (const c of q.setEncoding('utf8')) body += c;
  await new Promise(go => setTimeout(go, slow));
  const answer = w.ctx.doPost({ postData: { contents: body } }).t; while (w.log.length) console.error(w.log.shift());
  send('application/json', answer);
}).listen(port, '127.0.0.1', () => { for (const id of Object.keys(trees)) console.log(`http://localhost:${port}/#tree=${id}  (${codeFor(id).slice(0, 8)})`); });
