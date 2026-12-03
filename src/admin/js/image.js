// Pengolahan gambar di browser: perkecil lebar, simpan sebagai WebP.

import { slugify } from '../../shared/text.js';

const MAX_WIDTH = 1440;
const QUALITY = 0.8;

function loadImage(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Berkas gambar tidak bisa dibaca. Coba format JPG, PNG, atau WebP.'));
    };
    img.src = url;
  });
}

/** Ubah berkas gambar menjadi { bytes, mime, ext, width, height, name }. */
export async function processImage(file, { maxWidth = MAX_WIDTH, quality = QUALITY } = {}) {
  if (!file || !String(file.type).startsWith('image/')) {
    throw new Error('Pilih berkas gambar (JPG, PNG, atau WebP).');
  }
  const img = await loadImage(file);
  const scale = Math.min(1, maxWidth / (img.naturalWidth || 1));
  const width = Math.max(1, Math.round(img.naturalWidth * scale));
  const height = Math.max(1, Math.round(img.naturalHeight * scale));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(img, 0, 0, width, height);

  let blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/webp', quality));
  let ext = 'webp';
  if (!blob || blob.type !== 'image/webp') {
    blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality));
    ext = 'jpg';
  }
  if (!blob) throw new Error('Browser ini tidak bisa mengolah gambar.');
  const bytes = new Uint8Array(await blob.arrayBuffer());
  return { bytes, mime: blob.type, ext, width, height, name: slugify(file.name.replace(/\.[^.]+$/, '')) };
}
