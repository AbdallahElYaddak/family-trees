// Saving the drawing as a PDF, and printing it. Both are version 7's way.
import { mk } from './svg.js';

const FONT = 'text{font-family:"Segoe UI",Tahoma,Roboto,"Noto Sans Arabic",sans-serif;text-anchor:middle;direction:rtl}';

/** Returns a one-page PDF holding the drawing as a picture, or null when this device cannot make it. */
export async function makePdf(map, box, probe) {
  const w = Math.ceil(box[2] - box[0]), h = Math.ceil(box[3] - box[1]), copy = map.cloneNode(true);
  copy.removeAttribute('class'); copy.removeAttribute('id'); copy.setAttribute('viewBox', `${box[0]} ${box[1]} ${w} ${h}`);
  copy.querySelector('g').removeAttribute('transform');
  copy.querySelectorAll('.sel').forEach(x => x.classList.remove('sel'));
  if (map.classList.contains('nonum')) copy.querySelectorAll('.num').forEach(x => x.remove());
  const style = mk('style', {}); style.textContent = FONT; copy.prepend(style);
  for (const z of [2.5, 2, 1.5]) {
    try {
      const W = Math.round(w * z), H = Math.round(h * z); copy.setAttribute('width', W); copy.setAttribute('height', H);
      const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(copy)], { type: 'image/svg+xml' })), img = new Image();
      img.src = url; await img.decode();
      const c = document.createElement('canvas'); c.width = W; c.height = H;
      const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, W, H); x.drawImage(img, 0, 0, W, H); URL.revokeObjectURL(url);
      /* A phone can return an empty picture without an error: look at a spot that must be dark. */
      if (Math.min(...x.getImageData(Math.round((probe[0] - box[0]) * z), Math.round((probe[1] - box[1]) * z), 1, 1).data.slice(0, 3)) > 200) continue;
      const jpg = await new Promise(r => c.toBlob(r, 'image/jpeg', .9)); c.width = c.height = 0;
      if (jpg) return pdfOf(jpg, W, H, w * .75, h * .75);
    } catch { /* too large for this device: try a smaller one */ }
  }
  return null;
}

function pdfOf(jpg, W, H, pw, ph) {
  const draw = `q ${pw} 0 0 ${ph} 0 0 cm /I Do Q`, parts = [], at = []; let n = 0;
  const put = d => { parts.push(d); n += d.size ?? d.length; };
  const obj = (...d) => { at.push(n); put(at.length + ' 0 obj\n'); d.forEach(put); put('\nendobj\n'); };
  put('%PDF-1.4\n');
  obj('<</Type/Catalog/Pages 2 0 R>>'); obj('<</Type/Pages/Kids[3 0 R]/Count 1>>');
  obj(`<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${pw} ${ph}]/Resources<</XObject<</I 5 0 R>>>>/Contents 4 0 R>>`);
  obj(`<</Length ${draw.length}>>stream\n${draw}\nendstream`);
  obj(`<</Type/XObject/Subtype/Image/Width ${W}/Height ${H}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ${jpg.size}>>stream\n`, jpg, '\nendstream');
  const start = n;
  put(`xref\n0 6\n0000000000 65535 f \n${at.map(o => String(o).padStart(10, '0') + ' 00000 n \n').join('')}trailer<</Size 6/Root 1 0 R>>\nstartxref\n${start}\n%%EOF`);
  return new Blob(parts, { type: 'application/pdf' });
}

/** Prints the drawing on one page of its own shape, then puts the screen back. */
export function printDrawing(map, box, before, after) {
  const w = Math.round(box[2] - box[0]), h = Math.round(box[3] - box[1]), k = Math.min(1, 4800 / w), style = document.createElement('style');
  style.textContent = `@page{size:${Math.ceil(w * k)}px ${Math.ceil(h * k) + 2}px;margin:0}`; document.head.append(style);
  map.setAttribute('viewBox', `${box[0]} ${box[1]} ${w} ${h}`); before();
  addEventListener('afterprint', () => { style.remove(); map.removeAttribute('viewBox'); after(); }, { once: true });
  print();
}
