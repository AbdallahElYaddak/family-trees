// Copying a tree, or one branch of it, into a new tree that belongs to the person who copies.
import { el, button } from './dom.js';
import { createSession, goodTree } from './session.js';
import { TEMPLATE } from './config.js';
import { t } from './text.js';

const AT_ONCE = 20, fault = code => Object.assign(new Error(code), { code });

/** The tree's code in a link, or ''. */
export function treeIn(link) { const id = new URLSearchParams(String(link).trim().split('#')[1] || '').get('tree') || ''; return goodTree(id) ? id : ''; }

/**
 * Copies, or goes on with a copy that stopped. from: the code of the tree that is copied.
 * source(action, more), target(action, more): ask each tree's script. person: whose branch, or '' for all.
 * tell(people, photos, of): how far it is. going(): false once nobody is waiting any more.
 */
export async function copyTree({ from, person, source, target, tell, going }) {
  let s = await target('cloned');
  if (s.state === 'used' || (s.state === 'photos' && s.from !== from)) throw fault('clone_used');
  if (s.state === 'new') { const data = await source('copy', { person }); if (!going()) throw fault('closed'); s = await target('paste', { ...data, from }); }
  const wanted = s.photos, { people } = s; let here = 0;
  for (let n = 0; n < wanted.length; n += AT_ONCE) {
    tell(people, n, wanted.length); if (!going()) throw fault('closed');
    let photos; try { photos = await source('copyPhotos', { photos: wanted.slice(n, n + AT_ONCE) }); } catch (e) { if (e.code === 'clone_off') break; throw e; } // switched off meanwhile: the people stay
    if (photos.length) await target('pastePhotos', { photos }); here += photos.length;
  }
  await target('pastePhotos', { photos: [], done: true });
  return { people, photos: here, missing: wanted.length - here };
}

/** The steps in the box. person: whose branch, or null. open, run, alertLine: the editor's own. photos, phones: whether these are copied too. */
export function openClone({ open, run, alertLine, call, tree, person, name, photos, phones }) {
  const steps = el('ol', 'steps'), i = el('input'), l = el('label'), place = el('div', 'progress'), error = alertLine(), one = el('li'), three = el('li'); let target = null, last = '';
  place.setAttribute('role', 'status');
  if (TEMPLATE) { const a = el('a', '', t.cloneTemplate); a.href = TEMPLATE; a.target = '_blank'; a.rel = 'noopener'; one.append(a); } else one.textContent = t.cloneAsk;
  i.dir = 'ltr'; i.autocomplete = 'off'; i.name = 'link'; l.append(el('span', '', t.cloneLink), i); three.append(l);
  steps.append(one, el('li', '', t.cloneSetup), three);

  /** Google's button for the new tree, in this box. */
  const signIn = id => () => new Promise((ok, no) => {
    const g = el('div', 'google'); place.replaceChildren(el('p', '', t.cloneSignIn), g);
    target.googleButton(g, c => { target.accept(c); place.textContent = t.cloneReading; ok(); }).catch(no);
  });
  const go = async () => {
    const id = treeIn(i.value); if (!id) throw fault('clone_link'); if (id === tree) throw fault('clone_same');
    if (id !== last) { target = createSession(id, { signIn: signIn(id) }); last = id; }
    place.textContent = t.cloneReading;
    try {
      const r = await copyTree({ from: tree, person: person?.id || '', source: call, going: () => place.isConnected, tell: (people, n, of) => { place.textContent = t.cloneProgress(people, n, of); },
        target: async (action, more) => { try { return await target.call(action, more); } catch (e) { if (e.code === 'not_allowed') { target.signOut(); throw fault('clone_account'); } throw e; } } });
      const link = `${location.origin}${location.pathname}#tree=${id}`;
      open(t.cloneDone, el('p', '', t.cloneResult(r)), ...(r.missing ? [el('p', 'quiet', t.cloneMissing(r.missing))] : []), el('p', 'quiet', t.cloneInvite), button(t.cloneOpen, 'main', () => { location.href = link; }));
    } catch (e) { place.textContent = ''; throw e; }
  };
  const b = button(t.cloneStart, 'main', () => run(b, error, go)), foot = el('div', 'foot'); foot.append(b);
  i.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); if (!b.disabled) b.click(); } };
  open(person ? `${t.cloneBranch}: ${name}` : t.clone, el('p', '', t.cloneNote), ...(person ? [el('p', 'quiet', t.cloneBranchNote)] : []), ...(photos ? [] : [el('p', 'quiet', t.cloneNoPhotos)]), ...(phones ? [] : [el('p', 'quiet', t.cloneNoPhones)]), steps, place, error, foot);
}
