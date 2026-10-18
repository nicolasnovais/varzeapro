// Baixa as fontes do Google Fonts (só o subset latino) para /assets/fonts.
// Uso: node dev/fetch-fonts.mjs. Só precisa rodar de novo se as fontes mudarem.
import { writeFile, mkdir } from 'node:fs/promises';

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0 Safari/537.36';
const FAMILIES = [
  { slug: 'chakra-petch', query: 'Chakra+Petch:wght@500;600;700' },
  { slug: 'inter', query: 'Inter:wght@400;600;700' },
  { slug: 'jetbrains-mono', query: 'JetBrains+Mono:wght@500;700' },
  { slug: 'permanent-marker', query: 'Permanent+Marker' },
];
const EXPECTED = [
  'chakra-petch-500.woff2', 'chakra-petch-600.woff2', 'chakra-petch-700.woff2',
  'inter-latin.woff2', 'jetbrains-mono-latin.woff2', 'permanent-marker-latin.woff2',
];

const outDir = new URL('../assets/fonts/', import.meta.url);
await mkdir(outDir, { recursive: true });
const written = [];

for (const { slug, query } of FAMILIES) {
  const res = await fetch(`https://fonts.googleapis.com/css2?family=${query}&display=swap`, { headers: { 'User-Agent': UA } });
  if (!res.ok) throw new Error(`${slug}: HTTP ${res.status}`);
  const css = await res.text();
  const blocks = [...css.matchAll(/\/\* latin \*\/\s*@font-face\s*\{([^}]*)\}/g)].map((m) => m[1]);
  if (!blocks.length) throw new Error(`${slug}: bloco latin não encontrado`);
  const byUrl = new Map();
  for (const block of blocks) {
    const url = block.match(/url\((https:[^)]+\.woff2)\)/)[1];
    const weight = block.match(/font-weight:\s*(\d+)/)[1];
    if (!byUrl.has(url)) byUrl.set(url, weight);
  }
  // Um arquivo só = fonte variável (ou peso único): nome "-latin". Vários = um por peso.
  for (const [url, weight] of byUrl) {
    const name = byUrl.size === 1 ? `${slug}-latin.woff2` : `${slug}-${weight}.woff2`;
    const file = await fetch(url);
    if (!file.ok) throw new Error(`${name}: HTTP ${file.status}`);
    await writeFile(new URL(name, outDir), Buffer.from(await file.arrayBuffer()));
    written.push(name);
  }
}

const missing = EXPECTED.filter((n) => !written.includes(n));
if (missing.length) throw new Error(`Arquivos esperados não gerados: ${missing.join(', ')}. Gerados: ${written.join(', ')}`);
console.log('Fontes:', written.join(', '));
