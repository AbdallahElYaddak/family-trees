// The help page: a table of features in each section. On a phone each row becomes a card.
import { el } from './dom.js';
import { help } from './help-text.js';
import { t } from './text.js';

/** Asked for by role, because a table that is laid out as cards is no longer read out as a table. */
const part = (tag, role, cls, text) => { const e = el(tag, cls, text); e.setAttribute('role', role); return e; };

function row(r) {
  const tr = part('tr', 'row'), name = part('th', 'rowheader', '', r.name); name.scope = 'row'; tr.append(name);
  for (const k of ['why', 'how', 'works', 'who']) {
    const td = part('td', 'cell', k); td.dataset.head = help.heads[k];
    if (k === 'who') td.append(el('span', `chip ${r.who}`, help.who[r.who]));
    else if (Array.isArray(r[k])) { const ol = el('ol'); ol.append(...r[k].map(s => el('li', '', s))); td.append(ol); } else td.append(el('p', '', r[k]));
    if (k === 'how' && r.link) { const a = el('a', '', r.link.text); a.href = r.link.href; a.target = '_blank'; a.rel = 'noopener'; td.append(a); }
    tr.append(td);
  }
  return tr;
}
function section(s) {
  const box = el('section'), h = el('h2', '', s.title), table = part('table', 'table'), head = part('thead', 'rowgroup'), top = part('tr', 'row'), body = part('tbody', 'rowgroup');
  box.id = s.id; h.id = `${s.id}-title`; table.setAttribute('aria-labelledby', h.id);
  top.append(...Object.entries(help.heads).map(([k, word]) => { const th = part('th', 'columnheader', k, word); th.scope = 'col'; return th; }));
  head.append(top); body.append(...s.rows.map(row)); table.append(head, body); box.append(h, table); return box;
}

document.documentElement.dir = t.dir; document.title = help.title;
document.getElementById('title').textContent = help.title; document.getElementById('intro').textContent = help.intro;
const contents = document.getElementById('contents'); contents.ariaLabel = help.contents;
contents.append(...help.sections.map(s => { const a = el('a', '', s.title); a.href = `#${s.id}`; return a; }));
document.getElementById('sections').append(...help.sections.map(section));
if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView(); // the section was not there yet when the page was opened
