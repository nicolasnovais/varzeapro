// Preparação da foto de perfil: recorte quadrado, até 512 px, WebP.

export const AVATAR_MAX = 512;
export const RAW_MAX_BYTES = 15 * 1024 * 1024;
export const UPLOAD_MAX_BYTES = 2 * 1024 * 1024;

export function squareCrop(width, height) {
  const size = Math.min(width, height);
  return { sx: Math.floor((width - size) / 2), sy: Math.floor((height - size) / 2), size };
}

export function outputSize(size, max = AVATAR_MAX) {
  return Math.min(size, max);
}

export function checkRawFile({ type, size }) {
  if (!String(type).startsWith('image/')) return 'Escolha um arquivo de imagem (JPG, PNG ou WebP).';
  if (size > RAW_MAX_BYTES) return 'A imagem é muito grande (máximo 15 MB).';
  return null;
}

const toBlob = (canvas, type, quality) => new Promise((resolve) => canvas.toBlob(resolve, type, quality));

// Exporta o canvas como WebP. Safari antigo não gera WebP e devolve PNG; nesse caso usamos JPEG.
export async function canvasToUpload(canvas, quality) {
  let blob = await toBlob(canvas, 'image/webp', quality);
  if (!blob || blob.type !== 'image/webp') blob = await toBlob(canvas, 'image/jpeg', quality);
  if (!blob) throw new Error('VP_IMAGE_UNREADABLE');
  if (blob.size > UPLOAD_MAX_BYTES) throw new Error('VP_IMAGE_TOO_BIG');
  return blob;
}

// Só roda no navegador.
export async function processAvatar(file) {
  let bitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error('VP_IMAGE_UNREADABLE');
  }
  const { sx, sy, size } = squareCrop(bitmap.width, bitmap.height);
  const out = outputSize(size);
  const canvas = document.createElement('canvas');
  canvas.width = out;
  canvas.height = out;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bitmap, sx, sy, size, size, 0, 0, out, out);
  bitmap.close?.();

  return canvasToUpload(canvas, 0.85);
}
