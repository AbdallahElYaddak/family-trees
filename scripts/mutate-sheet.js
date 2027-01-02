// Takes each check out of sheet/Code.gs in turn and makes sure the tests notice.
//   node scripts/mutate-sheet.js
// Copies go to a temporary folder (FT_TEMP, or the system's); nothing in the repository changes.
import { mkdtempSync, writeFileSync, rmSync, readFileSync, mkdirSync } from 'node:fs';
import { execFile } from 'node:child_process';
import { tmpdir, cpus } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const code = readFileSync(join(root, 'sheet/Code.gs'), 'utf8').replace(/\r\n/g, '\n');
/* [what is taken out, the text, what stands in its place] */
const CUTS = [
  ['role check', "if (!allowed_(who, action.role)) throw fail_('not_allowed');", ''],
  ['admin actions need an admin', "if (need === 'admin') return false;", ''],
  ['suggesting needs a member', "return need === 'reader' && setting_('public') === 'yes';", "return setting_('public') === 'yes';"],
  ['private unless made public', "need === 'reader' && setting_('public') === 'yes'", "need === 'reader'"],
  ['only known roles', "role === 'admin' || role === 'member' ? role : ''", "role ? 'member' : ''"],
  ['actions from our list only', 'Object.prototype.hasOwnProperty.call(ACTIONS, req.action) ? ACTIONS[req.action] : null', 'ACTIONS[req.action]'],
  ['signature', " || !signedByGoogle_(parts[0] + '.' + parts[1], parts[2], head.kid)", ''],
  ['signature kind', "head.alg !== 'RS256' || ", ''],
  ['key must match', 'k.kid === kid && ', ''],
  ['issuer', "if (t.iss !== 'https://accounts.google.com' && t.iss !== 'accounts.google.com') throw fail_('bad_sign_in');", ''],
  ['made for this site', "if (t.aud !== CLIENT_ID) throw fail_('bad_sign_in');", ''],
  ['not expired', "if (!(Number(t.exp) * 1000 > Date.now())) throw fail_('sign_in_expired');", ''],
  ['email proven', 't.email_verified !== true || ', ''],
  ['made for this tree', "if (t.nonce !== tree) throw fail_('sign_in_for_another_tree');", ''],
  ['connected first', "if (!CLIENT_ID || !tree) throw fail_('not_set_up');", ''],
  ['Google not asked each time', "if (cache.get('askedGoogle')) return undefined;", ''],
  ['edit sees newer values', "if (String(saw[f] === undefined ? '' : saw[f]) !== old[f]) throw fail_('changed_meanwhile', old.id);", ''],
  ['delete: children', "if (t.People.some(function (x) { return x.father === d.id || x.mother === d.id; })) throw fail_('has_children', d.id);", ''],
  ['the first ancestor stays', "if (!by[find_(t, 'Settings', 'root').value]) throw fail_('is_root');", ''],
  ['delete: marriages', "if (m.husband === d.id || m.wife === d.id) puts.push({ tab: 'Marriages', key: m.id, row: null });", ''],
  ['one father', "if (of[side]) throw fail_('has_parent', of.id);", ''],
  ['married once', "throw fail_('already_married');", ';'],
  ['married once: known from children', "unmarried_(t, op.husband, op.wife);", ''],
  ['marriage with children stays', "throw fail_('marriage_has_children');", ';'],
  ['marriage exists', "throw fail_('no_such_marriage');", ';'],
  ['a marriage\'s own fields only', 'clean_(op.changes, TABS.Marriages.slice(3))', 'clean_(op.changes, TABS.Marriages.slice(1))'],
  ['gender asked', "if (!/^[mf]$/.test(someone.gender)) throw fail_('gender_needed');", ''],
  ['length', "if (v.length > (LIMITS[f] || LIMITS.other)) throw fail_('too_long');", ''],
  ['known fields only', '!changes || !Object.prototype.hasOwnProperty.call(changes, f)', '!changes'],
  ['name needed', "if (!p.name) throw fail_('name_needed', p.id);", ''],
  ['father is a man', "!by[p.father] || by[p.father].gender === 'f'", '!by[p.father]'],
  ['father exists', "!by[p.father] || by[p.father].gender === 'f'", "by[p.father] && by[p.father].gender === 'f'"],
  ['mother is a woman', "!by[p.mother] || by[p.mother].gender === 'm'", '!by[p.mother]'],
  ['marriage makes sense', "throw fail_('bad_marriage', m.husband);", ';'],
  ['an admin is left', "throw fail_('last_admin');", ';'],
  ['no loops', "if (left.length) throw fail_('parent_loop', left[0].id);", ''],
  ['whole tree checked before writing', "  validate_(t);" + String.fromCharCode(10) + '  if (known)', '  if (known)'],
  ['whole tree checked before suggesting', "  });\n  validate_(t);\n  refuseNew_", '  });\n  refuseNew_'],
  ['undo sees newer work', "if (Object.prototype.hasOwnProperty.call(p, 'expect') && pack_(p.tab, before) !== (p.expect && pack_(p.tab, JSON.parse(p.expect)))) throw fail_('changed_meanwhile', p.key);", ''],
  ['history: only what really differs', "if (pack_(r.tab, find_(t, r.tab, r.key)) === pack_(r.tab, r.after)) return;", ''],
  ['history: changed by hand', "[0] || 'sheet';", '[0];'],
  ['history: an undone change is not named', 'if (by[n].undone) return false;', ''],
  ['history: an undo is not named', 'return !odd;', 'return true;'],
  ['history: an undo of something older is named', '&& Number(m[1]) > Number(h); n = m[1])', '; n = m[1])'],
  ['history: undone ones say nothing', 'return !h.undone;', 'return true;'],
  ['version: only for an admin', "who.role === 'admin' ? VERSION : undefined", 'VERSION'],
  ['photos: a reader sees only those in the tree', "if (who.role !== 'admin' && !rows_('People').some(function (p) { return p.photo === id; })) throw fail_('no_photo');", ''],
  ['photos: an admin sees suggested ones', "who.role !== 'admin' && !rows_", '!rows_'],
  ['photos: not for strangers', "photo: { role: 'reader', run: photo_ }", "photo: { role: '', run: photo_ }"],
  ['photos: only for an edit', "op.kind !== 'edit' || !picture_", '!picture_'],
  ['photos: size', 'text.length <= LIMITS.picture && ', ''],
  ['photos: a JPEG and nothing else', " && /^data:image[/]jpeg;base64,[/]9j[/][A-Za-z0-9+/]+={0,2}$/.test(text)", ''],
  ['photos: nothing left after a refusal', 'catch (e) { dropPhoto_(c.photo); throw e; }', 'catch (e) { throw e; }'],
  ['photos: a declined one is removed', "else dropPhoto_((JSON.parse(s.op).changes || {}).photo);", ''],
  ['photos: missing', "if (!r) throw fail_('no_photo');", ''],
  ['photos: an older tree is read', "head[f.length - 1] = 'photo';", ''],
  ['photos: someone else\'s column is not taken', "all.concat([head]).every(function (r) { return r[f.length - 1] === ''; })", "head[f.length - 1] === ''"],
  ['photos: the heading is added', ".setValues([['photo']])", ''],
  ['photos: the tab is added', "if (!sheet_(n)) makeTab_(n);\n  else if", 'if'],
  ['photos: the admin\'s own tab is left alone', "throw fail_('wrong_columns', undefined, n);", ';'],
  ['photos: older history can be undone', "row[f] === undefined ? '' : row[f]", 'row[f]'],
  ['settings: only the switches', "if (SWITCHES.indexOf(key) < 0) throw fail_('unknown_action');", ''],
  ['settings: on means exactly on', 'req.on === true', 'req.on'],
  ['settings: no line when nothing changes', "if ((old ? old.value : 'no') !== value) apply_", 'apply_'],
  ['cloning: not for strangers', "copy: { role: 'member'", "copy: { role: 'reader'"],
  ['cloning photos: not for strangers', "copyPhotos: { role: 'member'", "copyPhotos: { role: 'reader'"],
  ['cloning: shown to members only', "who.role && s.cloning", 's.cloning'],
  ['cloning: when allowed', "if (setting_('cloning') !== 'yes') throw fail_('clone_off');", ''],
  ['cloning: photos when allowed', "if (setting_('clonePhotos') !== 'yes') throw fail_('clone_off');", ''],
  ['cloning: photo numbers left out', 'if (!photos) delete o.photo;', ''],
  ['cloning: photos of the tree only', "rows_('People').filter(function (p) { return p.photo && wanted[p.photo]; })", "Object.keys(wanted).map(function (id) { return { photo: id }; })"],
  ['cloning: wives without children', "if (down[m.husband] || down[m.wife]) keep[m.husband] = keep[m.wife] = true;", ''],
  ['cloning: the other parent', "if (x) keep[x] = true;", ''],
  ['cloning: the fathers above', '{ keep[f] = true; top = f; }', '{}'],
  ['cloning: parents outside are cut', 'o.father = inside(p.father); o.mother = inside(p.mother);', ''],
  ['cloning: marriages outside are cut', 'return inside(m.husband) && inside(m.wife);', 'return true;'],
  ['cloning: the name of another family', "first === root ? setting_('family') : find_(t, 'People', first).surname", "setting_('family')"],
  ['cloning: the original says who', "note_(who, id ? 'copy ' + id : 'copy');", ''],
  ['cloning: first origin kept', 'from[p.id] || ', ''],
  ['cloning: one identity', "if (!identity) { identity", '{ identity'],
  ['cloning: into a new tree only', "if (cloned_().state !== 'new') throw fail_('clone_used');", ''],
  ['cloning: photos after a copy only', "if (c.state !== 'photos') throw fail_('clone_used');", ''],
  ['cloning: new has one person', 't.People.length === 1 && ', ''],
  ['cloning: new has no marriage', '!t.Marriages.length && ', ''],
  ['cloning: new has no suggestion', ' && !waiting_().length', ''],
  ['cloning: a sane source', '!/^[A-Za-z0-9_-]{10,200}$/.test(from) || ', ''],
  ['cloning: sane numbers', "!/^[^\\s]{1,20}$/.test(String(o.id))", 'false'],
  ['cloning: lengths', "if (row[f].length > (LIMITS[f] || LIMITS.other)) throw fail_('bad_clone');", ''],
  ['cloning: photo numbers', "row.photo && !/^[0-9a-f-]{36}$/.test(row.photo) || ", ''],
  ['cloning: origins', " || !/^[0-9a-f-]{36}:[^\\s]{1,20}$/.test(origin)", ''],
  ['cloning: the copy makes sense', "root.value = short_(req.root); if (family) family.value = short_(req.family);\n    validate_(t);", 'root.value = short_(req.root); if (family) family.value = short_(req.family);'],
  ['cloning: a picture once, and only an expected one', 'if (at < 0) return; // here already', ''],
  ['cloning: pictures are pictures', "if (!picture_(String(x.picture))) throw fail_('bad_photo');", ''],
  ['cloning: a missing photo is cleared', "p.photo = ''; write_('People', p.row_, p);", ''],
  ['cloning: not undone', ' || FIXED.test(recs[0].what)', ''],
  ['rows run out', 'if (n < rows) s.insertRowsAfter(n, rows - n);', ''],
  ['undone once', '!recs.length || recs[0].undone', '!recs.length'],
  ['only edits and additions suggested', "if (op.kind !== 'edit' && op.kind !== 'add') throw fail_('not_allowed');", ''],
  ['suggestions limit', "throw fail_('too_many');", ';'],
  ['approval sees newer values', "if (op.kind === 'edit') op.before = req.now || {};", "if (op.kind === 'edit') op.before = copy_(find_(t, 'People', op.person));"],
  ['decided once', "s.status === 'waiting'; });", 'true; });'],
  ['email shape', "throw fail_('bad_email');", ';'],
  ['formulas stay text', "return v === '' ? '' : \"'\" + v;", 'return v;'],
  ['numbers not reused', "function (h) { return h.tab === tab; }", 'function (h) { return false; }'],
  ['used sheet untouched', "if (tabs.some(function (n) { return book.getSheetByName(n); }))", 'if (false)'],
  ['start page covers nothing else', "else if (s.getLastRow() > 0) throw new Error(", "else if (false) throw new Error("],
  ['back to the start page', "book.setActiveSheet(book.getSheetByName('ابدأ هنا') || book.getSheets()[0]);", ''],
  ['years: died_before_born', "add('died_before_born',", "(function () {})('died_before_born',"],
  ['years: born_before_parent', "add('born_before_parent',", "(function () {})('born_before_parent',"],
  ['years: born_after_mother', "add('born_after_mother',", "(function () {})('born_after_mother',"],
  ['years: born_after_father', "add('born_after_father',", "(function () {})('born_after_father',"],
  ['years: marriage_ends_first', "add('marriage_ends_first',", "(function () {})('marriage_ends_first',"],
  ['years: married_before_born', "add('married_before_born',", "(function () {})('married_before_born',"],
  ['years: married_after_died', "add('married_after_died',", "(function () {})('married_after_died',"],
  ['years: lived_too_long', "add('lived_too_long',", "(function () {})('lived_too_long',"],
  ['years: married_too_young', "close('married_too_young',", "(function () {})('married_too_young',"],
  ['years: parent_too_young', "add('parent_too_young', p.id, x.born, p.born,", "(function () {})('parent_too_young', p.id, x.born, p.born,"],
  ['years: mother_too_old', "add('mother_too_old',", "(function () {})('mother_too_old',"],
  ['lives: spouse_died_young', "close('spouse_died_young',", "(function () {})('spouse_died_young',"],
  ['lives: spouses_apart', "close('spouses_apart',", "(function () {})('spouses_apart',"],
  ['lives: a father who died young', "close('parent_died_young', father.id,", "(function () {})('parent_died_young', father.id,"],
  ['lives: a mother who died young', "close('parent_died_young', mother.id,", "(function () {})('parent_died_young', mother.id,"],
  ['lives: parents_apart', "close('parents_apart',", "(function () {})('parents_apart',"],
  ['lives: a child known only by its death', "under(x, p.born || p.died, old)", 'under(x, p.born, old)'],
  ['generations: too close', "(!p.born || !x.born) && under(", '!p.born && under('],
  ['generations: the first year, from the parents', "p.least = Math.max(p.least, parent.least + (most.minParentAge || 0));", ''],
  ['generations: the last year, from the parents', "p.last = Math.min(p.last, lastChild(parent, x[1]));", ''],
  ['generations: too far for a birth', "add('generations_far', p.id, [x.last], p.born);", ';'],
  ['generations: too far for a death', "add('generations_far', p.id, [p.last], p.died);", ';'],
  ['generations: too far for a marriage', "add('generations_far', x.id, [x.last], y);", ';'],
  ['generations: a mother has children for fewer years', "return isMother ? ", 'return false ? '],
  ['generations: a loop does not hang', "if (!p || set[id]) return p;", 'if (!p) return p;'],
  ['calendars: must agree', "add('calendars_differ',", "(function () {})('calendars_differ',"],
  ['calendars: a birth', "agree(row, 'born', row.id);", ''],
  ['calendars: a marriage', "agree(m, 'from', m.husband);", ''],
  ['calendars: the end of a marriage', "agree(m, 'to', m.husband);", ''],
  ['calendars: a date in the wrong box', "throw fail_('wrong_calendar');", ';'],
  ['calendars: the sign is left out', "? /([\\d٠-٩])\\s*(?:هـ|ه)$/ :", '? /$^/ :'],
  ['calendars: a Hijri marriage year kept with a suggestion', "'existing', 'from', 'fromHijri'].forEach", "'existing', 'from'].forEach"],
  ['calendars: old values read as they are', 'clean_(op.before, EDITABLE, true)', 'clean_(op.before, EDITABLE)'],
  ['columns in their places', "throw fail_('wrong_columns', undefined, tab);", ';'],
  ['limits: switched off when empty', "return v === '' ? null : ", 'return '],
  ['limits: read from the sheet', "Number(v) : UNLIKELY[key]", 'UNLIKELY[key] : UNLIKELY[key]'],
  ['limits: named in the refusal', 'limit: err && err.limit || undefined', 'limit: undefined'],
  ['years: a person in the future', "add('year_in_future', p.id, y);", ';'],
  ['years: a marriage in the future', "add('year_in_future', m.husband, y, m.wife);", ';'],
  ['years: checked before writing', "if (known) refuseNew_(known, t);", ''],
  ['years: checked before suggesting', "  validate_(t);\n  refuseNew_(known, t);", '  validate_(t);'],
  ['years: old mistakes do not stop work', "if (!Object.prototype.hasOwnProperty.call(known, k)) throw", 'throw'],
  ['years: an undo is not judged', 'known = undoing ? null : impossible_(t);', 'known = impossible_(t);'],
  ['address checked', "if (!deployment_(address)) return tell_(", 'if (false) return tell_('],
  ['errors keep quiet', "error: err && err.code || 'failed'", "error: err && err.code || String(err)"],
  ['lock released', 'finally { lock.releaseLock(); }', 'finally { }']
];

const base = process.env.FT_TEMP || tmpdir(); mkdirSync(base, { recursive: true });
const dir = mkdtempSync(join(base, 'mutate-sheet-'));
const run = text => new Promise(done => {
  const file = join(dir, `${run.n = (run.n || 0) + 1}.gs`); writeFileSync(file, text);
  let noticed = false; // one failing test is enough, so the rest are not waited for
  const child = execFile(process.execPath, ['test/sheet.test.js'], { cwd: root, env: { ...process.env, CODE_FILE: file }, timeout: 60000 },
    (err, out) => done(noticed ? { failed: 1 } : { failed: Number((out.match(/^# fail (\d+)/m) || [])[1] ?? -1), passed: Number((out.match(/^# pass (\d+)/m) || [])[1] ?? -1) }));
  let seen = ''; child.stdout.on('data', d => { seen += d; if (!noticed && /^not ok /m.test(seen)) { noticed = true; child.kill(); } });
});
let bad = 0;
try {
  const clean = await run(code);
  if (clean.failed !== 0 || clean.passed < 20) throw new Error(`The unchanged script must pass first: ${JSON.stringify(clean)}`);
  const queue = CUTS.slice();
  const worker = async () => {
    for (let c; (c = queue.shift());) {
      const [name, a, b] = c, n = code.split(a).length - 1;
      const r = n === 1 ? await run(code.replace(a, () => b)) : null;
      if (!r || r.failed < 1) { bad++; console.log(r ? `NOT NOTICED  ${name} (${JSON.stringify(r)})` : `TEXT FOUND ${n} TIMES  ${name}`); }
    }
  };
  await Promise.all(Array.from({ length: Math.max(1, Math.min(4, cpus().length - 1)) }, worker));
  console.log(`${CUTS.length - bad} of ${CUTS.length} removed checks noticed by the tests (${clean.passed} tests)`);
} finally { rmSync(dir, { recursive: true, force: true }); }
process.exitCode = bad ? 1 : 0;
