const NS = 'http://www.w3.org/2000/svg';

/** Makes an SVG element with its attributes, and puts it in its parent when one is given. */
export function mk(tag, attributes, parent) {
  const e = document.createElementNS(NS, tag);
  for (const k in attributes) e.setAttribute(k, attributes[k]);
  if (parent) parent.append(e);
  return e;
}
