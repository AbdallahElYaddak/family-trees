// Choosing the square part of a picture that is kept. Drawing it again also leaves out what the
// camera wrote in the file, such as the place it was taken.
import { el } from './dom.js';
import { t } from './text.js';

const SHOWN = 300, LONGEST = 47000, SMALL = 7000, SIZES = [480, 400, 320, 240], SMALL_SIZES = [128, 96]; // the script refuses above 48,000 and 8,000 characters
const fault = code => Object.assign(new Error(code), { code });

/** The square that is kept, in the picture's own points: never outside the picture. view: { x, y, zoom }, its middle and how close. */
export function frame(w, h, { x, y, zoom }) {
  const side = Math.min(w, h) / Math.max(1, zoom), inside = (v, most) => Math.min(Math.max(v, side / 2), most - side / 2);
  return { side, left: inside(x, w) - side / 2, top: inside(y, h) - side / 2 };
}
/** The best version that fits. make(size, quality) gives the picture as text. */
export function smallest(make, longest = LONGEST, sizes = SIZES) {
  for (const size of sizes) for (const quality of [.86, .76, .66, .56]) { const s = make(size, quality); if (s.length <= longest) return s; }
  throw fault('bad_photo');
}

/** The tiny copy of a picture that is already a square, for the drawn tree. src: the picture as text. */
export async function tiny(src) {
  const i = new Image(); i.src = src; await i.decode();
  return smallest((size, quality) => { const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = c.height = size; g.imageSmoothingQuality = 'high'; g.drawImage(i, 0, 0, size, size); return c.toDataURL('image/jpeg', quality); }, SMALL, SMALL_SIZES);
}

/** A box to move and zoom the picture in. result(): { picture, small }, the chosen square as JPEGs in text. */
export async function cropBox(file) {
  let picture; try { picture = await createImageBitmap(file); } catch { throw fault('photo_unreadable'); }
  const { width: w, height: h } = picture, view = { x: w / 2, y: h / 2, zoom: 1 }, box = el('div', 'crop'), canvas = el('canvas'), zoom = el('input'), l = el('label');
  const draw = (c, size) => { const g = c.getContext('2d'), f = frame(w, h, view); c.width = c.height = size; g.fillStyle = '#fff'; g.fillRect(0, 0, size, size); g.imageSmoothingQuality = 'high'; g.drawImage(picture, f.left, f.top, f.side, f.side, 0, 0, size, size); return f; };
  const show = () => { const f = draw(canvas, SHOWN * 2); view.x = f.left + f.side / 2; view.y = f.top + f.side / 2; };
  const move = (dx, dy) => { const f = frame(w, h, view), k = f.side / canvas.clientWidth; view.x -= dx * k; view.y -= dy * k; show(); };
  const closer = by => { view.zoom = Math.min(5, Math.max(1, view.zoom * by)); zoom.value = view.zoom; show(); };
  canvas.tabIndex = 0; canvas.setAttribute('role', 'img'); canvas.ariaLabel = t.cropNote;
  const fingers = new Map(); let apart = 0;
  canvas.onpointerdown = e => { canvas.setPointerCapture(e.pointerId); fingers.set(e.pointerId, [e.clientX, e.clientY]); apart = 0; };
  canvas.onpointermove = e => {
    const was = fingers.get(e.pointerId); if (!was) return; fingers.set(e.pointerId, [e.clientX, e.clientY]);
    if (fingers.size === 1) return move(e.clientX - was[0], e.clientY - was[1]);
    const [a, b] = [...fingers.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (apart) closer(d / apart); apart = d;
  };
  canvas.onpointerup = canvas.onpointercancel = e => { fingers.delete(e.pointerId); apart = 0; };
  canvas.addEventListener('wheel', e => { e.preventDefault(); closer(e.deltaY < 0 ? 1.1 : 1 / 1.1); }, { passive: false });
  canvas.onkeydown = e => { const d = { ArrowLeft: [-12, 0], ArrowRight: [12, 0], ArrowUp: [0, -12], ArrowDown: [0, 12] }[e.key]; if (d) { e.preventDefault(); move(...d); } };
  zoom.type = 'range'; zoom.min = 1; zoom.max = 5; zoom.step = .01; zoom.value = 1; zoom.oninput = () => { view.zoom = Number(zoom.value); show(); };
  l.append(el('span', '', t.zoom), zoom); box.append(el('p', 'quiet', t.cropNote), canvas, l); show();
  const make = (size, quality) => { const c = document.createElement('canvas'); draw(c, size); return c.toDataURL('image/jpeg', quality); };
  return { box, result: () => ({ picture: smallest(make), small: smallest(make, SMALL, SMALL_SIZES) }) };
}
