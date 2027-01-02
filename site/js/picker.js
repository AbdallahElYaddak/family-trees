// Choosing a person by searching for their name or number.
import { el, button } from './dom.js';
import { t } from './text.js';

/**
 * The value, in a hidden field called key, is the person's number, or '' for nobody. family(): the tree to search.
 * nameOf(id): how a person is shown; none: the words for nobody. fits(person): whether they can be chosen. changed(): after each choice.
 */
export function createPicker({ key, label, value = '', family, nameOf, none = t.nobody, fits = () => true, changed = () => {} }) {
  const box = el('div', 'picker'), now = el('div', 'now'), i = el('input'), list = el('div', 'options'), v = el('input');
  v.type = 'hidden'; v.name = key; i.type = 'search'; i.placeholder = t.search; i.ariaLabel = `${label}: ${t.search}`; i.autocomplete = 'off';
  const set = id => { v.value = id; now.textContent = ''; now.append(el('strong', '', id ? nameOf(id) : none)); if (id) now.append(button(t.clear, '', () => { set(''); changed(); })); i.value = ''; list.textContent = ''; };
  i.oninput = () => { list.textContent = ''; const f = family().search(i.value).filter(fits).slice(0, 8); list.append(...f.map(p => button(nameOf(p.id), '', () => { set(p.id); changed(); }))); if (i.value.trim() && !f.length) list.append(el('p', 'quiet', t.nothing)); };
  i.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); list.querySelector('button')?.click(); } };
  set(value); box.append(el('span', '', label), now, i, list, v); return box;
}
