// The simple diagram: the whole family, each branch in its own colour.
// The layout is version 7's. The first ancestor sits in the middle, with branches above and below.
import { mk } from './svg.js';

const BW = 62, BH = 27, CW = 70, RH = 33, LV = 62, IN = 16, LIM = 900;

/* ---------- colours ---------- */

/** One hue per branch, lighter with each generation, and turned a little for lines through a woman. */
export function colorOf(n, family) {
  if (!n.p) return '#1c2321';
  let b = n; while (family.node(b.p).p) b = family.node(b.p);
  const at = family.node(b.p).k.indexOf(b);
  return hex((150 + at * 137.5 + (n.o ? 24 : 0)) % 360, .58, Math.min(.84, .2 + n.depth * .11));
}
function hex(h, s, l) {
  const f = k => { const a = (k + h / 30) % 12, v = l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(a - 3, 9 - a, 1)); return Math.round(v * 255).toString(16).padStart(2, '0'); };
  return '#' + f(0) + f(8) + f(4);
}
/** Black or white, whichever stands out more on the colour (WCAG contrast). */
export function inkOn(c) {
  const lin = i => { const v = parseInt(c.substr(i, 2), 16) / 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; };
  const y = .2126 * lin(1) + .7152 * lin(3) + .0722 * lin(5);
  return (y + .05) / .05 > 1.05 / (y + .05) ? '#000' : '#fff';
}

/* ---------- drawing ---------- */

export function drawDiagram({ map, family, folded }) {
  const root = family.node(family.root.id), kids = n => folded.has(n.i) ? [] : n.k;

  /* Each branch is a row, or a list when it is short enough. */
  const wid = n => {
    const k = kids(n); k.forEach(wid); n.list = 0;
    if (!k.length) { n.h = RH; return n.w = CW; }
    const hl = RH + 4 + k.reduce((a, c) => a + c.h, 0);
    if (hl <= LIM && n.p) { n.list = 1; n.h = hl; return n.w = IN + Math.max(...k.map(c => c.w)); }
    n.h = LV + Math.max(...k.map(c => c.h));
    return n.w = k.reduce((a, c) => a + c.w, 0) + 6;
  };
  const place = (n, right, top, dir) => {
    n.y = dir * (top + RH / 2); n.up = dir; n.x = right - CW / 2;
    const k = kids(n);
    if (n.list) { let y = top + RH + 2; k.forEach(c => { place(c, right - IN, y, dir); y += c.h; }); }
    else if (k.length) { let r = right - 3; k.forEach(c => { place(c, r, top + LV, dir); r -= c.w; }); n.x = (k[0].x + k[k.length - 1].x) / 2; }
  };
  /* A branch keeps its side, above or below, for as long as the page is open. */
  if (!root.k.every(c => c.sd)) {
    root.k.forEach(wid); const s = { 1: 0, [-1]: 0 };
    [...root.k].sort((a, b) => b.w - a.w).forEach(c => { c.sd = s[-1] <= s[1] ? -1 : 1; s[c.sd] += c.w; });
  }
  root.x = 0; root.y = 0;
  for (const d of [-1, 1]) {
    const ks = kids(root).filter(c => c.sd === d); let x = ks.reduce((t, c) => t + wid(c), 0) / 2;
    ks.forEach(c => { place(c, x, 62, d); x -= c.w; });
  }

  map.textContent = '';
  const g = mk('g', {}, map), lines = mk('g', { fill: 'none', stroke: '#555', 'stroke-width': 1.2, 'stroke-linejoin': 'round' }, g), vis = [];
  (function walk(n) {
    vis.push(n); const k = kids(n);
    if (k.length) {
      let d = ''; const s = n.up;
      if (n === root) k.forEach(c => { d += `M0 ${c.sd * 20}V${c.sd * 46}H${c.x}V${c.y - c.sd * BH / 2}`; });
      else if (n.list) { const x = n.x + BW / 2 - 6; d = `M${x} ${n.y + s * BH / 2}V${k[k.length - 1].y}`; k.forEach(c => { d += `M${x} ${c.y}H${c.x + BW / 2}`; }); }
      else { const m = n.y + s * (LV / 2); k.forEach(c => { d += `M${n.x} ${n.y + s * BH / 2}V${m}H${c.x}V${c.y - s * BH / 2}`; }); }
      mk('path', { d }, lines);
    }
    k.forEach(walk);
  })(root);

  for (const n of vis) {
    const e = mk('g', { class: 'n', 'data-i': n.i }, g), fill = colorOf(n, family), ink = inkOn(fill), R = n === root;
    const hw = R ? 48 : BW / 2, hh = R ? 22 : BH / 2;
    const a = { class: 'sh', fill, stroke: n.u ? '#d06a00' : '#555', 'stroke-width': n.u ? 2.6 : .8 }; if (n.u) a['stroke-dasharray'] = '6 3';
    R || n.o ? mk('ellipse', { cx: n.x, cy: n.y, rx: hw, ry: hh, ...a }, e) : mk('rect', { x: n.x - hw, y: n.y - hh, width: 2 * hw, height: 2 * hh, rx: 4, ...a }, e);
    const size = R ? 17 : 14, T = mk('text', { x: n.x, y: n.y + 3, fill: ink, 'font-size': size, 'font-weight': 600 }, e);
    T.textContent = R ? `${n.n} ${family.family}`.trim() : n.n;
    const m = 2 * hw - (n.o || R ? 14 : 6), l = T.getComputedTextLength(); if (l > m) T.setAttribute('font-size', size * m / l);
    mk('text', { x: n.x, y: n.y + hh - 2.5, fill: ink, 'font-size': 8, class: 'num' }, e).textContent = n.i;
    if (folded.has(n.i) && n.k.length)
      mk('text', { x: n.x, y: n.y + (n.up || 1) * (hh + 8) + 4, 'font-size': 11, 'font-weight': 700, fill: '#a3180b' }, e).textContent = '+' + (n.size - 1);
  }
  const xs = vis.map(n => n.x), ys = vis.map(n => n.y);
  return { g, box: [Math.min(...xs) - 60, Math.min(...ys) - 50, Math.max(...xs) + 60, Math.max(...ys) + 50], probe: [0, -17] }; // the first ancestor's oval, above the name
}
