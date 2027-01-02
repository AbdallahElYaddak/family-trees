/**
 * Family Trees: the script inside an admin's private Google Sheet.
 *
 * It is deployed as a web app that runs as the admin. The site sends every request to
 * doPost; each action names the role it needs, and the role is read from the Members tab
 * every time. The sheet itself is never shared.
 *
 * @OnlyCurrentDoc  (asks the admin for this one sheet, not for all their files)
 */

/** The site's Google client. Public by nature: it says which site a sign-in was made for. */
var CLIENT_ID = '340659361453-a55plffcoe6ltgh1ve5hl60r4gouv679.apps.googleusercontent.com';
var SITE = 'https://abdallahelyaddak.github.io/family-trees/';

/* Raised with every change to this file, together with site/js/version.js: the site tells an admin whose copy is older. */
var VERSION = 9;

/* Each tab and its columns. The first column is the row's key, except in Suggestions and History, which only grow.
   A person's photo is the number of a picture in Photos. A picture is never changed: a new one gets a new number, so an undo can
   bring the old one back. Photos is large, so it is never read whole. small: a tiny copy for the drawn tree. */
var TABS = {
  People: ['id', 'name', 'surname', 'gender', 'father', 'mother', 'born', 'bornHijri', 'died', 'diedHijri', 'place', 'work', 'bio', 'unsure', 'hint', 'photo', 'nickname', 'phones', 'links', 'drawAs'], // drawAs: 'name' when the graphs show the real name although there is a nickname
  Marriages: ['id', 'husband', 'wife', 'from', 'fromHijri', 'to', 'toHijri', 'note'],
  Members: ['email', 'role'],
  Settings: ['key', 'value', 'note'],
  Photos: ['id', 'person', 'when', 'by', 'picture', 'small'],
  Origins: ['id', 'origin'], // for someone copied or merged here: the trees and numbers they had before, with a space between them, so that trees can be compared
  Suggestions: ['id', 'when', 'by', 'op', 'status', 'decidedBy', 'decidedAt'],
  History: ['change', 'when', 'by', 'what', 'tab', 'key', 'before', 'after', 'undone']
};
var FIRST_HEADS = 15; // a tree made earlier may lack the People columns after these
var KEPT = ['People', 'Marriages', 'Members', 'Settings'];
var EDITABLE = TABS.People.slice(1);
/* Each date has a column for each calendar. Both hold only what someone typed: the site works out the other one. */
var DATES = ['born', 'died', 'from', 'to'];
/* Unlikely in a family's tree, so refused. Each is a row in the Settings tab: the number there is used, an empty one
   switches the limit off, and these are used when the row is missing. The site's historical figures are kept in its
   own files, not in a sheet, and are not held to them. */
var UNLIKELY = { maxLife: 120, minMarriageAge: 10, minParentAge: 12, maxMotherAge: 60 };
var NOTES = { title: 'عنوان الشجرة', family: 'اسم العائلة', root: 'رقم الجد الأكبر. يغيره الموقع', public: 'yes: يرى الشجرة كل من لديه الرابط. no: المدعوون فقط', cloning: 'yes: يستطيع الأعضاء نسخ الشجرة أو فرع منها. يُغيَّر من «الإعدادات» في الموقع', clonePhotos: 'yes: تُنسخ الصور مع الشجرة. يُغيَّر من «الإعدادات» في الموقع', clonePhones: 'yes: تُنسخ أرقام الهواتف مع الشجرة. يُغيَّر من «الإعدادات» في الموقع',
  identity: 'هوية هذه الشجرة. لا تغيرها', copying: 'نسخ لم يكتمل. يمسحه الموقع عند اكتماله', calendar: 'التقويم الذي يظهر أولًا في الموقع: م أو هـ', address: 'عنوان الربط. يكتبه الأمر «٢. ربط الموقع»',
  maxLife: 'أقصى عمر بالسنوات. اتركه فارغًا لإلغاء هذا الحد', minMarriageAge: 'أقل عمر عند الزواج. اتركه فارغًا لإلغاء هذا الحد',
  minParentAge: 'أقل عمر للأب أو الأم عند ميلاد ابن أو ابنة. اتركه فارغًا لإلغاء هذا الحد', maxMotherAge: 'أقصى عمر للأم عند ميلاد ابن أو ابنة. اتركه فارغًا لإلغاء هذا الحد' };
var LIMITS = { bio: 5000, phones: 400, links: 6000, label: 40, other: 200, waiting: 50, picture: 48000, small: 8000 }; // a cell holds 50,000 characters
/* Phones and links: one in a line, then " | " and a short label when it has one. */
var LISTS = { phones: { most: 5, fits: /^[+(]{0,2}\d[\d ().\/-]{2,28}$/, wrong: 'bad_phone' }, links: { most: 10, fits: /^https?:[/][/][^\s|<>"]{1,500}$/i, wrong: 'bad_link' } };

/* ---------- entry points ---------- */

var ACTIONS = {
  tree: { role: 'reader', run: function (req, who) { return view_(load_(), who); } },
  photo: { role: 'reader', run: photo_ },
  smalls: { role: 'reader', run: smalls_ },
  addSmalls: { role: 'admin', run: addSmalls_ },
  suggest: { role: 'member', run: suggest_ },
  change: { role: 'admin', run: change_ },
  suggestions: { role: 'admin', run: suggestions_ },
  decide: { role: 'admin', run: decide_ },
  members: { role: 'admin', run: members_ },
  member: { role: 'admin', run: member_ },
  history: { role: 'admin', run: history_ },
  undo: { role: 'admin', run: undo_ },
  settings: { role: 'admin', run: settings_ },
  setting: { role: 'admin', run: changeSetting_ },
  copy: { role: 'member', run: copyOut_ },
  copyPhotos: { role: 'member', run: copyPhotos_ },
  cloned: { role: 'admin', run: cloned_ },
  paste: { role: 'admin', run: paste_ },
  pastePhotos: { role: 'admin', run: pastePhotos_ },
  whole: { role: 'admin', run: whole_ },
  wholePhotos: { role: 'admin', run: pictures_ },
  mergePhotos: { role: 'admin', run: mergePhotos_ },
  merge: { role: 'admin', run: mergeTree_ }
};

function doPost(e) {
  var out;
  try {
    out = handle_(JSON.parse(e.postData.contents));
  } catch (err) {
    if (!err || !err.code) console.error(String(err && err.stack || err)); // for the admin's own log only
    out = { ok: false, error: err && err.code || 'failed', person: err && err.person || undefined, limit: err && err.limit || undefined };
  }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}

function doGet() {
  return ContentService.createTextOutput('Family Trees: this address works. Paste it where the sheet\'s menu asks for it.');
}

function handle_(req) {
  var action = Object.prototype.hasOwnProperty.call(ACTIONS, req.action) ? ACTIONS[req.action] : null;
  if (!action) throw fail_('unknown_action');
  var who = visitor_(req);
  if (!allowed_(who, action.role)) throw fail_('not_allowed');
  return { ok: true, data: action.run(req, who), script: who.role === 'admin' ? VERSION : undefined };
}

/* ---------- who is asking ---------- */

function visitor_(req) {
  var email = req.token ? identify_(String(req.token)) : '';
  var row = email ? rows_('Members').filter(function (m) { return tidyEmail_(m.email) === email; })[0] : null;
  var role = row ? row.role.trim().toLowerCase() : '';
  return { email: email, role: role === 'admin' || role === 'member' ? role : '' };
}

function allowed_(who, need) {
  if (who.role === 'admin') return true;
  if (need === 'admin') return false;
  if (who.role === 'member') return true;
  return need === 'reader' && setting_('public') === 'yes';
}

function tidyEmail_(s) { return String(s).trim().toLowerCase(); }

/**
 * Returns the email in a Google sign-in, or refuses it. The signature must be Google's, and
 * the sign-in must be made for this site (aud) and for this tree (nonce). The site sets the
 * nonce from the address it is about to send the sign-in to, so the owner of another tree
 * cannot reuse a visitor's sign-in here.
 */
function identify_(token) {
  var tree = treeCode_();
  if (!CLIENT_ID || !tree) throw fail_('not_set_up');
  var parts = token.split('.'), head, t;
  if (parts.length !== 3) throw fail_('bad_sign_in');
  try { head = JSON.parse(text64_(parts[0])); t = JSON.parse(text64_(parts[1])); } catch (e) { throw fail_('bad_sign_in'); }
  if (head.alg !== 'RS256' || !signedByGoogle_(parts[0] + '.' + parts[1], parts[2], head.kid)) throw fail_('bad_sign_in');
  if (t.iss !== 'https://accounts.google.com' && t.iss !== 'accounts.google.com') throw fail_('bad_sign_in');
  if (t.aud !== CLIENT_ID) throw fail_('bad_sign_in');
  if (!(Number(t.exp) * 1000 > Date.now())) throw fail_('sign_in_expired');
  if (t.email_verified !== true || !t.email) throw fail_('bad_sign_in');
  if (t.nonce !== tree) throw fail_('sign_in_for_another_tree');
  return tidyEmail_(t.email);
}

/** RSA signature check (RS256): signature^e mod n must be exactly the padded hash of the text. */
function signedByGoogle_(text, signature, kid) {
  var key = googleKey_(kid), sig;
  if (!key) return false;
  try { sig = hex_(bytes64_(signature)); } catch (e) { return false; }
  var n = BigInt('0x' + hex_(bytes64_(key.n))), e = BigInt('0x' + hex_(bytes64_(key.e))), s = BigInt('0x' + (sig || '0')), r = BigInt(1);
  if (s >= n) return false;
  for (var b = s; e > BigInt(0); e = e / BigInt(2)) { if (e % BigInt(2) === BigInt(1)) r = r * b % n; b = b * b % n; }
  var size = n.toString(16).length, hash = hex_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, text));
  var tail = '003031300d060960864801650304020105000420' + hash, want = '0001';
  while (want.length + tail.length < size) want += 'ff';
  return r.toString(16) === (want + tail).replace(/^0+/, '');
}

/** Google's public key with this id. Kept for an hour; asked for again when the id is new. */
function googleKey_(kid) {
  var cache = CacheService.getScriptCache(), kept = cache.get('googleKeys'), keys = kept ? JSON.parse(kept) : [];
  var find = function () { return keys.filter(function (k) { return k.kid === kid && k.kty === 'RSA'; })[0]; };
  if (find()) return find();
  if (cache.get('askedGoogle')) return undefined; // made-up ids must not make us ask Google each time
  keys = JSON.parse(UrlFetchApp.fetch('https://www.googleapis.com/oauth2/v3/certs').getContentText()).keys;
  cache.put('googleKeys', JSON.stringify(keys), 3600); cache.put('askedGoogle', '1', 30);
  return find();
}

function bytes64_(s) { while (s.length % 4) s += '='; return Utilities.base64DecodeWebSafe(s); }
function text64_(s) { return Utilities.newBlob(bytes64_(s)).getDataAsString('UTF-8'); }
function hex_(bytes) { return bytes.map(function (b) { return ('0' + (b & 255).toString(16)).slice(-2); }).join(''); }

/** SHA-256 of this script's own deployment id, taken from the address in the Settings tab. */
function treeCode_() {
  var id = deployment_(setting_('address'));
  return id ? hex_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, id)) : '';
}
function deployment_(address) {
  var m = String(address).trim().match(/^https:[/][/]script[.]google[.]com[/](?:a[/]macros[/][^/]+|macros)[/]s[/]([A-Za-z0-9_-]+)[/]exec$/);
  return m ? m[1] : '';
}

/* ---------- what the site shows ---------- */

function view_(t, who) {
  var full = function (fields) { return function (r) { var o = {}; fields.forEach(function (f) { if (r[f] !== '') o[f] = r[f]; }); return o; }; };
  var s = {}; t.Settings.forEach(function (r) { s[r.key] = r.value; });
  var out = { photos: true, smalls: true, contact: true, drawAs: true, title: s.title, family: s.family, root: s.root, role: who.role, calendar: /ه/.test(s.calendar || '') ? 'h' : 'g',
    people: t.People.map(full(TABS.People)), marriages: t.Marriages.map(full(TABS.Marriages)) };
  if (!who.role) out.people.forEach(function (p) { delete p.phones; delete p.links; }); // a public tree never gives these to visitors
  if (who.role === 'admin') out.waiting = waiting_().length;
  if (who.role && s.cloning === 'yes') out.clone = s.clonePhotos === 'yes' ? 'photos' : 'yes';
  if (out.clone && s.clonePhones === 'yes') out.clonePhones = true;
  return out;
}

/* ---------- changing the tree ---------- */

/**
 * op is one of:
 *   { kind: 'edit', person, changes, before }        before: the values the user saw
 *   { kind: 'add', relation: 'child', of, other, changes }
 *   { kind: 'add', relation: 'spouse' | 'parent', of, existing | changes, from, fromHijri }
 *   { kind: 'delete', person }
 *   { kind: 'marriage', marriage, changes, before }   without a number: { husband, wife } are recorded as married
 *   { kind: 'unmarry', marriage }
 * Returns what to write: [{ tab, key, row }], where row null removes it. Nothing is written here.
 */
function plan_(op, t) {
  var get = function (id) { var p = find_(t, 'People', id); if (!p) throw fail_('no_such_person'); return p; };
  var puts = [];
  if (op.kind === 'edit') {
    var p = get(op.person);
    return [{ tab: 'People', key: p.id, row: merge_(p, clean_(op.changes, EDITABLE), op.before || {}) }];
  }
  if (op.kind === 'marriage' || op.kind === 'unmarry') {
    var m = op.marriage ? find_(t, 'Marriages', op.marriage) : null;
    if (op.marriage && !m || !op.marriage && op.kind === 'unmarry') throw fail_('no_such_marriage');
    if (op.kind === 'unmarry') {
      if (t.People.some(function (x) { return x.father === m.husband && x.mother === m.wife; })) throw fail_('marriage_has_children');
      return [{ tab: 'Marriages', key: m.id, row: null }];
    }
    var facts = clean_(op.changes, TABS.Marriages.slice(3));
    if (m) return [{ tab: 'Marriages', key: m.id, row: merge_(m, facts, op.before || {}) }];
    unmarried_(t, op.husband, op.wife);
    var made = nextId_(t, 'Marriages');
    var couple = { id: made, husband: get(op.husband).id, wife: get(op.wife).id }; TABS.Marriages.slice(3).forEach(function (f) { couple[f] = facts[f] || ''; });
    return [{ tab: 'Marriages', key: made, row: couple }];
  }
  if (op.kind === 'delete') {
    var d = get(op.person);
    if (t.People.some(function (x) { return x.father === d.id || x.mother === d.id; })) throw fail_('has_children', d.id);
    t.Marriages.forEach(function (m) { if (m.husband === d.id || m.wife === d.id) puts.push({ tab: 'Marriages', key: m.id, row: null }); });
    return puts.concat({ tab: 'People', key: d.id, row: null });
  }
  if (op.kind !== 'add') throw fail_('unknown_action');

  var of = get(op.of), someone;
  if (op.existing && op.relation !== 'child') someone = copy_(get(op.existing));
  else {
    someone = { id: nextId_(t, 'People') }; var given = clean_(op.changes, EDITABLE);
    EDITABLE.forEach(function (f) { someone[f] = given[f] || ''; });
    if (!/^[mf]$/.test(someone.gender)) throw fail_('gender_needed');
    someone.father = someone.mother = '';
    puts.push({ tab: 'People', key: someone.id, row: someone });
  }
  if (!of.gender && op.relation !== 'parent') throw fail_('gender_needed', of.id);
  if (op.relation === 'child') {
    someone[of.gender === 'f' ? 'mother' : 'father'] = of.id;
    if (op.other) someone[of.gender === 'f' ? 'father' : 'mother'] = get(op.other).id;
  } else if (op.relation === 'spouse') {
    var h = of.gender === 'f' ? someone.id : of.id, w = of.gender === 'f' ? of.id : someone.id;
    unmarried_(t, h, w);
    var mid = nextId_(t, 'Marriages');
    puts.push({ tab: 'Marriages', key: mid, row: { id: mid, husband: h, wife: w, from: dated_('from', short_(op.from)), fromHijri: dated_('fromHijri', short_(op.fromHijri)), to: '', toHijri: '', note: '' } });
  } else if (op.relation === 'parent') {
    var side = someone.gender === 'f' ? 'mother' : 'father', child = copy_(of);
    if (!someone.gender) throw fail_('gender_needed', someone.id);
    if (of[side]) throw fail_('has_parent', of.id);
    child[side] = someone.id; puts.push({ tab: 'People', key: of.id, row: child });
    /* A father above the first ancestor becomes the first ancestor. */
    if (side === 'father' && find_(t, 'Settings', 'root').value === of.id) { var top = copy_(find_(t, 'Settings', 'root')); top.value = someone.id; puts.push({ tab: 'Settings', key: 'root', row: top }); }
  } else throw fail_('unknown_action');
  return puts;
}

function unmarried_(t, husband, wife) {
  if (t.Marriages.some(function (m) { return m.husband === String(husband) && m.wife === String(wife); })) throw fail_('already_married');
}

/** The row with the changes in it. Refused when a value is no longer the one the user saw. */
function merge_(old, changes, saw) {
  var row = copy_(old), any = false;
  Object.keys(changes).forEach(function (f) {
    if (changes[f] === old[f]) return;
    if (String(saw[f] === undefined ? '' : saw[f]) !== old[f]) throw fail_('changed_meanwhile', old.id);
    row[f] = changes[f]; any = true;
  });
  if (!any) throw fail_('nothing_to_change');
  return row;
}

/** Keeps only the fields that may be changed, as tidy text of a sane length. asIs: for values read from the sheet. */
function clean_(changes, fields, asIs) {
  var o = {};
  fields.forEach(function (f) {
    if (!changes || !Object.prototype.hasOwnProperty.call(changes, f)) return;
    var v = String(changes[f] === null ? '' : changes[f]).trim();
    if (v.length > (LIMITS[f] || LIMITS.other)) throw fail_('too_long');
    o[f] = asIs ? v : listed_(f, dated_(f, v));
  });
  if (!Object.keys(o).length) throw fail_('nothing_to_change');
  return o;
}
function short_(v) { v = String(v === undefined || v === null ? '' : v).trim(); if (v.length > LIMITS.other) throw fail_('too_long'); return v; }

/** A date for its own column: without the calendar's sign, which the column already says. Refused when the sign is the other calendar's. */
function dated_(field, v) {
  var own = field.replace(/Hijri$/, ''), hijri = own !== field;
  if (DATES.indexOf(own) < 0) return v;
  if ((hijri ? /[\d٠-٩]\s*(?:ق\s*[.]?\s*)?م(?![\u0621-\u064A])/ : /[\d٠-٩]\s*(?:ق\s*[.]?\s*)?(?:هـ|ه)(?![\u0621-\u064A])/).test(v)) throw fail_('wrong_calendar');
  return v.replace(hijri ? /([\d٠-٩])\s*(?:هـ|ه)$/ : /([\d٠-٩])\s*م$/, '$1');
}

/** Phones or links, tidied. Refused when one of them is not what it should be. */
function listed_(field, v) {
  var l = LISTS[field]; if (!l) return v;
  var all = v.split('\n').map(function (x) { return x.trim(); }).filter(Boolean);
  if (all.length > l.most) throw fail_('too_long');
  return all.map(function (x) {
    var at = x.indexOf('|'), own = (at < 0 ? x : x.slice(0, at)).trim(), label = at < 0 ? '' : x.slice(at + 1).trim();
    if (field === 'phones') own = latin_(own).replace(/\s+/g, ' ');
    if (!l.fits.test(own)) throw fail_(l.wrong);
    if (label.length > LIMITS.label) throw fail_('too_long');
    return own + (label ? ' | ' + label : '');
  }).join('\n');
}

/** The whole of what would be kept must make sense, whatever the change was. */
function validate_(t) {
  var by = {};
  t.People.forEach(function (p) {
    if (by[p.id]) throw fail_('duplicate_id', p.id); by[p.id] = p;
    if (!p.name) throw fail_('name_needed', p.id);
    if (!/^[mf]?$/.test(p.gender)) throw fail_('gender_needed', p.id);
  });
  t.People.forEach(function (p) {
    if (p.father && (!by[p.father] || by[p.father].gender === 'f')) throw fail_('no_such_father', p.id);
    if (p.mother && (!by[p.mother] || by[p.mother].gender === 'm')) throw fail_('no_such_mother', p.id);
  });
  t.Marriages.forEach(function (m) {
    if (!by[m.husband] || !by[m.wife] || by[m.husband].gender === 'f' || by[m.wife].gender === 'm') throw fail_('bad_marriage', m.husband);
  });
  if (!by[find_(t, 'Settings', 'root').value]) throw fail_('is_root');
  if (!t.Members.some(function (m) { return m.role === 'admin'; })) throw fail_('last_admin');
  /* Nobody is their own ancestor: take away people whose parents are all taken away, until none is left. */
  var left = t.People.slice(), gone = {}, n;
  do {
    n = left.length;
    left = left.filter(function (p) { if ((p.father && !gone[p.father]) || (p.mother && !gone[p.mother])) return true; gone[p.id] = true; return false; });
  } while (left.length && left.length < n);
  if (left.length) throw fail_('parent_loop', left[0].id);
}

/* ---------- years ---------- */

/**
 * The years a text may mean, as [earliest, latest] in the Gregorian calendar, or null when it
 * holds none. Dates are free text: "1951", "12/3/1951", "١٣٧٠", "نحو 1900", "1950 أو 1951".
 * hijri: which calendar a number without a sign is in.
 */
function years_(text, hijri) {
  var s = latin_(text), from = Infinity, to = -Infinity, m, rough = /نحو|حوالي|حوالى|تقريبا|تقريب|قرابة|[~؟?]/g;
  var alone = /^\d{1,2}$/.test(s.replace(rough, '').trim()); // "11" by itself is a year; in "12/3" it is a day
  var find = /(?<!\d)(\d{1,4})(?!\d)\s*(ق\s*[.]?\s*)?(هـ|ه|م)?(?![\u0621-\u064A])/g;
  while ((m = find.exec(s))) {
    if (m[1].length < 3 && !m[3] && !alone) continue; // a day or a month
    var y = m[2] && m[3] ? 1 - Number(m[1]) : Number(m[1]), first = y, last = y;
    if (m[3] ? m[3] !== 'م' : hijri) { first = Math.floor(hijriStart_(y) - 0.01); last = Math.floor(hijriStart_(y + 1) + 0.01); }
    from = Math.min(from, first); to = Math.max(to, last);
  }
  if (from > to) return null;
  return s.search(rough) >= 0 ? [from - 10, to + 10] : [from, to];
}
/** When a Hijri year starts, as a Gregorian year with a fraction. Right to a few days. */
function hijriStart_(h) { return 622.543 + (h - 1) * 0.970224; }

/** What is known of a row's date from both its columns. differ: they cannot be the same date. */
function date_(row, field) {
  var g = years_(row[field], false), h = years_(row[field + 'Hijri'], true);
  if (!g || !h) return { years: g || h };
  var both = [Math.max(g[0], h[0]), Math.min(g[1], h[1])];
  return both[0] <= both[1] ? { years: both } : { years: [Math.min(g[0], h[0]), Math.max(g[1], h[1])], differ: [g, h] };
}

/** A limit from the Settings tab: null when it is switched off, the usual one when the row is missing or is not a number. */
function limit_(t, key) {
  var r = find_(t, 'Settings', key), v = r ? latin_(r.value).trim() : null;
  return v === '' ? null : /^\d+$/.test(v) ? Number(v) : UNLIKELY[key];
}
function latin_(s) { return String(s).replace(/[٠-٩]/g, function (d) { return '٠١٢٣٤٥٦٧٨٩'.indexOf(d); }); }

/**
 * The first and last year each person can have been born in, as `least` and `last`: their own birth
 * when it is known, otherwise what their ancestors' years allow. by: people by id. most: the limits.
 */
function bounds_(people, by, most) {
  var rows = {}, set = {}; people.forEach(function (p) { rows[p.id] = p; });
  var life = most.maxLife === null ? Infinity : most.maxLife, late = most.maxMotherAge === null ? Infinity : most.maxMotherAge;
  /* The last year someone can have a child in. A father may die before the birth. */
  var lastChild = function (x, isMother) { return isMother ? Math.min(x.died ? x.died[1] : Infinity, x.last + Math.min(late, life)) : Math.min(x.died ? x.died[1] : Infinity, x.last + life) + 1; };
  var find = function (id) {
    var p = by[id]; if (!p || set[id]) return p;
    set[id] = true; p.least = p.born ? p.born[0] : -Infinity; p.last = p.born ? p.born[1] : Infinity; // set first: a loop typed in the sheet must not hang us
    [[rows[id].father, false], [rows[id].mother, true]].forEach(function (x) {
      var parent = find(x[0]); if (!parent || p.born) return;
      p.least = Math.max(p.least, parent.least + (most.minParentAge || 0)); p.last = Math.min(p.last, lastChild(parent, x[1]));
    });
    if (!p.born && p.died) p.last = Math.min(p.last, p.died[1]);
    return p;
  };
  people.forEach(function (p) { find(p.id); });
  return lastChild;
}

/** Everything about the years that cannot be. Each has a key that holds the years too, so a change is judged only by what it adds. */
function impossible_(t) {
  var list = {}, by = {}, now = new Date(Date.now() + 864e5).getUTCFullYear(), most = {};
  Object.keys(UNLIKELY).forEach(function (k) { most[k] = limit_(t, k); });
  t.People.forEach(function (p) { by[p.id] = { id: p.id, born: date_(p, 'born').years, died: date_(p, 'died').years }; });
  var add = function (code, person, a, b, limit) { list[[code, person, a, b].join('|')] = { code: code, person: person, limit: limit }; };
  var before = function (a, b) { return a && b && a[1] < b[0]; };
  /* Certain only: the least and the most years there can be between two dates. Null when one is unknown or they are the wrong way round. */
  var age = function (born, then) { return born && then && then[1] > born[0] ? { least: then[0] - born[1], most: then[1] - born[0] } : null; };
  var alive = function (x, then) {
    var a = then && then[0] > now ? null : age(x && x.born, then); // a year to come has its own refusal
    if (a && most.maxLife !== null && a.least > most.maxLife) add('lived_too_long', x.id, x.born, then, most.maxLife);
    return a;
  };
  var agree = function (row, field, person) { var d = date_(row, field).differ; if (d) add('calendars_differ', person, field + row.id, d); };
  var lastChild = bounds_(t.People, by, most), life = most.maxLife === null ? Infinity : most.maxLife;
  /* Even at the most, x was younger than this at that time. more: years to allow after it. */
  var under = function (x, then, years, more) { return Boolean(x && then && then[1] + (more || 0) - x.least < years); };
  /* The same refusal, but when a birth was worked out from older generations it is the generations that are too close. */
  var close = function (code, person, x, b, limit) { var made = !x.born; add(made ? 'generations_close' : code, person, [x.least], b, made ? old : limit); };
  var old = most.minParentAge || 0;
  t.People.forEach(function (row) {
    agree(row, 'born', row.id); agree(row, 'died', row.id);
    var p = by[row.id], father = by[row.father], mother = by[row.mother];
    [p.born, p.died].forEach(function (y) { if (y && y[0] > now) add('year_in_future', p.id, y); });
    alive(p, p.died);
    [father, mother].forEach(function (x) {
      var a = alive(x, p.born); if (!a) return;
      if (most.minParentAge !== null && a.most < most.minParentAge) add('parent_too_young', p.id, x.born, p.born, most.minParentAge);
      if (x === mother && most.maxMotherAge !== null && a.least > most.maxMotherAge) add('mother_too_old', p.id, x.born, p.born, most.maxMotherAge);
    });
    if (before(p.died, p.born)) add('died_before_born', p.id, p.died, p.born);
    [father, mother].forEach(function (x) { if (x && p.born && x.born && p.born[1] <= x.born[0]) add('born_before_parent', p.id, p.born, x.born); });
    if (mother && before(mother.died, p.born)) add('born_after_mother', p.id, mother.died, p.born);
    if (father && father.died && before([0, father.died[1] + 1], p.born)) add('born_after_father', p.id, father.died, p.born);
    /* The same without the child's birth: a parent who died too young, or before the other was old enough. A father may die before the birth. */
    [father, mother].forEach(function (x) { if (x && (!p.born || !x.born) && under(x, p.born || p.died, old)) close('parent_too_young', p.id, x, p.born || p.died, old); });
    if (under(father, father && father.died, old, 1)) close('parent_died_young', father.id, father, father.died, old);
    if (under(mother, mother && mother.died, old)) close('parent_died_young', mother.id, mother, mother.died, old);
    var young = father && mother && (under(father, mother.died, old) ? father : under(mother, father.died, old, 1) ? mother : null);
    if (young) close('parents_apart', p.id, young, young === father ? mother.died : father.died, old);
    /* And the other way: too long after an older generation for the people between to have filled the time. */
    [father, mother].forEach(function (x) { if (x && !x.born && p.born && p.born[0] > lastChild(x, x === mother)) add('generations_far', p.id, [x.last], p.born); });
    if (!p.born && p.died && p.died[0] > p.last + life) add('generations_far', p.id, [p.last], p.died);
  });
  t.Marriages.forEach(function (m) {
    agree(m, 'from', m.husband); agree(m, 'to', m.husband);
    var from = date_(m, 'from').years, to = date_(m, 'to').years;
    if (before(to, from)) add('marriage_ends_first', m.husband, to, from);
    [from, to].forEach(function (y) {
      if (y && y[0] > now) add('year_in_future', m.husband, y, m.wife);
      [by[m.husband], by[m.wife]].forEach(function (x) {
        if (before(y, x.born)) add('married_before_born', x.id, y, x.born);
        if (before(x.died, y)) add('married_after_died', x.id, y, x.died);
        alive(x, y);
        if (under(x, y, most.minMarriageAge || 0)) close('married_too_young', x.id, x, y, most.minMarriageAge);
        if (!x.born && y && y[0] > x.last + life) add('generations_far', x.id, [x.last], y);
      });
    });
    /* The same without a year for the marriage: both must have been old enough while both were alive. */
    var h = by[m.husband], w = by[m.wife], ready = most.minMarriageAge || 0;
    [h, w].forEach(function (x) { if (under(x, x.died, ready)) close('spouse_died_young', x.id, x, x.died, ready); });
    var late = under(h, w.died, ready) ? h : under(w, h.died, ready) ? w : null;
    if (late) close('spouses_apart', h.id, late, late === h ? w.died : h.died, ready);
  });
  return list;
}

/** Refuses a change that brings in an impossible year. One that was in the sheet already does not stop other work. */
function refuseNew_(known, t) {
  var now = impossible_(t);
  Object.keys(now).forEach(function (k) { if (!Object.prototype.hasOwnProperty.call(known, k)) throw fail_(now[k].code, now[k].person, now[k].limit); });
}

/** Checks the result in memory first, then writes it and its history. Returns the change's number. */
function apply_(puts, t, who, what) {
  var undoing = puts.some(function (p) { return Object.prototype.hasOwnProperty.call(p, 'expect'); }), known = undoing ? null : impossible_(t);
  var at = index_(t), removed = new Set();
  var steps = puts.map(function (p) {
    var old = at.get(p.tab, p.key), before = old ? copy_(old) : null;
    if (Object.prototype.hasOwnProperty.call(p, 'expect') && pack_(p.tab, before) !== (p.expect && pack_(p.tab, JSON.parse(p.expect)))) throw fail_('changed_meanwhile', p.key);
    if (!p.row) { removed.add(old); at.put(p.tab, p.key, undefined); }
    else if (old) TABS[p.tab].forEach(function (f) { old[f] = p.row[f]; });
    else { var fresh = copy_(p.row); t[p.tab].push(fresh); at.put(p.tab, p.key, fresh); old = fresh; }
    return { tab: p.tab, key: p.key, before: pack_(p.tab, before), after: pack_(p.tab, p.row), old: old, row: p.row };
  });
  if (removed.size) steps.forEach(function (s) { if (!s.row && !removed.has(s.tab)) { removed.add(s.tab); t[s.tab] = t[s.tab].filter(function (r) { return !removed.has(r); }); } });
  validate_(t);
  if (known) refuseNew_(known, t); // an undo only puts back what was accepted before
  if (puts.some(function (p) { return p.tab === 'People'; })) heads_();
  var number = String(rows_('History').reduce(function (m, r) { return Math.max(m, Number(r.change) || 0); }, 0) + 1), when = new Date().toISOString();
  var made = {}, changed = {}, gone = {}; // together for each tab: a merge can have a thousand rows, and one by one they would take minutes
  steps.forEach(function (s) { var to = !s.row ? gone : s.old.row_ ? changed : made, l = to[s.tab] = to[s.tab] || []; if (l.indexOf(s.old) < 0) l.push(s.old); });
  Object.keys(changed).forEach(function (tab) { writeAll_(tab, changed[tab]); });
  Object.keys(made).forEach(function (tab) { appendAll_(tab, made[tab]); });
  Object.keys(gone).forEach(function (tab) { deleteAll_(tab, gone[tab]); });
  appendAll_('History', steps.map(function (s) {
    return { change: number, when: when, by: who.email, what: what, tab: s.tab, key: s.key, before: s.before, after: s.after, undone: '' };
  }));
  return number;
}

function change_(req, who) {
  return locked_(function () {
    var op = req.op || {};
    withPhoto_(op, who, function () { var t = load_(); apply_(plan_(op, t), t, who, op.kind === 'add' ? 'add' : op.kind); });
    return { tree: view_(load_(), who) };
  });
}

/* ---------- suggestions ---------- */

function waiting_() { return rows_('Suggestions').filter(function (s) { return s.status === 'waiting'; }); }

function suggest_(req, who) {
  return locked_(function () {
    var op = req.op || {};
    if (op.kind !== 'edit' && op.kind !== 'add') throw fail_('not_allowed');
    if (waiting_().filter(function (s) { return s.by === who.email; }).length >= LIMITS.waiting) throw fail_('too_many');
    return withPhoto_(op, who, function () {
      var t = load_(); apply_dry_(plan_(op, t), t);
      /* Only the parts plan_ reads are kept. */
      var keep = {}; ['kind', 'person', 'relation', 'of', 'other', 'existing', 'from', 'fromHijri'].forEach(function (k) { if (op[k]) keep[k] = short_(op[k]); });
      if (op.changes) keep.changes = clean_(op.changes, EDITABLE);
      if (op.kind === 'edit') keep.before = clean_(op.before, EDITABLE, true);
      var id = String(rows_('Suggestions').reduce(function (m, r) { return Math.max(m, Number(r.id) || 0); }, 0) + 1);
      append_('Suggestions', { id: id, when: new Date().toISOString(), by: who.email, op: JSON.stringify(keep), status: 'waiting', decidedBy: '', decidedAt: '' });
      return { suggestion: id };
    });
  });
}
function apply_dry_(puts, t) {
  var known = impossible_(t);
  puts.forEach(function (p) {
    var old = find_(t, p.tab, p.key);
    if (old) TABS[p.tab].forEach(function (f) { old[f] = p.row[f]; }); else t[p.tab].push(copy_(p.row));
  });
  validate_(t);
  refuseNew_(known, t);
}

/** The waiting suggestions, each with the values the tree holds now for what it would change. */
function suggestions_() {
  var t = load_();
  return waiting_().map(function (s) {
    var op = JSON.parse(s.op), p = op.kind === 'edit' ? find_(t, 'People', op.person) : null, now = {};
    if (p) Object.keys(op.changes).forEach(function (f) { now[f] = p[f]; });
    return { id: s.id, when: s.when, by: s.by, op: op, now: now };
  });
}

function decide_(req, who) {
  return locked_(function () {
    var s = waiting_().filter(function (x) { return x.id === String(req.suggestion); })[0];
    if (!s) throw fail_('not_waiting');
    if (req.approve === true) {
      var t = load_(), op = JSON.parse(s.op);
      if (op.kind === 'edit') op.before = req.now || {}; // what the admin was looking at when approving
      apply_(plan_(op, t), t, who, 'suggestion ' + s.id + ' by ' + s.by);
    } else dropPhoto_((JSON.parse(s.op).changes || {}).photo); // declined: nobody will need it
    s.status = req.approve === true ? 'approved' : 'declined'; s.decidedBy = who.email; s.decidedAt = new Date().toISOString();
    write_('Suggestions', s.row_, s);
    return { tree: view_(load_(), who) };
  });
}

/* ---------- photos ---------- */

/**
 * Runs fn with the change's new picture already stored and its number in the change instead. Nothing stays behind
 * when fn refuses. A change may bring a picture or remove one, never name one that is already here.
 */
function withPhoto_(op, who, fn) {
  var c = op.changes, given = c && Object.prototype.hasOwnProperty.call(c, 'photo') ? String(c.photo) : '';
  if (!given) return fn();
  var small = String(op.small || '');
  if (op.kind !== 'edit' || !picture_(given) || small && !small_(small)) throw fail_('bad_photo');
  photoPlace_();
  c.photo = Utilities.getUuid();
  append_('Photos', { id: c.photo, person: short_(op.person), when: new Date().toISOString(), by: who.email, picture: given, small: small });
  try { return fn(); } catch (e) { dropPhoto_(c.photo); throw e; }
}

function picture_(text) { return text.length <= LIMITS.picture && /^data:image[/]jpeg;base64,[/]9j[/][A-Za-z0-9+/]+={0,2}$/.test(text); }
function small_(text) { return text.length <= LIMITS.small && picture_(text); }

/** Trees from before photos have neither the heading nor the tab. */
function photoPlace_() {
  heads_(); ownTab_('Photos');
}
/** Writes the headings of the People columns that a tree made earlier lacks. */
function heads_() {
  rows_('People'); // one of them may be taken by something else: then this refuses before anything is written
  var more = TABS.People.slice(FIRST_HEADS); sheet_('People').getRange(1, FIRST_HEADS + 1, 1, more.length).setValues([more]);
}
/** Adds a tab that older trees lack. Refused when the admin has a tab of their own with that name. */
function ownTab_(n) {
  if (!sheet_(n)) return makeTab_(n);
  var last = TABS[n].length, head = sheet_(n).getRange(1, 1, 1, last).getDisplayValues()[0], older = n === 'Photos' && head[last - 1] === ''; // from before the tiny copies
  if (older) head[last - 1] = 'small';
  if (head.join() !== TABS[n].join()) throw fail_('wrong_columns', undefined, n);
  if (older) sheet_(n).getRange(1, last, 1, 1).setValues([['small']]);
}

/** The row of a picture, or 0. */
function photoRow_(id) {
  var s = sheet_('Photos'), n = s ? s.getLastRow() - 1 : 0;
  if (!id || n < 1) return 0;
  var at = s.getRange(2, 1, n, 1).getValues().map(function (r) { return String(r[0]); }).indexOf(id);
  return at < 0 ? 0 : at + 2;
}
/** Every picture's number and whose it is, without the pictures themselves. */
function photoOwners_() {
  var s = sheet_('Photos'), n = s ? s.getLastRow() - 1 : 0;
  return n < 1 ? [] : s.getRange(2, 1, n, 2).getValues().map(function (r, i) { return { id: String(r[0]), person: String(r[1]), row_: i + 2 }; });
}
function dropPhoto_(id) { var r = photoRow_(id); if (r) sheet_('Photos').deleteRow(r); }

/** One picture. Only an admin sees one that is not in the tree: suggested, or replaced. */
function photo_(req, who) {
  var id = String(req.photo || '');
  if (who.role !== 'admin' && !rows_('People').some(function (p) { return p.photo === id; })) throw fail_('no_photo');
  var r = photoRow_(id); if (!r) throw fail_('no_photo');
  var found = sheet_('Photos').getRange(r, 1, 1, TABS.Photos.length).getValues()[0];
  if (String(found[0]) !== id) throw fail_('busy'); // a row above it was removed just now
  return { photo: id, picture: String(found[4]) };
}

/** The tiny copies of these pictures, for those in the tree. missing: pictures without one yet; an admin's browser makes them. */
function smalls_(req, who) {
  var out = { photos: {}, missing: [] }, wanted = {}, s = sheet_('Photos'), n = s ? s.getLastRow() - 1 : 0;
  (Array.isArray(req.photos) ? req.photos : []).forEach(function (id) { wanted[String(id)] = true; });
  var inTree = {}; rows_('People').forEach(function (p) { if (p.photo && wanted[p.photo]) inTree[p.photo] = true; });
  if (n < 1) return out;
  var ids = s.getRange(2, 1, n, 1).getValues(), small = s.getRange(2, TABS.Photos.length, n, 1).getValues();
  ids.forEach(function (r, i) {
    var id = String(r[0]), x = String(small[i][0]); if (!inTree[id]) return;
    if (small_(x)) out.photos[id] = x; else if (who.role === 'admin') out.missing.push(id);
  });
  return out;
}
/** Adds tiny copies where there are none. One that is here is never replaced. */
function addSmalls_(req) {
  return locked_(function () {
    ownTab_('Photos'); var at = TABS.Photos.length, added = 0;
    (Array.isArray(req.photos) ? req.photos : []).slice(0, BATCH).forEach(function (x) {
      var r = photoRow_(String(x && x.id)); if (!r) return;
      if (!small_(String(x.small))) throw fail_('bad_photo');
      var cell = sheet_('Photos').getRange(r, at, 1, 1); if (String(cell.getValues()[0][0])) return;
      cell.setValues([[text_(x.small)]]); added++;
    });
    return { added: added };
  });
}

/* ---------- settings the admin changes on the site ---------- */

var SWITCHES = ['cloning', 'clonePhotos', 'clonePhones', 'public'];
function settings_() { var o = {}; SWITCHES.forEach(function (k) { o[k] = setting_(k) === 'yes'; }); return o; }
function changeSetting_(req, who) {
  return locked_(function () {
    var key = String(req.key), t = load_(), old = find_(t, 'Settings', key), value = req.on === true ? 'yes' : 'no';
    if (SWITCHES.indexOf(key) < 0) throw fail_('unknown_action');
    if ((old ? old.value : 'no') !== value) apply_([{ tab: 'Settings', key: key, row: { key: key, value: value, note: old ? old.note : NOTES[key] } }], t, who, 'setting');
    return { tree: view_(load_(), who), settings: settings_() };
  });
}

/* ---------- cloning: the tree that is copied ---------- */

function mayCopy_() { if (setting_('cloning') !== 'yes') throw fail_('clone_off'); }

/** The people of a branch: the person, all their descendants, everyone those married, and the line of fathers above. top: the first of that line. */
function branch_(t, id) {
  var by = {}, kids = {}, down = {}, keep = {}, queue = [id], top = id;
  t.People.forEach(function (p) { by[p.id] = p; [p.father, p.mother].forEach(function (x) { if (x) (kids[x] = kids[x] || []).push(p.id); }); });
  if (!by[id]) throw fail_('no_such_person');
  while (queue.length) { var x = queue.pop(); if (!down[x]) { down[x] = keep[x] = true; queue = queue.concat(kids[x] || []); } }
  t.Marriages.forEach(function (m) { if (down[m.husband] || down[m.wife]) keep[m.husband] = keep[m.wife] = true; });
  t.People.forEach(function (p) { if (down[p.father] || down[p.mother]) [p.father, p.mother].forEach(function (x) { if (x) keep[x] = true; }); });
  for (var f = by[id].father; f && by[f]; f = by[f].father) { keep[f] = true; top = f; }
  return { keep: keep, top: top };
}

/** This tree's own number, made when it is first needed. */
function identity_() { var v = setting_('identity'); if (!v) { v = Utilities.getUuid(); append_('Settings', { key: 'identity', value: v, note: NOTES.identity }); } return v; }
function origins_() { var o = {}; if (sheet_('Origins')) rows_('Origins').forEach(function (r) { o[r.id] = r.origin; }); return o; }

/** Everything of the tree, or of one person's branch, for a tree of the asker's own. Members, suggestions and history are never given. */
function copyOut_(req, who) {
  return locked_(function () {
    mayCopy_();
    var t = load_(), root = setting_('root'), id = req.person ? short_(req.person) : '', b = id ? branch_(t, id) : null, first = b ? b.top : root;
    var inside = function (x) { return x && (!b || b.keep[x]) ? x : ''; }, identity = identity_(), from = origins_(), photos = setting_('clonePhotos') === 'yes', phones = setting_('clonePhones') === 'yes';
    var out = {
      root: first, family: first === root ? setting_('family') : find_(t, 'People', first).surname,
      people: t.People.filter(function (p) { return inside(p.id); }).map(function (p) {
        var o = { origin: from[p.id] || identity + ':' + p.id };
        TABS.People.forEach(function (f) { if (p[f] !== '') o[f] = p[f]; });
        o.father = inside(p.father); o.mother = inside(p.mother); if (!photos) delete o.photo; if (!phones) delete o.phones;
        return o;
      }),
      marriages: t.Marriages.filter(function (m) { return inside(m.husband) && inside(m.wife); }).map(function (m) { var o = {}; TABS.Marriages.forEach(function (f) { o[f] = m[f]; }); return o; })
    };
    note_(who, id ? 'copy ' + id : 'copy');
    return out;
  });
}

/** Several pictures at once. Only those in the tree. */
function copyPhotos_(req) {
  mayCopy_(); if (setting_('clonePhotos') !== 'yes') throw fail_('clone_off');
  return pictures_(req);
}
function pictures_(req) {
  var wanted = {}; (Array.isArray(req.photos) ? req.photos : []).slice(0, BATCH).forEach(function (id) { wanted[String(id)] = true; });
  return rows_('People').filter(function (p) { return p.photo && wanted[p.photo]; }).map(function (p) {
    var r = photoRow_(p.photo), found = r ? sheet_('Photos').getRange(r, 1, 1, TABS.Photos.length).getValues()[0] : [];
    return { id: p.photo, picture: String(found[0]) === p.photo ? String(found[4]) : '', small: String(found[5] || '') };
  }).filter(function (x) { return x.picture; });
}
var BATCH = 20;

/** A line in the history that changes nothing in the tree, so there is nothing to undo. */
function note_(who, what) {
  var number = rows_('History').reduce(function (m, r) { return Math.max(m, Number(r.change) || 0); }, 0) + 1;
  append_('History', { change: number, when: new Date().toISOString(), by: who.email, what: what });
}

/* ---------- cloning: the new tree ---------- */

/**
 * new: nothing but its first ancestor, so a copy may go in. photos: a copy is in, and these of its pictures are still to come.
 * A person whose picture has not come yet already holds its number.
 */
function cloned_() {
  var t = load_(), from = setting_('copying');
  if (from) return { state: 'photos', from: from, people: t.People.length, photos: missing_(t) };
  return { state: t.People.length === 1 && !t.Marriages.length && !waiting_().length ? 'new' : 'used' };
}
function missing_(t) {
  var here = {}; photoOwners_().forEach(function (r) { here[r.id] = true; });
  return t.People.filter(function (p) { return p.photo && !here[p.photo]; }).map(function (p) { return p.photo; });
}

/** Puts a copy in. What comes was made by someone else's script, so all of it is checked. */
function paste_(req, who) {
  return locked_(function () {
    if (cloned_().state !== 'new') throw fail_('clone_used');
    var from = String(req.from), t = load_(), origins = [], photo = false;
    if (!/^[A-Za-z0-9_-]{10,200}$/.test(from) || !Array.isArray(req.people) || !Array.isArray(req.marriages)) throw fail_('bad_clone');
    var tidy = function (o, fields) {
      var row = {}; if (!o || !/^[^\s]{1,20}$/.test(String(o.id))) throw fail_('bad_clone');
      fields.forEach(function (f) { row[f] = String(o[f] === undefined || o[f] === null ? '' : o[f]); if (row[f].length > (LIMITS[f] || LIMITS.other)) throw fail_('bad_clone'); });
      return row;
    };
    t.People = req.people.map(function (p) {
      var row = tidy(p, TABS.People), origin = String(p.origin);
      if (row.photo && !PHOTO_ID.test(row.photo) || !ORIGIN.test(origin)) throw fail_('bad_clone');
      origins.push({ id: row.id, origin: origin }); photo = photo || Boolean(row.photo); return row;
    });
    t.Marriages = req.marriages.map(function (m) { return tidy(m, TABS.Marriages); });
    var root = find_(t, 'Settings', 'root'), family = find_(t, 'Settings', 'family'); root.value = short_(req.root); if (family) family.value = short_(req.family);
    validate_(t);
    heads_(); ownTab_('Origins'); if (photo) photoPlace_();
    append_('Settings', { key: 'copying', value: from, note: NOTES.copying });
    write_('Settings', root.row_, root); if (family) write_('Settings', family.row_, family);
    fill_('Origins', origins); fill_('Marriages', t.Marriages); fill_('People', t.People);
    note_(who, 'clone');
    return cloned_();
  });
}
/** Writes all of a tab's rows at once: one by one would take minutes. */
function fill_(tab, rows) {
  if (!rows.length) return;
  room_(sheet_(tab), rows.length + 1).getRange(2, 1, rows.length, TABS[tab].length).setValues(cells_(tab, rows));
}

/** Pictures of a copy. done: no more will come, so a person whose picture is missing has none. */
function pastePhotos_(req, who) {
  return locked_(function () {
    var c = cloned_(), t = load_(), when = new Date().toISOString(); if (c.state !== 'photos') throw fail_('clone_used');
    (Array.isArray(req.photos) ? req.photos : []).forEach(function (x) {
      var id = String(x && x.id), at = c.photos.indexOf(id); if (at < 0) return; // here already
      if (!picture_(String(x.picture))) throw fail_('bad_photo');
      append_('Photos', { id: id, person: t.People.filter(function (p) { return p.photo === id; })[0].id, when: when, by: who.email, picture: String(x.picture), small: small_(String(x.small)) ? String(x.small) : '' });
      c.photos.splice(at, 1);
    });
    if (req.done !== true) return c;
    t.People.forEach(function (p) { if (c.photos.indexOf(p.photo) >= 0) { p.photo = ''; write_('People', p.row_, p); } });
    sheet_('Settings').deleteRow(find_(t, 'Settings', 'copying').row_);
    return { state: 'used', people: t.People.length, photos: [] };
  });
}

/* ---------- merging: this tree takes what its admin chose from another tree of theirs ---------- */

var PHOTO_ID = /^[0-9a-f-]{36}$/, ORIGIN = /^[0-9a-f-]{36}:[^\s]{1,20}( [0-9a-f-]{36}:[^\s]{1,20}){0,14}$/, NEW = /^new:[^\s]{1,20}$/, WAITS = '(merge)';

/** All of the tree, for its admin to compare with another one. The site does the comparing; see site/js/merge.js. */
function whole_() {
  return locked_(function () {
    var t = load_(), identity = identity_(), from = origins_(), full = function (tab) { return t[tab].map(function (r) { var o = {}; TABS[tab].forEach(function (f) { if (r[f] !== '') o[f] = r[f]; }); return o; }); };
    var people = full('People'); people.forEach(function (p) { if (from[p.id]) p.origin = from[p.id]; });
    return { identity: identity, title: setting_('title'), family: setting_('family'), root: setting_('root'), people: people, marriages: full('Marriages') };
  });
}

/**
 * Pictures come before the merge that needs them, and are nobody's until then. want: the numbers of all that are needed;
 * the answer says which are not here yet. Those left by a merge that never came are removed.
 */
function mergePhotos_(req, who) {
  return locked_(function () {
    photoPlace_();
    var here = {}, want = Array.isArray(req.want) ? req.want.map(String) : null, used = {}; rows_('People').forEach(function (p) { used[p.photo] = true; });
    var all = photoOwners_(); all.forEach(function (r) { here[r.id] = true; });
    if (want) { deleteAll_('Photos', all.filter(function (r) { return r.person === WAITS && !used[r.id] && want.indexOf(r.id) < 0; })); return { need: want.filter(function (id) { return !here[id]; }) }; }
    (Array.isArray(req.photos) ? req.photos : []).slice(0, BATCH).forEach(function (x) {
      var id = String(x && x.id), small = String(x && x.small || ''); if (!PHOTO_ID.test(id) || !picture_(String(x.picture))) throw fail_('bad_photo');
      if (here[id]) return; here[id] = true;
      append_('Photos', { id: id, person: WAITS, when: new Date().toISOString(), by: who.email, picture: String(x.picture), small: small_(small) ? small : '' });
    });
    return {};
  });
}

/**
 * add: new people, [{ key: 'new:…', father, mother, facts, origin }]. edits: [{ id, changes, before }]. couples: [{ husband, wife, facts }].
 * marriages: [{ id, changes, before }]. origins: [{ id, origin }], for people who were confirmed to be the same.
 * A parent, husband or wife is a number here or the key of someone new. All of it is one change, so one undo takes it back.
 * What comes was read from another sheet, so each value is checked like one typed here.
 */
function mergeTree_(req, who) {
  return locked_(function () {
    var list = function (k) { if (!Array.isArray(req[k])) throw fail_('bad_merge'); return req[k]; }, adds = list('add'), edits = list('edits'), couples = list('couples'), marriages = list('marriages'), known = list('origins');
    ownTab_('Origins'); var t = load_(); t.Origins = rows_('Origins');
    var ids = {}, keys = {}, rows = {}, puts = [], photos = {}, next = Number(nextId_(t, 'People')), nextM = Number(nextId_(t, 'Marriages')), here = {}, pairs = {}, at = index_(t);
    photoOwners_().forEach(function (r) { here[r.id] = true; });
    adds.forEach(function (a) { var k = String(a && a.key); if (!NEW.test(k) || ids[k]) throw fail_('bad_merge'); ids[k] = String(next++); keys[ids[k]] = k; });
    var ref = function (v) { v = String(v || ''); if (!v) return ''; if (NEW.test(v)) { if (!ids[v]) throw fail_('bad_merge'); return ids[v]; } if (!at.get('People', v)) throw fail_('no_such_person', v); return v; };
    var named = function (who_, fn) { try { return fn(); } catch (e) { if (e.code && !e.person) e.person = who_; throw e; } };
    var some = function (facts, fields) { return Object.keys(facts || {}).length ? clean_(facts, fields) : {}; };
    var take = function (facts, id) { if (!facts.photo) return; if (!here[facts.photo]) throw fail_('no_photo'); photos[facts.photo] = id; };
    var from = function (v) { v = String(v); if (!ORIGIN.test(v)) throw fail_('bad_merge'); return v; };
    var origins = known.map(function (o) { if (!at.get('People', o && o.id)) throw fail_('no_such_person'); return { id: String(o.id), origin: from(o.origin) }; });
    adds.forEach(function (a) {
      named(a.key, function () {
        var row = { id: ids[a.key] }, f = some(a.facts, EDITABLE); EDITABLE.forEach(function (k) { row[k] = f[k] || ''; });
        row.father = ref(a.father); row.mother = ref(a.mother); take(f, row.id); rows[row.id] = row; origins.push({ id: row.id, origin: from(a.origin) });
      });
    });
    edits.forEach(function (e) {
      var p = at.get('People', e && e.id); if (!p) throw fail_('no_such_person'); if (rows[p.id]) throw fail_('bad_merge');
      named(p.id, function () {
        var c = clean_(e.changes, EDITABLE); ['father', 'mother'].forEach(function (s) { if (c[s]) c[s] = ref(c[s]); }); take(c, p.id); rows[p.id] = merge_(p, c, e.before || {});
      });
    });
    Object.keys(rows).forEach(function (id) { puts.push({ tab: 'People', key: id, row: rows[id] }); });
    couples.forEach(function (c) {
      var h = ref(c && c.husband), w = ref(c && c.wife); if (!h || !w) throw fail_('bad_merge'); if (pairs[h + ' ' + w]) return; pairs[h + ' ' + w] = true; unmarried_(t, h, w);
      var f = named(keys[h] || h, function () { return some(c.facts, TABS.Marriages.slice(3)); }), row = { id: String(nextM++), husband: h, wife: w }; TABS.Marriages.slice(3).forEach(function (k) { row[k] = f[k] || ''; });
      puts.push({ tab: 'Marriages', key: row.id, row: row });
    });
    marriages.forEach(function (e) {
      var m = find_(t, 'Marriages', e && e.id); if (!m) throw fail_('no_such_marriage'); if (pairs[m.id]) throw fail_('bad_merge'); pairs[m.id] = true;
      puts.push({ tab: 'Marriages', key: m.id, row: named(m.husband, function () { return merge_(m, clean_(e.changes, TABS.Marriages.slice(3)), e.before || {}); }) });
    });
    if (!puts.length) throw fail_('nothing_to_change');
    /* A father above the first ancestor becomes the first ancestor, and his own father after him. */
    var root = copy_(find_(t, 'Settings', 'root')), top = root.value, up = function (id) { return (rows[id] || find_(t, 'People', id) || {}).father; }, seen = {};
    if (rows[top] && !find_(t, 'People', top).father) while (up(top) && !seen[top]) { seen[top] = true; top = up(top); }
    if (top !== root.value) { root.value = top; puts.push({ tab: 'Settings', key: 'root', row: root }); }
    origins.forEach(function (o) { var old = at.get('Origins', o.id); if (!old || old.origin !== o.origin) puts.push({ tab: 'Origins', key: o.id, row: o }); });
    try { apply_(puts, t, who, ('merge ' + short_(req.title)).trim()); } catch (e) { if (keys[e.person]) e.person = keys[e.person]; throw e; }
    photoOwners_().forEach(function (r) { if (r.person === WAITS && photos[r.id]) sheet_('Photos').getRange(r.row_, 2, 1, 1).setValues([[text_(photos[r.id])]]); });
    return { tree: view_(load_(), who) };
  });
}

/* ---------- members ---------- */

function members_() { return rows_('Members').map(function (m) { return { email: m.email, role: m.role }; }); }

/** Invites someone, changes their role, or removes them when the role is empty. */
function member_(req, who) {
  return locked_(function () {
    var t = load_(), email = tidyEmail_(req.email), role = String(req.role || '');
    if (!/^[^\s@]+@[^\s@]+[.][^\s@]+$/.test(email) || email.length > LIMITS.other) throw fail_('bad_email');
    if (!/^(admin|member|)$/.test(role)) throw fail_('unknown_action');
    var old = t.Members.filter(function (m) { return tidyEmail_(m.email) === email; })[0];
    if (!old && !role) throw fail_('no_such_person');
    apply_([{ tab: 'Members', key: old ? old.email : email, row: role ? { email: old ? old.email : email, role: role } : null }], t, who, 'member');
    return members_();
  });
}

/* ---------- history ---------- */

/** The newest changes first, each with its rows. */
/**
 * newer: what stands in the way of an undo. It is the number of the later change to undo first, or 'sheet' when the
 * row was changed by hand. A change and its undo cancel each other, so neither is named: undoing an undo would only
 * bring the change back.
 */
function history_() {
  var list = [], by = {}, touched = {}, t = load_();
  var rows = rows_('History'); withOrigins_(t, rows);
  rows.forEach(function (r) {
    var k = r.tab + ' ' + r.key; if (r.tab) (touched[k] = touched[k] || []).unshift(r.change);
    if (!by[r.change]) { by[r.change] = { change: r.change, when: r.when, by: r.by, what: r.what, undone: r.undone, rows: [], fixed: FIXED.test(r.what) || undefined }; list.push(by[r.change]); }
    if (r.tab) by[r.change].rows.push({ tab: r.tab, key: r.key, before: r.before ? JSON.parse(r.before) : null, after: r.after ? JSON.parse(r.after) : null });
  });
  var stands = function (n, h) { // is the later change n still in force, seen from h?
    if (by[n].undone) return false;
    for (var odd = false, m; (m = /^undo (.+)$/.exec(by[n].what)) && Number(m[1]) > Number(h); n = m[1]) odd = !odd;
    return !odd;
  };
  var at = index_(t); list = list.reverse().slice(0, 100);
  list.filter(function (h) { return !h.undone; }).forEach(function (h) {
    h.rows.forEach(function (r) {
      if (pack_(r.tab, at.get(r.tab, r.key)) === pack_(r.tab, r.after)) return;
      var later = touched[r.tab + ' ' + r.key].filter(function (n) { return Number(n) > Number(h.change) && stands(n, h.change); })[0] || 'sheet';
      if (!h.newer || h.newer === 'sheet' || Number(later) > Number(h.newer)) h.newer = later;
    });
  });
  return list;
}

/* Not undone from the history: copying changed nothing here, a new tree's copy is its beginning, and a switch has its own place,
   where making a tree public is asked about first. */
var FIXED = /^(copy|clone|setting)( |$)/;

/** A merge also writes where people came from. That tab is read only when one of these rows is from it. */
function withOrigins_(t, rows) { if (rows.some(function (r) { return r.tab === 'Origins'; })) t.Origins = rows_('Origins'); }

/** Puts back what a change replaced. Refused when any of it was changed again since. */
function undo_(req, who) {
  return locked_(function () {
    var recs = rows_('History').filter(function (r) { return r.change === String(req.change); });
    if (!recs.length || recs[0].undone || FIXED.test(recs[0].what)) throw fail_('not_waiting');
    var t = load_(); withOrigins_(t, recs);
    var number = apply_(recs.slice().reverse().map(function (r) {
      return { tab: r.tab, key: r.key, row: r.before ? JSON.parse(r.before) : null, expect: r.after };
    }), t, who, 'undo ' + req.change);
    recs.forEach(function (r) { r.undone = number; }); writeAll_('History', recs);
    return { tree: view_(load_(), who), history: history_() };
  });
}

/* ---------- the sheet ---------- */

function sheet_(tab) { return SpreadsheetApp.getActiveSpreadsheet().getSheetByName(tab); }

/** A tab's rows as shown on screen, so a date or number typed by hand reads as it looks. Blank rows are skipped. */
function rows_(tab) {
  var s = sheet_(tab), f = TABS[tab];
  if (!s) throw fail_('not_set_up');
  /* The columns are read by their place, so a moved or older one must stop us before anything is read or written. */
  if (s.getMaxColumns() < f.length) s.insertColumnsAfter(s.getMaxColumns(), f.length - s.getMaxColumns()); // unused ones may have been deleted
  var all = s.getRange(1, 1, Math.max(1, s.getLastRow()), f.length).getDisplayValues(), head = all.shift();
  /* A tree made earlier: an empty newer column is as good as one with its heading. */
  if (tab === 'People') for (var c = FIRST_HEADS; c < f.length; c++) if (!head[c] && all.every(function (r) { return r[c] === ''; })) head[c] = f[c];
  if (f.some(function (name, c) { return String(head[c]).trim() !== name; })) throw fail_('wrong_columns', undefined, tab);
  return all.map(function (r, i) {
    var o = { row_: i + 2 }; f.forEach(function (name, c) { o[name] = String(r[c]); }); return o;
  }).filter(function (o) { return o[f[0]] !== ''; });
}
function load_() { var t = {}; KEPT.forEach(function (tab) { t[tab] = rows_(tab); }); return t; }
function find_(t, tab, key) { var k = TABS[tab][0]; return t[tab].filter(function (r) { return r[k] === String(key); })[0]; }
/** The same for many rows: each tab is read through once, not once for every row. */
function index_(t) {
  var tabs = {}, of = function (tab) { if (!tabs[tab]) { tabs[tab] = new Map(); var k = TABS[tab][0]; t[tab].forEach(function (r) { if (!tabs[tab].has(r[k])) tabs[tab].set(r[k], r); }); } return tabs[tab]; };
  return { get: function (tab, key) { return of(tab).get(String(key)); }, put: function (tab, key, row) { of(tab).set(String(key), row); } };
}
function setting_(key) { var r = rows_('Settings').filter(function (s) { return s.key === key; })[0]; return r ? r.value.trim() : ''; }
function copy_(o) { return JSON.parse(JSON.stringify(o)); }
function pack_(tab, row) { if (!row) return ''; var o = {}; TABS[tab].forEach(function (f) { o[f] = row[f] === undefined ? '' : row[f]; }); return JSON.stringify(o); } // a row kept before a column was added lacks it

/** Ids are never used twice: history still names people who were deleted. */
function nextId_(t, tab) {
  var used = t[tab].map(function (r) { return r.id; }).concat(rows_('History').filter(function (h) { return h.tab === tab; }).map(function (h) { return h.key; }));
  return String(used.reduce(function (m, id) { return Math.max(m, Number(id) || 0); }, 0) + 1);
}

/** Text goes in with a leading apostrophe, so "=IMPORTXML(...)" stays text and never runs. */
function text_(v) { v = String(v === undefined || v === null ? '' : v); return v === '' ? '' : "'" + v; }
function write_(tab, row, o) { sheet_(tab).getRange(row, 1, 1, TABS[tab].length).setValues([TABS[tab].map(function (f) { return text_(o[f]); })]); }
function append_(tab, o) { var row = sheet_(tab).getLastRow() + 1; room_(sheet_(tab), row); write_(tab, row, o); return row; }

/** Rows that stand one under the other, in groups. */
function runs_(rows) {
  var out = []; rows.slice().sort(function (a, b) { return a.row_ - b.row_; }).forEach(function (r) { var l = out[out.length - 1]; if (l && l[l.length - 1].row_ === r.row_ - 1) l.push(r); else out.push([r]); });
  return out;
}
function cells_(tab, rows) { return rows.map(function (o) { return TABS[tab].map(function (f) { return text_(o[f]); }); }); }
function writeAll_(tab, rows) { var s = sheet_(tab); runs_(rows).forEach(function (l) { s.getRange(l[0].row_, 1, l.length, TABS[tab].length).setValues(cells_(tab, l)); }); }
function appendAll_(tab, rows) {
  var s = sheet_(tab), at = s.getLastRow() + 1; if (!rows.length) return;
  room_(s, at + rows.length - 1).getRange(at, 1, rows.length, TABS[tab].length).setValues(cells_(tab, rows)); rows.forEach(function (r, i) { r.row_ = at + i; });
}
function deleteAll_(tab, rows) { var s = sheet_(tab); runs_(rows).reverse().forEach(function (l) { s.deleteRows(l[0].row_, l.length); }); } // from the bottom: the rows below move up

/** A new tab has 1000 rows. Adds more when they run out. */
function room_(s, rows) { var n = s.getMaxRows(); if (n < rows) s.insertRowsAfter(n, rows - n); return s; }

function locked_(fn) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) throw fail_('busy');
  try { var r = fn(); SpreadsheetApp.flush(); return r; } finally { lock.releaseLock(); }
}
function fail_(code, person, limit) { var e = new Error(code); e.code = code; e.person = person; e.limit = limit; return e; }

/* ---------- the sheet's own menu, for the admin ---------- */

function onOpen() {
  SpreadsheetApp.getUi().createMenu('شجرة العائلة')
    .addItem('١. تجهيز الشجرة', 'setup').addItem('٢. ربط الموقع', 'connect').addItem('رابط الشجرة', 'showLink').addToUi();
}

function ask_(title, text) {
  var ui = SpreadsheetApp.getUi(), r = ui.prompt(title, text, ui.ButtonSet.OK_CANCEL);
  return r.getSelectedButton() === ui.Button.OK ? r.getResponseText().trim() : '';
}
function tell_(text) { SpreadsheetApp.getUi().alert(text); }

function makeTab_(n) {
  var book = SpreadsheetApp.getActiveSpreadsheet(), s = book.insertSheet(n, book.getSheets().length);
  s.getRange(1, 1, 1, TABS[n].length).setValues([TABS[n]]).setFontWeight('bold'); s.setFrozenRows(1);
}

/** Makes the tabs and the first ancestor. Does nothing in a sheet that already has a tree. */
function setup() {
  var book = SpreadsheetApp.getActiveSpreadsheet(), tabs = Object.keys(TABS);
  if (tabs.some(function (n) { return book.getSheetByName(n); })) return tell_('هذه الورقة مجهزة من قبل، ولم يتغير فيها شيء.');
  var name = ask_('تجهيز الشجرة', 'الاسم الأول للجد الأكبر، مثل: سالم'); if (!name) return;
  var family = ask_('تجهيز الشجرة', 'اسم العائلة، مثل: التجريبي'); if (!family) return;
  tabs.forEach(makeTab_);
  [['title', 'شجرة عائلة ' + family], ['family', family], ['root', '1'], ['public', 'no'], ['cloning', 'no'], ['clonePhotos', 'no'], ['clonePhones', 'no'], ['calendar', 'م'], ['address', '']]
    .concat(Object.keys(UNLIKELY).map(function (k) { return [k, UNLIKELY[k]]; })).forEach(function (r) { append_('Settings', { key: r[0], value: r[1], note: NOTES[r[0]] }); });
  append_('People', { id: '1', name: name.slice(0, LIMITS.other), gender: 'm' });
  append_('Members', { email: tidyEmail_(Session.getEffectiveUser().getEmail()), role: 'admin' });
  book.setActiveSheet(book.getSheetByName('ابدأ هنا') || book.getSheets()[0]); // each new tab had come to the front
  SpreadsheetApp.flush();
  tell_('تم تجهيز الشجرة. الخطوة التالية: انشر البرنامج كما هو مكتوب في صفحة «ابدأ هنا»، ثم اختر «٢. ربط الموقع».');
}

function connect() {
  if (!sheet_('Settings')) return tell_('اختر «١. تجهيز الشجرة» أولًا.');
  var address = ask_('ربط الموقع', 'الصق عنوان تطبيق الويب (Web app URL). يبدأ بـ https://script.google.com وينتهي بـ /exec'); if (!address) return;
  if (!deployment_(address)) return tell_('هذا العنوان غير صحيح. انسخ العنوان الذي ينتهي بـ /exec من نافذة النشر.');
  var r = rows_('Settings').filter(function (s) { return s.key === 'address'; })[0];
  if (r) { r.value = address; write_('Settings', r.row_, r); } else append_('Settings', { key: 'address', value: address, note: NOTES.address });
  SpreadsheetApp.flush(); showLink();
}

function showLink() {
  var id = sheet_('Settings') ? deployment_(setting_('address')) : '';
  if (!id) return tell_('اربط الموقع أولًا من «٢. ربط الموقع».');
  var link = SITE + '#tree=' + id; // deployment_ lets only letters, digits, - and _ through, so this is safe inside the page below
  SpreadsheetApp.getUi().showModalDialog(HtmlService.createHtmlOutput(
    '<div dir="rtl" style="font:16px/1.6 Arial,sans-serif"><p style="margin-top:0">أرسله لمن تدعوهم من شاشة «الأعضاء» في الموقع.</p>' +
    '<p dir="ltr" style="overflow-wrap:anywhere"><a id="link" target="_blank" rel="noopener" href="' + link + '">' + link + '</a></p>' +
    '<button id="copy" style="font:inherit;padding:5px 16px;cursor:pointer">نسخ الرابط</button> <span id="done" role="status"></span></div>' +
    '<script>document.getElementById("copy").onclick = function () {' +
    ' getSelection().selectAllChildren(document.getElementById("link"));' +
    ' document.getElementById("done").textContent = document.execCommand("copy") ? "نُسخ الرابط" : "تعذر النسخ. الرابط محدد، فاضغط Ctrl+C"; };</script>'
  ).setWidth(520).setHeight(230), 'رابط شجرتك');
}

/** Run by the site's owner, in the template sheet only: writes the page that tells an admin what to do. Run again, it renews that page. */
function makeStartPage() {
  var book = SpreadsheetApp.getActiveSpreadsheet(), s = book.getSheets()[0];
  if (s.getName() === 'ابدأ هنا') s.clear();
  else if (s.getLastRow() > 0) throw new Error('The first tab is not empty. Nothing was changed.');
  s.setName('ابدأ هنا').setRightToLeft(true); s.setColumnWidth(1, 760);
  var lines = ['شجرة العائلة: خطوات البدء',
    '١. من قائمة File (ملف) اختر Make a copy (إنشاء نسخة)، وسمِّ النسخة باسم عائلتك. أكمل الخطوات التالية في نسختك أنت، لا في هذا النموذج.',
    '٢. من قائمة «شجرة العائلة» أعلى الصفحة (تظهر بعد ثوانٍ من فتح الورقة) اختر «١. تجهيز الشجرة».',
    '٣. سيطلب منك Google الإذن للبرنامج. قد تظهر صفحة حمراء عنوانها «Google hasn\'t verified this app»، وهذا متوقع لأن البرنامج نسختك الخاصة. تأكد أن البريد المكتوب فيها هو بريدك، ثم اضغط «Go to … (unsafe)». إن لم تظهر الصفحة كاملة فاضغط Advanced أولًا. في الصفحة التالية ضع علامة على «Select all» ليعمل البرنامج كاملًا، ثم وافق. وإن لم يبدأ التجهيز بعد الموافقة فاختر الأمر نفسه مرة ثانية.',
    '٤. من قائمة Extensions (الإضافات) افتح Apps Script.',
    '٥. اضغط Deploy ثم New deployment، واختر النوع Web app.',
    '٦. اجعل Execute as على Me، واجعل Who has access على Anyone، ثم اضغط Deploy. تبقى الورقة خاصة بك، والبرنامج لا يعطي البيانات إلا لمن تدعوهم.',
    '٧. انسخ عنوان Web app الذي ينتهي بـ /exec.',
    '٨. ارجع إلى هذه الورقة، واختر من القائمة «٢. ربط الموقع»، والصق العنوان.',
    '٩. افتح الرابط الذي يظهر لك، وادخل بحسابك نفسه، ثم ادع أقاربك من شاشة «الأعضاء».',
    'لا تشارك هذه الورقة مع أحد: الأقارب يستخدمون الموقع فقط.',
    'شرح كل الميزات وطريقة استخدامها:',
    SITE + 'help.html'];
  s.getRange(1, 1, lines.length, 1).setValues(lines.map(function (l) { return [l]; })).setWrap(true).setFontSize(13);
  s.getRange(1, 1, 1, 1).setFontSize(18).setFontWeight('bold');
}
