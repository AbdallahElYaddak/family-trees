// One private tree: signing in, asking its script, and the copy kept on this device.
import { CLIENT_ID, SIGN_IN_SCRIPT, apiFor } from './config.js';

const read = (store, key) => { try { return JSON.parse(store.getItem(key)); } catch { return null; } };
const write = (store, key, v) => { try { store.setItem(key, JSON.stringify(v)); } catch { /* full or blocked: the site works without it */ } };
const fault = (code, person, limit) => Object.assign(new Error(code), { code, person, limit });

/** What a sign-in says about itself. Only for showing and timing: the script does the real check. */
export function claims(token) {
  try { return JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)))); } catch { return {}; }
}
/* Google's sign-in is one for the whole page, and made for one tree at a time. */
let google = null, madeFor = '', taker = null; // taker: who gets the next sign-in, always the last one that asked

export const goodTree = id => /^[A-Za-z0-9_-]{10,200}$/.test(id);

/** signIn(): shows the sign-in box; resolves once signed in, rejects when it is closed. */
export function createSession(tree, { signIn }) {
  const COPY = `tree:${tree}`, TOKEN = `sign-in:${tree}`;
  let script = null;

  function token() { const s = read(sessionStorage, TOKEN); return s && claims(s).exp * 1000 > Date.now() + 30000 ? s : ''; }
  const copy = () => read(localStorage, COPY);
  function keep(data) { write(localStorage, COPY, { at: Date.now(), email: claims(token()).email || '', data }); }
  function erase() { localStorage.removeItem(COPY); }

  async function ask(action, more, sent) {
    let answer;
    try {
      /* text/plain: Google's scripts cannot answer the question a browser asks first for other kinds. */
      const r = await fetch(apiFor(tree), { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ ...more, action, token: sent || undefined }), signal: AbortSignal.timeout(45000) });
      answer = await r.json();
    } catch { throw fault(['suggest', 'change', 'decide', 'member', 'undo', 'setting', 'copy', 'paste', 'pastePhotos', 'merge'].includes(action) ? 'no_answer' : 'offline'); }
    if (answer.ok) { script = answer.script || 0; return answer.data; }
    if (/^(bad_sign_in|sign_in_expired|sign_in_for_another_tree)$/.test(answer.error)) sessionStorage.removeItem(TOKEN);
    throw fault(answer.error || 'failed', answer.person, answer.limit);
  }

  return {
    token, copy, keep, erase,
    /** The version of the tree's script, as its last answer gave it to an admin. 0: from before versions. */
    script: () => script,
    email: () => claims(token()).email || '',
    /** Asks the script, signing in first when needed. */
    async call(action, more) { if (!token()) await signIn(); return ask(action, more, token()); },
    /** One picture, as text. Never asks anyone to sign in: a profile is readable without it. */
    async photo(id) { return (await ask('photo', { photo: id }, token())).picture; },
    /** Tiny copies of pictures, and the numbers of those without one: { photos: { id: text }, missing }. */
    smalls: ids => ask('smalls', { photos: ids }, token()),
    addSmalls: list => ask('addSmalls', { photos: list }, token()),
    /** The tree as it is now. Without a sign-in this answers only for a public tree. */
    async refresh() {
      const sent = token();
      try { return await ask('tree', {}, sent); }
      catch (e) { if (sent && e.code === 'not_allowed') erase(); throw e; } // removed from the members: the copy goes too
    },
    /** Takes a new sign-in. Another person on the same device must not see the first one's copy. */
    accept(credential) {
      const c = copy(); if (c && c.email && c.email !== claims(credential).email) erase();
      write(sessionStorage, TOKEN, credential);
    },
    signOut() { erase(); sessionStorage.removeItem(TOKEN); globalThis.google?.accounts?.id?.disableAutoSelect(); },
    /** Puts Google's button in the box. quietly: also lets Google sign a known person in without a click. */
    async googleButton(box, accept, quietly) {
      if (!CLIENT_ID) throw fault('not_set_up'); taker = accept;
      google ??= new Promise((ok, no) => { const s = document.createElement('script'); s.src = SIGN_IN_SCRIPT; s.onload = ok; s.onerror = () => no(fault('google_blocked')); document.head.append(s); });
      try { await google; } catch (e) { google = null; throw e; }
      if (madeFor !== tree) {
        const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(tree));
        /* The nonce ties the sign-in to this tree: another tree's owner cannot use it here. */
        globalThis.google.accounts.id.initialize({ client_id: CLIENT_ID, callback: r => taker(r.credential), auto_select: true,
          nonce: [...new Uint8Array(hash)].map(b => b.toString(16).padStart(2, '0')).join('') });
        madeFor = tree;
      }
      box.textContent = ''; globalThis.google.accounts.id.renderButton(box, { theme: 'outline', size: 'large', text: 'signin_with', locale: 'ar' });
      if (quietly) globalThis.google.accounts.id.prompt();
    }
  };
}
