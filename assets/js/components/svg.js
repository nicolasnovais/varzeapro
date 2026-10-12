// Transforma as árvores [tag, attrs, ...filhos] de lib/avatar.js e lib/crest.js em SVG no DOM, sem innerHTML.
const SVG_NS = 'http://www.w3.org/2000/svg';
let counter = 0;

// Prefixo único para os ids internos de cada desenho (gradientes, filtros, recortes).
export function uniqueId(prefix) {
  counter += 1;
  return `${prefix}${counter}`;
}

export function renderSvg(node) {
  if (node == null || node === false) return null;
  if (!Array.isArray(node)) return document.createTextNode(String(node));
  const [tag, attrs = {}, ...children] = node;
  const el = document.createElementNS(SVG_NS, tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (value != null && value !== false) el.setAttribute(key, String(value));
  }
  for (const child of children) {
    const rendered = renderSvg(child);
    if (rendered) el.append(rendered);
  }
  return el;
}
