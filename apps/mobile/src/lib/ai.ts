import {
  defaultVisibility,
  createId,
  demoScanResult,
  newId,
  generateOutfits,
  guessFromLink,
  guessOrder,
  nearestFamily,
  productUrl,
  readsOnDevice,
  redactOrder,
  sizeFromLabel,
  category as categoryDef,
  type CategoryId,
  type Garment,
  type LinkGuess,
  type Locale,
  type Occasion,
  type OrderGuess,
  type OrderItem,
  type Pattern,
  type Purchase,
  type ScoredOutfit,
  type Season,
  type StyleArchetype,
  type WeatherSnapshot,
} from '@closeteca/core';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

import { localToday } from './format';
import { currentLocale } from './i18n';
import { readShopPage } from './page-reader';
import { accountId, useCloset } from './store';
import { supabase } from './supabase';
import { IMAGE_URL_TTL } from './sync';

export interface ScanResult {
  garments: Garment[];
  demo: boolean;
  /** A shop link whose page couldn't be read: the garment comes from the link's own words. */
  partial?: boolean;
}

/** Shape returned by the `scan-garments` Edge Function (see supabase/functions). */
interface DetectedGarment {
  name: string;
  category: CategoryId;
  colors: string[];
  pattern: Pattern;
  material: string | null;
  seasons: Season[];
  formality: number;
  styles: StyleArchetype[];
  brand: string | null;
  cutoutUrl: string | null;
  imagePath: string | null;
  signature: string | null;
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Long edge we send for analysis: under Claude's 2576 px limit, so box coordinates match the file. */
const SCAN_LONG_EDGE = 2048;

/** Downscale before upload: faster, cheaper, and the detected boxes stay in this image's pixels. */
async function prepare(uri: string): Promise<{ uri: string; width: number; height: number }> {
  const probe = await ImageManipulator.manipulate(uri).renderAsync();
  const landscape = probe.width >= probe.height;
  const ctx = ImageManipulator.manipulate(uri);
  if (Math.max(probe.width, probe.height) > SCAN_LONG_EDGE) ctx.resize(landscape ? { width: SCAN_LONG_EDGE } : { height: SCAN_LONG_EDGE });
  const image = await ctx.renderAsync();
  const saved = await image.saveAsync({ compress: 0.85, format: SaveFormat.JPEG });
  return { uri: saved.uri, width: saved.width, height: saved.height };
}

function fromDetected(d: DetectedGarment): Garment {
  const def = categoryDef(d.category);
  const now = new Date().toISOString();
  return {
    id: newId(),
    name: d.name,
    category: d.category,
    brand: d.brand ?? undefined,
    // Denim is the cloth's colour: only the main one; a second (stitching, a print) is its own.
    colors: d.colors.slice(0, 2).map((hex, i) => ({ hex, family: d.pattern === 'denim' && i === 0 ? 'denim' : nearestFamily(hex) })),
    pattern: d.pattern,
    material: d.material ?? undefined,
    seasons: d.seasons.length ? d.seasons : def.defaultSeasons,
    formality: Math.min(5, Math.max(1, Math.round(d.formality))) as Garment['formality'],
    styles: d.styles,
    imageUri: d.cutoutUrl ?? undefined,
    imagePath: d.imagePath ?? undefined,
    imageSignature: d.signature ?? undefined,
    status: 'available',
    wearsSinceWash: 0,
    visibility: defaultVisibility(useCloset.getState().profile),
    createdAt: now,
    updatedAt: now,
  };
}

/**
 * Photo → garments. Signed in: upload to the private `scans` bucket and run the SAM 3 + Claude
 * pipeline. In the demo or as a guest: a convincing simulation so the flow can be tried.
 */
export async function scanPhoto(uri: string, seed: number, locale: Locale): Promise<ScanResult> {
  const owner = accountId();
  if (!supabase || !owner) {
    await wait(3200);
    return { garments: demoScanResult(seed, localToday(), useCloset.getState().garments, currentLocale()), demo: true };
  }
  const prepared = await prepare(uri);
  const body = await (await fetch(prepared.uri)).arrayBuffer();
  const path = `${owner}/${createId('scan')}.jpg`;
  const upload = await supabase.storage.from('scans').upload(path, body, { contentType: 'image/jpeg' });
  if (upload.error) throw upload.error;
  const { data, error } = await supabase.functions.invoke<{ garments: DetectedGarment[] }>('scan-garments', {
    body: { path, width: prepared.width, height: prepared.height, locale },
  });
  if (error) throw error;
  return { garments: (data?.garments ?? []).map(fromDetected), demo: false };
}

/** The garment's new picture, without its background. */
export type GarmentPicture = Required<Pick<Garment, 'imageUri' | 'imagePath'>> & Pick<Garment, 'imageSignature'>;

export type CutoutErrorCode = 'no_garment' | 'quota_exceeded' | 'failed';

export class CutoutError extends Error {
  constructor(readonly code: CutoutErrorCode) {
    super(code);
  }
}

/**
 * A garment whose stored picture still has its background (hasBackground) → the same picture cut
 * out by SAM 3 on the server. Only for an account: the demo's garments are drawn, not photographed.
 */
export async function removeBackground(g: Pick<Garment, 'imagePath' | 'category' | 'name'>): Promise<GarmentPicture> {
  if (!supabase || !accountId() || !g.imagePath) throw new CutoutError('failed');
  const { data, error } = await supabase.functions.invoke<{ imagePath: string; cutoutUrl: string; signature: string | null }>('remove-background', {
    body: { imagePath: g.imagePath, category: g.category, name: g.name },
  });
  if (error || !data) {
    const code = error ? await functionError(error) : null;
    throw new CutoutError(code === 'no_garment' || code === 'quota_exceeded' ? code : 'failed');
  }
  // Signed here, like every picture the app shows: with the app's own address and a link that lasts
  // a year (the function's address is the server's own, unreachable from a phone on a local stack).
  const signed = await supabase.storage.from('garments').createSignedUrl(data.imagePath, IMAGE_URL_TTL);
  return { imageUri: signed.data?.signedUrl ?? data.cutoutUrl, imagePath: data.imagePath, imageSignature: data.signature ?? undefined };
}

/** What import-garment adds: where it was bought. */
interface LinkedGarment extends DetectedGarment {
  purchase: { price: number | null; currency: string | null; store: string; url: string };
}

export type ImportErrorCode = 'not_clothing' | 'quota_exceeded' | 'failed';

export class ImportError extends Error {
  constructor(readonly code: ImportErrorCode) {
    super(code);
  }
}

/** The error code an Edge Function answered with ({ error: 'quota_exceeded' }), if any. */
async function functionError(error: unknown): Promise<string | null> {
  const context = (error as { context?: Response }).context;
  if (!context || typeof context.json !== 'function') return null;
  return context
    .clone()
    .json()
    .then((body: { error?: string }) => body.error ?? null)
    .catch(() => null);
}

function fromGuess(guess: LinkGuess): Garment {
  const def = categoryDef(guess.category);
  const garment = fromDetected({
    name: guess.name,
    category: guess.category,
    colors: guess.colors,
    pattern: guess.pattern,
    material: null,
    seasons: def.defaultSeasons,
    formality: def.defaultFormality,
    styles: [],
    brand: null,
    cutoutUrl: null,
    imagePath: null,
    signature: null,
  });
  return { ...garment, purchase: { store: guess.store, url: guess.url } };
}

/**
 * A shop link (or the text a shop app shares) → one garment. Signed in: the import-garment
 * function reads the page, or the phone does for shops that turn our server away (page-reader);
 * when neither can, the link's own words fill it in. In the demo or as a guest, only the link's
 * words.
 */
export async function importLink(text: string, locale: Locale): Promise<ScanResult> {
  const guess = guessFromLink(text, locale);
  const url = productUrl(text);
  if (!guess || !url) throw new ImportError('failed');
  if (!supabase || !accountId()) {
    await wait(1800);
    return { garments: [fromGuess(guess)], demo: true };
  }
  const page = readsOnDevice(url) ? await readShopPage(url) : null;
  const { data, error } = await supabase.functions.invoke<{ garment: LinkedGarment }>('import-garment', { body: page ? { url, locale, page } : { url, locale } });
  if (error || !data?.garment) {
    const code = error ? await functionError(error) : null;
    if (code === 'unreadable') return { garments: [fromGuess(guess)], demo: false, partial: true };
    throw new ImportError(code === 'not_clothing' || code === 'quota_exceeded' ? code : 'failed');
  }
  const { purchase, ...detected } = data.garment;
  return {
    garments: [{ ...fromDetected(detected), purchase: { price: purchase.price ?? undefined, currency: purchase.currency ?? undefined, store: purchase.store, url: purchase.url } }],
    demo: false,
  };
}

/** Where it was bought, with only what's known. */
function purchaseOf(store: string | null, price: number | null | undefined, currency: string | null | undefined, date: string | null, url: string | null): Purchase {
  return {
    ...(store ? { store } : {}),
    ...(price !== null && price !== undefined ? { price } : {}),
    ...(currency ? { currency } : {}),
    ...(date ? { date } : {}),
    ...(url ? { url } : {}),
  };
}

function fromOrderItem(item: OrderItem, order: OrderGuess): Garment {
  const def = categoryDef(item.category);
  const garment = fromDetected({
    name: item.name,
    category: item.category,
    colors: item.colors,
    pattern: item.pattern,
    material: null,
    seasons: def.defaultSeasons,
    formality: def.defaultFormality,
    styles: [],
    brand: null,
    cutoutUrl: null,
    imagePath: null,
    signature: null,
  });
  return { ...garment, ...(item.size ? { size: item.size } : {}), purchase: purchaseOf(order.store, item.price, item.currency ?? order.currency, order.date, null) };
}

/** What import-order answers for each item. */
interface OrderedGarment extends DetectedGarment {
  size: string | null;
  purchase: { price: number | null; url: string | null };
}

interface ReadOrder {
  store: string | null;
  currency: string | null;
  date: string | null;
  items: OrderedGarment[];
}

export interface OrderResult extends ScanResult {
  store: string | null;
}

/**
 * The text of an order confirmation → its garments, each with its size and where and when it was
 * bought. The text leaves the phone without what says who you are (redactOrder). Signed in, the
 * import-order function reads it with Claude; in the demo or as a guest, it's read here, line by
 * line, and never sent.
 */
export async function importOrder(text: string, locale: Locale): Promise<OrderResult> {
  const clean = redactOrder(text);
  if (!supabase || !accountId()) {
    await wait(1600);
    const order = guessOrder(clean, locale, localToday());
    if (!order.items.length) throw new ImportError('not_clothing');
    return { garments: order.items.map((item) => fromOrderItem(item, order)), demo: true, store: order.store };
  }
  const { data, error } = await supabase.functions.invoke<{ order: ReadOrder }>('import-order', { body: { text: clean, locale } });
  if (error || !data?.order) {
    const code = error ? await functionError(error) : null;
    throw new ImportError(code === 'not_clothing' || code === 'quota_exceeded' ? code : 'failed');
  }
  const { order } = data;
  return {
    garments: order.items.map(({ size, purchase, ...detected }) => {
      const garment = fromDetected(detected);
      const spec = size ? sizeFromLabel(size, garment.category) : undefined;
      return { ...garment, ...(spec ? { size: spec } : {}), purchase: purchaseOf(order.store, purchase.price, order.currency, order.date, purchase.url) };
    }),
    demo: false,
    store: order.store,
  };
}

const OCCASION_HINTS: Array<[RegExp, Occasion]> = [
  [/boda|wedding|gala|ceremon|traje|suit/i, 'formal'],
  [/oficina|trabajo|reuni|office|work|meeting|entrevista|interview/i, 'work'],
  [/cita|date|cena|dinner/i, 'date'],
  [/fiesta|party|concierto|concert|club/i, 'party'],
  [/gym|gimnasio|correr|run|deporte|sport|pádel|padel/i, 'sport'],
  [/viaje|travel|aeropuerto|airport|vuelo|flight/i, 'travel'],
];

export function guessOccasion(text: string): Occasion {
  return OCCASION_HINTS.find(([re]) => re.test(text))?.[1] ?? 'everyday';
}

/** "24 °C", "a 30 grados" → 24 / 30. */
export function guessTemperature(text: string): number | undefined {
  const m = text.match(/(-?\d{1,2})\s*(?:°|º|grados|degrees|c\b)/i);
  return m ? Number(m[1]) : undefined;
}

export interface StylistAnswer {
  outfit: ScoredOutfit | undefined;
  occasion: Occasion;
  note?: string;
  demo: boolean;
}

/** Free-text request → one look from the user's own clothes. */
export async function askStylist(prompt: string, garments: Garment[], weather: WeatherSnapshot | undefined, seed: number, locale: Locale): Promise<StylistAnswer> {
  const occasion = guessOccasion(prompt);
  const temp = guessTemperature(prompt);
  const context = temp !== undefined ? { date: localToday(), tempMax: temp + 3, tempMin: temp - 5, precipitation: 0, condition: 'clear' as const } : weather;

  if (supabase && accountId()) {
    const { data, error } = await supabase.functions.invoke<{ garmentIds: string[]; note: string }>('suggest-outfits', {
      body: { prompt, occasion, weather: context, garments: garments.map(compactGarment), locale },
    });
    if (!error && data?.garmentIds?.length) {
      return { outfit: { garmentIds: data.garmentIds, score: 1, reasons: [] }, occasion, note: data.note, demo: false };
    }
  }
  await wait(900);
  const [outfit] = generateOutfits(garments, { date: localToday(), weather: context, occasion, seed }, 1);
  return { outfit, occasion, demo: true };
}

/** What the stylist needs to know about each garment, nothing more (privacy + tokens). */
export function compactGarment(g: Garment) {
  return {
    id: g.id,
    name: g.name,
    category: g.category,
    colors: g.colors.map((c) => c.family),
    pattern: g.pattern,
    formality: g.formality,
    styles: g.styles,
    status: g.status,
    seasons: g.seasons,
  };
}
