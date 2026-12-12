// What scan-garments and import-garment share: how the AI describes a garment, and how a picture
// becomes a stored cut-out (SAM 3 on fal when FAL_KEY is set, a plain crop otherwise).

import { fal } from 'npm:@fal-ai/client@1.11.0';
// The Deno build: the npm package loads native codecs that the Edge Runtime can't run.
import { Image } from 'https://deno.land/x/imagescript@1.3.0/mod.ts';
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2.120.0';
import { z } from 'npm:zod@4.6.7';

import { localMaterial, type Locale } from './locale.ts';
import { imageSignature } from './signature.ts';
import { CATEGORY_IDS, PATTERNS, SEASONS, STYLES } from './vocab.ts';

export { Image };

const CUTOUT_LONG_EDGE = 1024;

/** The closet's description of one garment, in its closed vocabularies. */
export const GarmentFields = {
  name: z.string().describe('Short everyday name in the requested language: garment type plus its most distinctive trait, e.g. "Camisa de cuadros". No brand.'),
  category: z.enum(CATEGORY_IDS),
  colors: z.array(z.string()).describe('1 to 3 dominant fabric colours as #RRGGBB, most dominant first. Sample the fabric itself, not shadows or highlights.'),
  pattern: z.enum(PATTERNS),
  material: z.string().nullable().describe('Main fabric if reasonably clear, in one or two words in the requested language (the prompt gives examples), else null.'),
  seasons: z.array(z.enum(SEASONS)).describe('Seasons this piece is comfortable in.'),
  formality: z.number().int().describe('1 = sport or lounge, 2 = casual, 3 = smart casual, 4 = business, 5 = black tie.'),
  styles: z.array(z.enum(STYLES)).describe('1 or 2 style families it belongs to.'),
  brand: z.string().nullable().describe('Only if a logo or label is clearly legible in the photo. Never guess.'),
};
const Described = z.object(GarmentFields);
export type Described = z.infer<typeof Described>;

export const BoxSchema = z
  .object({ x_min: z.number(), y_min: z.number(), x_max: z.number(), y_max: z.number() })
  .describe('Tight bounding box around this garment in absolute pixel coordinates of the image.');
export type Box = z.infer<typeof BoxSchema>;

/** What the app receives for each garment (apps/mobile/src/lib/ai.ts → DetectedGarment). */
export interface DetectedGarment extends Described {
  cutoutUrl: string | null;
  imagePath: string | null;
  /** Colour and texture signature of the cut-out, for spotting garments you already have. */
  signature: string | null;
}

export function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}

function hex(value: string): string | null {
  const m = value.trim().match(/^#?([0-9a-f]{6})$/i);
  return m ? `#${m[1]!.toUpperCase()}` : null;
}

/** The AI's answer, bounded: valid colours, formality 1–5, no repeated styles or seasons, the fabric in the reader's language. */
export function tidy<T extends Described>(g: T, locale: Locale): T {
  const colors = [...new Set(g.colors.map(hex).filter((c): c is string => c !== null))].slice(0, 3);
  return {
    ...g,
    name: g.name.trim().slice(0, 80),
    colors: colors.length ? colors : ['#8E9096'],
    formality: clamp(Math.round(g.formality), 1, 5),
    styles: [...new Set(g.styles)].slice(0, 2),
    seasons: [...new Set(g.seasons)],
    brand: g.brand?.trim() || null,
    material: localMaterial(g.material, locale),
  };
}

/** The box inside the image, corners in order; null when it's too small to be a garment. */
export function clampBox(box: Box, width: number, height: number): Box | null {
  const x_min = clamp(Math.round(Math.min(box.x_min, box.x_max)), 0, width);
  const x_max = clamp(Math.round(Math.max(box.x_min, box.x_max)), 0, width);
  const y_min = clamp(Math.round(Math.min(box.y_min, box.y_max)), 0, height);
  const y_max = clamp(Math.round(Math.max(box.y_min, box.y_max)), 0, height);
  return x_max - x_min >= 24 && y_max - y_min >= 24 ? { x_min, y_min, x_max, y_max } : null;
}

export function base64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}

/** SAM 3 mask for one box, as PNG bytes; null when fal isn't configured or fails. */
async function segment(imageUrl: string, box: Box): Promise<Uint8Array | null> {
  const key = Deno.env.get('FAL_KEY');
  if (!key) return null;
  fal.config({ credentials: key });
  const result = await fal.subscribe('fal-ai/sam-3/image', {
    input: { image_url: imageUrl, box_prompts: [box], apply_mask: false, output_format: 'png' },
  });
  const url = (result.data as { masks?: Array<{ url: string }> }).masks?.[0]?.url;
  if (!url) return null;
  const res = await fetch(url);
  return res.ok ? new Uint8Array(await res.arrayBuffer()) : null;
}

/** Whether some pixels are see-through: a shop's product PNG often comes already cut out. */
export function hasTransparency(bitmap: Uint8ClampedArray | Uint8Array): boolean {
  for (let i = 3; i < bitmap.length; i += 4) if (bitmap[i]! < 250) return true;
  return false;
}

/** How opaque each pixel of a mask makes the garment: by alpha if it has any, else white-on-black. */
function maskAlpha(mask: Uint8ClampedArray | Uint8Array): (i: number) => number {
  return hasTransparency(mask) ? (i) => mask[i + 3]! : (i) => Math.round(mask[i]! * 0.299 + mask[i + 1]! * 0.587 + mask[i + 2]! * 0.114);
}

/**
 * SAM 3 masks for what a text prompt names, as PNG bytes: one per thing found (both shoes of a
 * pair), the clearly weaker ones left out. Empty when it finds nothing; null without fal.
 */
export async function segmentByText(imageUrl: string, prompt: string): Promise<Uint8Array[] | null> {
  const key = Deno.env.get('FAL_KEY');
  if (!key) return null;
  fal.config({ credentials: key });
  const result = await fal.subscribe('fal-ai/sam-3/image', {
    input: { image_url: imageUrl, prompt, apply_mask: false, output_format: 'png', return_multiple_masks: true, max_masks: 4, include_scores: true },
  });
  const data = result.data as { masks?: Array<{ url: string }>; scores?: number[] };
  const masks = data.masks ?? [];
  const best = Math.max(0, ...(data.scores ?? []));
  const kept = masks.filter((_, i) => data.scores?.[i] === undefined || data.scores[i]! >= Math.max(0.3, best * 0.6));
  const bytes = await Promise.all(kept.map(async (m) => {
    const res = await fetch(m.url);
    return res.ok ? new Uint8Array(await res.arrayBuffer()) : null;
  }));
  return bytes.filter((b): b is Uint8Array => b !== null);
}

/** Below this share of the picture, a mask is a speck SAM latched onto, not the garment. */
const MIN_COVERAGE = 0.02;

/**
 * A picture with its background made transparent: the masks together (a pair of shoes is two)
 * decide what stays, and the result is cropped to them. Null when they cover next to nothing.
 */
export async function cutoutFromMasks(photo: Image, maskBytes: Uint8Array[]): Promise<{ bytes: Uint8Array; type: string; signature: string | null } | null> {
  const { width, height } = photo;
  const alpha = new Uint8Array(width * height);
  for (const bytes of maskBytes) {
    const mask = (await Image.decode(bytes)) as Image;
    if (mask.width !== width || mask.height !== height) mask.resize(width, height);
    const at = maskAlpha(mask.bitmap);
    for (let p = 0; p < alpha.length; p++) alpha[p] = Math.max(alpha[p]!, at(p * 4));
  }

  let count = 0, x0 = width, y0 = height, x1 = -1, y1 = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (alpha[y * width + x]! < 128) continue;
      count++;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
  }
  if (count < width * height * MIN_COVERAGE) return null;

  const pad = Math.round(Math.max(x1 - x0, y1 - y0) * 0.04);
  const x = clamp(x0 - pad, 0, width - 1);
  const y = clamp(y0 - pad, 0, height - 1);
  const w = clamp(x1 + 1 + pad, x + 1, width) - x;
  const h = clamp(y1 + 1 + pad, y + 1, height) - y;
  const piece = photo.clone();
  const b = piece.bitmap;
  for (let p = 0; p < alpha.length; p++) b[p * 4 + 3] = alpha[p]!;
  piece.crop(x, y, w, h);
  if (Math.max(piece.width, piece.height) > CUTOUT_LONG_EDGE) {
    if (piece.width >= piece.height) piece.resize(CUTOUT_LONG_EDGE, Image.RESIZE_AUTO);
    else piece.resize(Image.RESIZE_AUTO, CUTOUT_LONG_EDGE);
  }
  return { bytes: await piece.encode(), type: 'image/png', signature: imageSignature(piece.bitmap, piece.width, piece.height) };
}

/**
 * Crops the garment out of the photo. With a mask, everything outside it becomes transparent:
 * a white-on-black mask is read by brightness, a mask that already has transparency by alpha.
 * A photo that is already transparent stays so.
 */
async function cutout(photo: Image, box: Box, maskBytes: Uint8Array | null): Promise<{ bytes: Uint8Array; type: string; signature: string | null }> {
  const pad = Math.round(Math.max(box.x_max - box.x_min, box.y_max - box.y_min) * 0.04);
  const x = clamp(box.x_min - pad, 0, photo.width - 1);
  const y = clamp(box.y_min - pad, 0, photo.height - 1);
  const w = clamp(box.x_max + pad, x + 1, photo.width) - x;
  const h = clamp(box.y_max + pad, y + 1, photo.height) - y;
  const piece = photo.clone().crop(x, y, w, h);

  if (maskBytes) {
    const mask = (await Image.decode(maskBytes)) as Image;
    if (mask.width !== photo.width || mask.height !== photo.height) mask.resize(photo.width, photo.height);
    mask.crop(x, y, w, h);
    const at = maskAlpha(mask.bitmap);
    const p = piece.bitmap;
    for (let i = 0; i < p.length; i += 4) p[i + 3] = at(i);
  }

  if (Math.max(piece.width, piece.height) > CUTOUT_LONG_EDGE) {
    if (piece.width >= piece.height) piece.resize(CUTOUT_LONG_EDGE, Image.RESIZE_AUTO);
    else piece.resize(Image.RESIZE_AUTO, CUTOUT_LONG_EDGE);
  }
  // Only a real cut-out describes the garment alone; a box crop would describe the bed too.
  const cut = maskBytes !== null || hasTransparency(piece.bitmap);
  const signature = cut ? imageSignature(piece.bitmap, piece.width, piece.height) : null;
  return cut ? { bytes: await piece.encode(), type: 'image/png', signature } : { bytes: await piece.encodeJPEG(88), type: 'image/jpeg', signature };
}

const EXTENSION: Record<string, string> = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' };

/** Saves a garment picture in the private bucket; a year-long signed link for the app. */
export async function store(admin: SupabaseClient, userId: string, file: { bytes: Uint8Array; type: string }): Promise<{ path: string; url: string } | null> {
  const path = `${userId}/${crypto.randomUUID()}.${EXTENSION[file.type] ?? 'jpg'}`;
  const upload = await admin.storage.from('garments').upload(path, file.bytes, { contentType: file.type });
  if (upload.error) return null;
  const signed = await admin.storage.from('garments').createSignedUrl(path, 60 * 60 * 24 * 365);
  return signed.data ? { path, url: signed.data.signedUrl } : null;
}

type Pictured = Pick<DetectedGarment, 'cutoutUrl' | 'imagePath' | 'signature'>;

/**
 * One garment of a photo, cut out and stored. `photoUrl` is a short-lived link to the same photo
 * for SAM 3; without it (or without fal) the garment is cropped to its box. Never throws: a garment
 * without a picture is still worth adding.
 */
export async function cutAndStore(admin: SupabaseClient, userId: string, photo: Image, photoUrl: string | null, box: Box): Promise<Pictured> {
  try {
    const mask = photoUrl ? await segment(photoUrl, box).catch(() => null) : null;
    const cut = await cutout(photo, box, mask);
    const stored = await store(admin, userId, cut);
    return { cutoutUrl: stored?.url ?? null, imagePath: stored?.path ?? null, signature: cut.signature };
  } catch (error) {
    console.warn('cut-out failed', error);
    return { cutoutUrl: null, imagePath: null, signature: null };
  }
}
