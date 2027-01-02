// One person's page: who they are, their relatives as links, and their pictures.
import { t } from './text.js';
import { el } from './dom.js';
import { dateIn } from './dates.js';
import { readList, callLink, whatsappLink, safeLink, siteName } from './contact.js';

/** Only pictures from the web over https, from this site, or held in the data itself. */
export function safePicture(src) {
  try { const u = new URL(src, document.baseURI); return u.protocol === 'https:' || u.origin === location.origin || /^data:image\/(png|jpeg|webp|gif);/.test(u.href) ? u.href : ''; }
  catch { return ''; }
}

/** "أحمد بن عمر بن سالم التجريبي"; someone who married in has their own family name. */
export function fullName(family, p) {
  const line = family.fathers(p.id, 5), last = line[line.length - 1];
  const name = line.map((x, i) => i ? `${line[i - 1].gender === 'f' ? t.daughter : t.son} ${x.name}` : x.name).join(' ');
  return `${name} ${last.surname || (family.fathers(p.id, 99).pop() === family.root ? family.family : '')}`.trim();
}

/** Fills the box. open(id) goes to another person; show(id) goes to their place in the tree. actions: more buttons; marriageActions(m): those of one marriage.
 *  portrait: a promise of the person's picture, when they have one.
 *  calendar: 'g' or 'h', the one dates are shown in; calendarSwitch(): the buttons that change it. */
export function fillProfile(box, family, p, { open, show, enlarge, actions = [], marriageActions = () => [], calendar = 'g', calendarSwitch, portrait }) {
  box.textContent = '';
  const link = x => { const b = el('button', 'who', x.name + (x.surname ? ' ' + x.surname : '')); b.type = 'button'; b.onclick = () => open(x.id); return b; };
  const links = list => { const d = el('div', 'whos'); d.append(...list.map(link)); return d; };
  const section = (title, ...inside) => { const s = el('section'); s.append(el('h3', '', title), ...inside); box.append(s); };

  const photos = (p.photos || []).map(x => ({ ...x, src: safePicture(x.src) })).filter(x => x.src);
  const head = el('header', 'who-head'), face = el('div', 'face');
  if (photos[0]) { const i = el('img'); i.src = photos[0].src; i.alt = t.photoOf(p.name); face.append(i); } else face.textContent = p.name.slice(0, 1);
  portrait?.then(src => {
    if (!(src = safePicture(src))) return; const b = el('button'), i = el('img'), alt = t.photoOf(p.name);
    b.type = 'button'; i.src = src; i.alt = alt; b.onclick = () => enlarge({ src, caption: fullName(family, p) }, alt); b.append(i); face.replaceChildren(b);
  }, () => { /* the letter stays */ });
  const names = el('div'), h = el('h2', '', p.name); h.id = 'who-name'; h.tabIndex = -1;
  names.append(h, el('p', 'full', fullName(family, p)));
  if (p.unsure) names.append(el('p', 'unsure', t.unsure + (p.hint ? `: ${p.hint}` : '')));
  head.append(face, names); box.append(head);
  const row = el('div', 'acts');
  if (family.node(p.id)) { const b = el('button', 'main', t.showInTree); b.type = 'button'; b.onclick = () => show(p.id); row.append(b); }
  row.append(...actions); if (row.children.length) box.append(row);

  const facts = el('dl'), families = family.families(p.id), dates = { born: dateIn(calendar, p, 'born'), died: dateIn(calendar, p, 'died') };
  const weddings = families.map(m => [dateIn(calendar, m, 'from'), dateIn(calendar, m, 'to')].filter(Boolean));
  const typed = list => { const o = list.map(x => x.original).filter(Boolean); return o.length ? [el('small', 'quiet original', t.original(o.join(' – ')))] : []; };
  if (calendarSwitch && (dates.born || dates.died || weddings.some(w => w.length))) box.append(calendarSwitch());
  if (p.nickname) facts.append(el('dt', '', t.field.nickname), el('dd', '', p.nickname));
  for (const k of ['born', 'died']) if (dates[k]) { const dd = el('dd', '', dates[k].text); dd.append(...typed([dates[k]])); facts.append(el('dt', '', t[k]), dd); }
  for (const k of ['place', 'work']) if (p[k]) facts.append(el('dt', '', t[k]), el('dd', '', String(p[k])));
  facts.append(el('dt', '', t.number), el('dd', '', p.id)); box.append(facts);

  const out = (href, text, cls) => { const a = el(href ? 'a' : 'span', cls, text); if (href) a.href = href; if (/^http/.test(href)) { a.target = '_blank'; a.rel = 'noopener noreferrer'; } return a; };
  const reach = [...readList(p.phones).map(x => {
    const li = el('li'), n = out(callLink(x.value), x.value), w = whatsappLink(x.value); n.dir = 'ltr';
    if (x.label) li.append(el('span', 'quiet', `${x.label}:`)); li.append(n); if (w) li.append(out(w, t.whatsapp, 'chip')); return li;
  }), ...readList(p.links).map(x => { const li = el('li'), href = safeLink(x.value), a = out(href, x.label || (href ? siteName(href) : x.value)); if (!x.label) a.dir = 'ltr'; li.append(a); return li; })];
  if (reach.length) { const ul = el('ul', 'reach'); ul.append(...reach); section(t.contact, ul); }

  if (p.bio) section(t.about, el('p', 'bio', p.bio));
  const father = family.get(p.father), mother = family.get(p.mother);
  if (father || mother) {
    const d = el('dl');
    for (const [k, x] of [['father', father], ['mother', mother]]) if (x) { const dd = el('dd'); dd.append(link(x)); d.append(el('dt', '', t[k]), dd); }
    section(t.parents, d);
  }
  for (const [n, m] of families.entries()) {
    const years = weddings[n].map(x => x.text).join(' – '), d = el('div');
    if (m.spouse) { const s = el('p'); s.append(link(m.spouse)); if (years) s.append(` ${t.married}: ${years}`, ...typed(weddings[n])); d.append(s); }
    if (m.note) d.append(el('p', '', m.note));
    if (m.children.length) d.append(...(m.spouse ? [el('h4', '', t.children)] : []), links(m.children)); else d.append(el('p', 'quiet', t.noChildren));
    const more = m.spouse ? marriageActions(m) : []; if (more.length) { const a = el('div', 'acts'); a.append(...more); d.append(a); }
    section(m.spouse ? (p.gender === 'f' ? t.husband : t.wife) : t.otherUnknown[p.gender] || t.children, d);
  }
  const { full, half } = family.siblings(p.id);
  if (full.length) section(t.siblings, links(full));
  if (half.length) section(t.half, links(half));
  if (photos.length) {
    const g = el('div', 'photos');
    for (const x of photos) {
      const b = el('button', 'photo'), i = el('img'); b.type = 'button'; i.src = x.src; i.loading = 'lazy'; i.alt = x.caption || t.photoOf(p.name);
      b.append(i); if (x.caption) b.append(el('span', '', x.caption)); b.onclick = () => enlarge(x, i.alt); g.append(b);
    }
    section(t.photos, g);
  }
}
