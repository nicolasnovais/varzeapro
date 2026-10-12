// Percorre as árvores [tag, attrs, ...filhos] geradas por lib/avatar.js e lib/crest.js.

export function nodes(tree) {
  const out = [];
  const walk = (node) => {
    if (!Array.isArray(node)) return;
    out.push(node);
    node.slice(2).forEach(walk);
  };
  walk(tree);
  return out;
}

export function ids(tree) {
  return nodes(tree).map(([, attrs]) => attrs?.id).filter(Boolean);
}

export function urlRefs(tree) {
  return nodes(tree).flatMap(([, attrs]) => Object.values(attrs ?? {})
    .flatMap((value) => [...String(value).matchAll(/url\(#([^)]+)\)/g)].map((m) => m[1])));
}

export function hasStyleAttr(tree) {
  return nodes(tree).some(([, attrs]) => attrs && Object.hasOwn(attrs, 'style'));
}

export function texts(tree) {
  return nodes(tree).filter(([tag]) => tag === 'text').map((node) => node.slice(2).join(''));
}
