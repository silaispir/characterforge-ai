export const STYLES = { pixel: 'crisp pixel art with a small deliberate color palette and hard pixel edges', painted: 'hand-painted stylized 2D game art with clean readable forms', ink: 'hand-drawn ink outlines and flat cel-shaded colors', render3d: 'stylized 3D game character render (modern toon-shaded 3D action/RPG look), clean PBR-like materials, soft studio key light and rim light, rendered as a 2D sprite with no background' };
export const VIEWS = { front: 'front view, looking at the viewer', side: 'side view, facing right', threequarter: 'three-quarter view, facing slightly right' };
export class HttpError extends Error { constructor(status, message, diagnostics) { super(message); this.status = status;if(diagnostics)this.diagnostics=diagnostics; } }
export function validateBrief(input) {
  if (!input || typeof input !== 'object') throw new HttpError(400, 'Geçersiz karakter bilgisi.');
  const name = typeof input.name === 'string' ? input.name.trim() : '';
  const description = typeof input.description === 'string' ? input.description.trim() : '';
  if (!name || name.length > 80) throw new HttpError(400, 'Karakter adı 1–80 karakter olmalı.');
  if (description.length < 12 || description.length > 2400) throw new HttpError(400, 'Betimleme 12–2400 karakter olmalı.');
  if (!(Object.hasOwn(STYLES, input.style))) throw new HttpError(400, 'Geçersiz görsel tarz.');
  if (!(Object.hasOwn(VIEWS, input.view))) throw new HttpError(400, 'Geçersiz kamera açısı.');
  const palette = input.palette;
  if (!Array.isArray(palette) || palette.length !== 4 || !palette.every(c => typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c))) throw new HttpError(400, 'Dört geçerli renk seçilmeli.');
  const revision = typeof input.revision === 'string' ? input.revision.trim() : '';
  if (revision.length > 1200) throw new HttpError(400, 'Düzenleme isteği çok uzun.');
  return { name, description, style: input.style, view: input.view, palette, revision };
}
export function buildPrompt(brief, isEdit = false) {
  return [
    'Create ONE original full-body 2D video game character, centered and entirely inside the image, with generous transparent padding. Output a real transparent background, no ground, no cast shadow, no text, no watermark, no border, no sprite sheet.',
    `Name: ${brief.name}. Character brief (may be Turkish): ${brief.description}`,
    `Art direction: ${STYLES[brief.style]}. Camera: ${VIEWS[brief.view]}.`,
    `Use this palette as art direction, while retaining natural skin and material colors when needed: ${brief.palette.join(', ')}.`,
    'Use a readable silhouette for a Unity 2D game and a neutral standing pose. Keep all equipment within the frame.',
    isEdit ? 'Use the supplied reference image as the character identity. Preserve face, silhouette, clothing details and palette except where a requested change requires otherwise. Reference consistency is important.' : '',
    brief.revision ? `Requested changes: ${brief.revision}` : ''
  ].filter(Boolean).join('\n');
}
export function decodePng(dataUrl, maxBytes = 8 * 1024 * 1024, maxSide = 4096) {
  if (typeof dataUrl !== 'string' || dataUrl.length > Math.ceil(maxBytes*4/3)+64 || !/^data:image\/png;base64,[A-Za-z0-9+/]+=*$/.test(dataUrl)) throw new HttpError(400, `En fazla ${Math.round(maxBytes/1024**2)} MB boyutunda PNG gerekli.`);
  const bytes = Buffer.from(dataUrl.split(',')[1], 'base64');
  if (bytes.length > maxBytes || bytes.length < 33 || bytes.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a' || bytes.subarray(12, 16).toString() !== 'IHDR') throw new HttpError(400, 'Geçerli bir PNG gerekli.');
  const width = bytes.readUInt32BE(16), height = bytes.readUInt32BE(20);
  if (!width || !height || width > maxSide || height > maxSide) throw new HttpError(400, `PNG boyutları en fazla ${maxSide} × ${maxSide} olabilir.`);
  return { bytes, width, height };
}
export function validateGeneration(input = {}) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new HttpError(400, 'Geçersiz üretim ayarları.');
  const seed = input.seed == null || input.seed === '' ? null : input.seed;
  if (seed !== null && (!Number.isInteger(seed) || seed < 0 || seed > 2147483647)) throw new HttpError(400, 'Tasarım kodu 0–2147483647 arasında tam sayı olmalı.');
  const steps = input.steps == null ? null : input.steps;
  if (steps !== null && (!Number.isInteger(steps) || steps < 8 || steps > 40)) throw new HttpError(400, 'Üretim adımı 8–40 arasında olmalı.');
  const strength = input.strength == null ? 0.35 : input.strength;
  if (!Number.isFinite(strength) || strength < 0.15 || strength > 0.65) throw new HttpError(400, 'Düzenleme miktarı %15–%65 arasında olmalı.');
  return { seed, steps, strength };
}
export function slugify(value) { return String(value).normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/ı/g, 'i').replace(/[^a-zA-Z0-9_-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'character'; }
export function validateExport(input) {
  const brief = validateBrief(input);
  const png = decodePng(input.image);
  if (![128, 256, 512, 1024].includes(input.size) || png.width !== input.size || png.height !== input.size) throw new HttpError(400, 'Görsel boyutu dışa aktarma ayarıyla uyuşmuyor.');
  if (!Number.isInteger(input.ppu) || input.ppu < 8 || input.ppu > 1024) throw new HttpError(400, 'PPU 8–1024 arasında tam sayı olmalı.');
  if (!['bottom', 'center', 'character'].includes(input.pivot)) throw new HttpError(400, 'Geçersiz pivot.');
  const pivotX = input.pivot === 'character' ? input.pivotX : 0.5;
  const pivotY = input.pivot === 'character' ? input.pivotY : input.pivot === 'center' ? 0.5 : 0;
  if (![pivotX,pivotY].every(n=>Number.isFinite(n)&&n>=0&&n<=1)) throw new HttpError(400, 'Geçersiz normalize pivot konumu.');
  const framing = input.framing ?? 'original';
  if (!['original','tight'].includes(framing)) throw new HttpError(400, 'Geçersiz çerçeve ayarı.');
  const generation = input.generation == null ? null : validateGeneration(input.generation);
  return { brief, png, slug: slugify(brief.name), size: input.size, ppu: input.ppu, pivot: input.pivot, pivotX, pivotY, framing, generation };
}
