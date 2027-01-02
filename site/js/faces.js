// People's photos in the drawn tree: tiny copies, asked for after the tree is on the screen.
// They are kept until the page is closed, and nowhere else on the device.
import { mk } from './svg.js';
import { safePicture } from './profile.js';
import { tiny } from './crop.js';

const AT_ONCE = 100, TOGETHER = 4;

/** ask(ids), picture(id), add(list): the tree's script. */
export function createFaces({ ask, picture, add }) {
  const have = new Map(), asked = new Set();
  return {
    of: id => have.get(id) || '',
    clear() { have.clear(); asked.clear(); },
    /** Gets those not here yet. arrived(): some came. mayAdd: then makes the copies that are missing, as an admin. */
    async load(ids, mayAdd, arrived = () => {}) {
      const wanted = [...new Set(ids)].filter(id => id && !asked.has(id)), parts = []; let any = false; const missing = [];
      for (let i = 0; i < wanted.length; i += AT_ONCE) parts.push(wanted.slice(i, i + AT_ONCE));
      wanted.forEach(id => asked.add(id));
      await Promise.all(Array.from({ length: TOGETHER }, async () => {
        for (let p; (p = parts.shift());) {
          try { const r = await ask(p); missing.push(...r.missing); for (const [id, src] of Object.entries(r.photos)) if (asked.has(id) && safePicture(src)) { have.set(id, src); any = true; } }
          catch { p.forEach(id => asked.delete(id)); } // the names are there without them; asked again with the next refresh
        }
      }));
      if (any) arrived();
      if (!mayAdd || !missing.length) return;
      any = false;
      const made = [], keep = async least => { while (made.length >= least) try { await add(made.splice(0, 10)); } catch { /* made again next time */ } };
      await Promise.all(Array.from({ length: TOGETHER }, async () => {
        for (let id; (id = missing.shift());) {
          if (!asked.has(id)) continue; // signed out meanwhile
          let small; try { small = await tiny(safePicture(await picture(id))); } catch { continue; } // this one cannot be read: its name stays
          if (asked.has(id)) { have.set(id, small); made.push({ id, small }); any = true; await keep(10); }
        }
      }));
      await keep(1); if (any) arrived();
    }
  };
}

/** A round photo in the drawing. */
export function drawFace(map, parent, src, x, y, r) {
  if (!map.querySelector('#round')) mk('circle', { cx: .5, cy: .5, r: .5 }, mk('clipPath', { id: 'round', clipPathUnits: 'objectBoundingBox' }, mk('defs', {}, map)));
  return mk('image', { x: x - r, y: y - r, width: 2 * r, height: 2 * r, href: src, 'clip-path': 'url(#round)', preserveAspectRatio: 'xMidYMid slice', 'pointer-events': 'none' }, parent);
}
