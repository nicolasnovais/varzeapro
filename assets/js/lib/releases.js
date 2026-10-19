// Novidades por versão. O pop-up abre quando a última versão não é a que a pessoa marcou como "Ciente".
const SP_OFFSET_MS = -3 * 3600000;
const pad = (n) => String(n).padStart(2, '0');

export function pendingRelease(latest, lastSeen) {
  return latest && latest.version !== lastSeen ? latest : null;
}

export function formatReleaseDate(iso) {
  const d = new Date(Date.parse(iso) + SP_OFFSET_MS);
  return `${pad(d.getUTCDate())}/${pad(d.getUTCMonth() + 1)}/${d.getUTCFullYear()}`;
}
