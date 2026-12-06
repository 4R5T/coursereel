// Tiny DOM helpers.
export const SVGNS = 'http://www.w3.org/2000/svg';
export const XHTML = 'http://www.w3.org/1999/xhtml';

export function svg(tag, attrs = {}, parent = null) {
  const n = document.createElementNS(SVGNS, tag);
  for (const [k, v] of Object.entries(attrs)) if (v !== undefined && v !== null) n.setAttribute(k, String(v));
  if (parent) parent.appendChild(n);
  return n;
}

export function html(tag, attrs = {}, parent = null) {
  const n = document.createElementNS(XHTML, tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === null) continue;
    if (k === 'style' && typeof v === 'object') Object.assign(n.style, v);
    else if (k === 'text') n.textContent = String(v);
    else n.setAttribute(k, String(v));
  }
  if (parent) parent.appendChild(n);
  return n;
}

export function setAttrs(n, attrs) {
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === null) n.removeAttribute(k);
    else n.setAttribute(k, String(v));
  }
}
