// Local-first sync, the pure half. The phone is the source of truth for what you see; every change
// lands in an outbox and is pushed when there is a session and a connection. Pulls bring rows
// changed since the last cursor and merge them, last write wins, except for anything still waiting
// in the outbox (your unsent edit beats an older server copy).
//
// The IO half (Supabase calls, scheduling) lives in apps/mobile/src/lib/sync.ts.

import { DEFAULT_PUSH_PREFS, parsePushPrefs } from './activity';
import { isUuid } from './ids';
import type {
  Care,
  CategoryId,
  ExitReason,
  Fit,
  Formality,
  Garment,
  GarmentColor,
  GarmentStatus,
  ISODate,
  ISODateTime,
  Occasion,
  Outfit,
  Pattern,
  PlannedDay,
  Profile,
  Season,
  SizePassportEntry,
  SizeSpec,
  Slot,
  StyleArchetype,
  Visibility,
  WearLog,
} from './types';

// ------------------------------------------------------------------------------------- outbox

export type SyncTable = 'garments' | 'wear_logs' | 'outfits' | 'planned_outfits';
export type SyncOp = 'upsert' | 'delete';

/** A pending change. `rev` lets a push clear only what it actually sent. */
export interface OutboxEntry {
  op: SyncOp;
  rev: number;
}

/**
 * Keys: garment and outfit ids; dates for wear logs and planned days (one per day and person).
 * `profile` covers name, city and avatar; `sizePassport` the whole passport; `trip` the trip.
 */
export interface Outbox {
  rev: number;
  garments: Record<string, OutboxEntry>;
  wear_logs: Record<ISODate, OutboxEntry>;
  outfits: Record<string, OutboxEntry>;
  planned_outfits: Record<ISODate, OutboxEntry>;
  profile: number | null;
  sizePassport: number | null;
  trip: number | null;
  /** Cut-outs in the 'garments' bucket to delete (their garment is gone). Path → rev. */
  removeFiles: Record<string, number>;
}

export const SYNC_TABLES: readonly SyncTable[] = ['garments', 'wear_logs', 'outfits', 'planned_outfits'];

export function emptyOutbox(): Outbox {
  return { rev: 0, garments: {}, wear_logs: {}, outfits: {}, planned_outfits: {}, profile: null, sizePassport: null, trip: null, removeFiles: {} };
}

/** Records changes. A later op on the same key replaces the earlier one. */
export function mark(outbox: Outbox, table: SyncTable, keys: Iterable<string>, op: SyncOp = 'upsert'): Outbox {
  let rev = outbox.rev;
  const entries = { ...outbox[table] };
  for (const key of keys) entries[key] = { op, rev: ++rev };
  return rev === outbox.rev ? outbox : { ...outbox, rev, [table]: entries };
}

export function markFileRemoval(outbox: Outbox, paths: Iterable<string | undefined>): Outbox {
  let rev = outbox.rev;
  const removeFiles = { ...outbox.removeFiles };
  for (const path of paths) if (path) removeFiles[path] = ++rev;
  return rev === outbox.rev ? outbox : { ...outbox, rev, removeFiles };
}

/** The parts that travel whole, one per person. */
export type OutboxPart = 'profile' | 'sizePassport' | 'trip';

export function markPart(outbox: Outbox, part: OutboxPart): Outbox {
  const rev = outbox.rev + 1;
  return { ...outbox, rev, [part]: rev };
}

/**
 * After a push: drops the entries that were sent and haven't changed since. Returns the same
 * outbox when nothing went, so rows the server is holding back don't set off another push.
 */
export function acknowledge(outbox: Outbox, sent: Outbox): Outbox {
  let changed = false;
  const next: Outbox = { ...outbox };
  for (const table of SYNC_TABLES) {
    const entries = { ...outbox[table] };
    for (const [key, entry] of Object.entries(sent[table])) {
      if (entries[key]?.rev === entry.rev) {
        delete entries[key];
        changed = true;
      }
    }
    next[table] = entries;
  }
  const removeFiles = { ...outbox.removeFiles };
  for (const [path, rev] of Object.entries(sent.removeFiles)) {
    if (removeFiles[path] === rev) {
      delete removeFiles[path];
      changed = true;
    }
  }
  next.removeFiles = removeFiles;
  for (const part of ['profile', 'sizePassport', 'trip'] as const) {
    const rev = sent[part];
    if (rev !== null && rev !== undefined && outbox[part] === rev) {
      next[part] = null;
      changed = true;
    }
  }
  return changed ? next : outbox;
}

export function pendingCount(outbox: Outbox): number {
  const parts = [outbox.profile, outbox.sizePassport, outbox.trip].filter((rev) => rev !== null && rev !== undefined).length;
  return SYNC_TABLES.reduce((n, t) => n + Object.keys(outbox[t]).length, 0) + parts;
}

/** Outboxes persisted by an older build may lack newer fields. */
export function normalizeOutbox(o: Partial<Outbox> | undefined): Outbox {
  const out = { ...emptyOutbox(), ...o };
  return { ...out, profile: out.profile ?? null, sizePassport: out.sizePassport ?? null, trip: out.trip ?? null };
}

/** Everything a device already holds, queued for its first push (e.g. after signing in). */
export function outboxFor(state: { garments: Garment[]; wearLogs: WearLog[]; savedOutfits: Outfit[]; plan: PlannedDay[] }): Outbox {
  let o = emptyOutbox();
  o = mark(o, 'garments', state.garments.filter((g) => isUuid(g.id)).map((g) => g.id));
  o = mark(o, 'wear_logs', state.wearLogs.map((l) => l.date));
  o = mark(o, 'outfits', state.savedOutfits.filter((x) => isUuid(x.id)).map((x) => x.id));
  o = mark(o, 'planned_outfits', state.plan.map((d) => d.date));
  return o;
}

// ------------------------------------------------------------------------------------- rows

/** public.garments, as PostgREST returns it. */
export interface GarmentRow {
  id: string;
  owner_id: string;
  name: string;
  category: string;
  brand: string | null;
  colors: GarmentColor[];
  pattern: string;
  material: string | null;
  seasons: string[];
  formality: number;
  styles: string[];
  size: SizeSpec | null;
  fit: string | null;
  purchase_price: number | string | null;
  purchase_currency: string | null;
  purchase_date: string | null;
  purchase_store: string | null;
  purchase_url: string | null;
  image_path: string | null;
  image_signature: string | null;
  status: string;
  wears_since_wash: number;
  wears_before_wash: number | null;
  needs_ironing: boolean | null;
  care: Care | null;
  lent_to: string | null;
  visibility: string;
  favorite: boolean;
  notes: string | null;
  keep_until: string | null;
  retired_at: string | null;
  retired_reason: string | null;
  retired_price: number | string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export interface WearLogRow {
  id?: string;
  owner_id: string;
  worn_on: string;
  garment_ids: string[];
  outfit_id: string | null;
  updated_at?: string;
  deleted_at: string | null;
}

export interface OutfitRow {
  id: string;
  owner_id: string;
  name: string | null;
  occasion: string | null;
  source: string;
  garment_ids: string[];
  created_at: string;
  updated_at?: string;
  deleted_at: string | null;
}

export interface PlannedRow {
  owner_id: string;
  planned_on: string;
  garment_ids: string[];
  occasion: string | null;
  locked: boolean;
  updated_at?: string;
}

export interface ProfileRow {
  id: string;
  handle: string;
  name: string;
  avatar_hue: number;
  city: string | null;
  locale: string;
  plan: string;
  is_private: boolean;
  closet_visibility: string;
  /** Read-only for the owner: only moderation sets it. */
  suspended_at?: string | null;
  push_prefs?: unknown;
  /** Read-only for the owner: subscriptions set it. */
  plan_expires_at?: string | null;
  /** Read-only for the owner: only accept_terms() sets it. */
  terms_version?: string | null;
}

export interface SizePassportRow {
  slot: string;
  brand: string | null;
  size: SizeSpec;
  fit: string | null;
}

/** Columns the client writes; server-owned ones (updated_at) are left out. */
export type GarmentUpsert = Omit<GarmentRow, 'updated_at' | 'deleted_at'> & { deleted_at: null };

const nil = <T>(v: T | undefined): T | null => (v === undefined ? null : v);
const opt = <T>(v: T | null | undefined): T | undefined => (v === null || v === undefined ? undefined : v);

export function garmentToRow(g: Garment, ownerId: string): GarmentUpsert {
  return {
    id: g.id,
    owner_id: ownerId,
    name: g.name,
    category: g.category,
    brand: nil(g.brand),
    colors: g.colors,
    pattern: g.pattern,
    material: nil(g.material),
    seasons: g.seasons,
    formality: g.formality,
    styles: g.styles,
    size: nil(g.size),
    fit: nil(g.fit),
    purchase_price: nil(g.purchase?.price),
    purchase_currency: g.purchase?.currency ?? 'EUR',
    purchase_date: nil(g.purchase?.date),
    purchase_store: nil(g.purchase?.store),
    purchase_url: nil(g.purchase?.url),
    image_path: nil(g.imagePath),
    image_signature: nil(g.imageSignature),
    status: g.status,
    wears_since_wash: g.wearsSinceWash,
    wears_before_wash: nil(g.wearsBeforeWash),
    needs_ironing: nil(g.needsIroning),
    care: nil(g.care),
    lent_to: nil(g.lentTo),
    visibility: g.visibility,
    favorite: g.favorite ?? false,
    notes: nil(g.notes),
    keep_until: nil(g.keepUntil),
    retired_at: nil(g.retired?.date),
    retired_reason: nil(g.retired?.reason),
    retired_price: nil(g.retired?.price),
    created_at: g.createdAt,
    deleted_at: null,
  };
}

/**
 * Server row → local garment. `imageUri` isn't stored on the server (it's a signed URL or a local
 * file), so the caller passes the one it already has, if any.
 */
export function rowToGarment(r: GarmentRow, imageUri?: string): Garment {
  const price = r.purchase_price === null ? undefined : Number(r.purchase_price);
  const purchase =
    price !== undefined || r.purchase_date || r.purchase_store || r.purchase_url
      ? { price, currency: opt(r.purchase_currency), date: opt(r.purchase_date), store: opt(r.purchase_store), url: opt(r.purchase_url) }
      : undefined;
  return {
    id: r.id,
    name: r.name,
    category: r.category as CategoryId,
    brand: opt(r.brand),
    colors: r.colors ?? [],
    pattern: r.pattern as Pattern,
    material: opt(r.material),
    seasons: r.seasons as Season[],
    formality: r.formality as Formality,
    styles: r.styles as StyleArchetype[],
    size: opt(r.size),
    fit: opt(r.fit) as Fit | undefined,
    purchase,
    imageUri,
    imagePath: opt(r.image_path),
    imageSignature: opt(r.image_signature),
    status: r.status as GarmentStatus,
    wearsSinceWash: r.wears_since_wash,
    wearsBeforeWash: opt(r.wears_before_wash),
    needsIroning: opt(r.needs_ironing),
    care: opt(r.care),
    lentTo: opt(r.lent_to),
    visibility: r.visibility as Visibility,
    favorite: r.favorite || undefined,
    notes: opt(r.notes),
    keepUntil: opt(r.keep_until),
    retired:
      r.retired_at && r.retired_reason
        ? { date: r.retired_at, reason: r.retired_reason as ExitReason, ...(r.retired_price === null ? {} : { price: Number(r.retired_price) }) }
        : undefined,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

export function wearLogToRow(l: WearLog, ownerId: string, deleted = false): WearLogRow {
  return { owner_id: ownerId, worn_on: l.date, garment_ids: l.garmentIds, outfit_id: nil(l.outfitId), deleted_at: deleted ? new Date().toISOString() : null };
}

export function rowToWearLog(r: WearLogRow): WearLog {
  return { id: r.id ?? `log_${r.worn_on}`, date: r.worn_on, garmentIds: r.garment_ids, outfitId: opt(r.outfit_id) };
}

export function outfitToRow(o: Outfit, ownerId: string): OutfitRow {
  return {
    id: o.id,
    owner_id: ownerId,
    name: nil(o.name),
    occasion: nil(o.occasion),
    source: o.source,
    garment_ids: o.garmentIds,
    created_at: o.createdAt,
    deleted_at: null,
  };
}

export function rowToOutfit(r: OutfitRow): Outfit {
  return { id: r.id, garmentIds: r.garment_ids, name: opt(r.name), occasion: opt(r.occasion) as Occasion | undefined, createdAt: r.created_at, source: r.source as Outfit['source'] };
}

/** A cleared day travels as an empty list so other devices drop it too. */
export function planDayToRow(d: PlannedDay | undefined, date: ISODate, ownerId: string): PlannedRow {
  return { owner_id: ownerId, planned_on: date, garment_ids: d?.garmentIds ?? [], occasion: nil(d?.occasion), locked: d?.locked ?? false };
}

export function rowToPlanDay(r: PlannedRow): PlannedDay | null {
  if (r.garment_ids.length === 0) return null;
  return { date: r.planned_on, garmentIds: r.garment_ids, occasion: opt(r.occasion) as Occasion | undefined, locked: r.locked || undefined };
}

export function profileToRow(p: Profile): Pick<ProfileRow, 'name' | 'avatar_hue' | 'city' | 'is_private' | 'closet_visibility' | 'push_prefs'> {
  return {
    name: p.name,
    avatar_hue: p.avatarHue,
    city: nil(p.city),
    is_private: p.isPrivate ?? true,
    closet_visibility: p.closetVisibility ?? 'friends',
    push_prefs: p.pushPrefs ?? DEFAULT_PUSH_PREFS,
  };
}

export function rowToProfile(r: ProfileRow, passport: SizePassportEntry[]): Profile {
  return {
    name: r.name,
    handle: r.handle,
    avatarHue: r.avatar_hue,
    city: opt(r.city),
    sizePassport: passport,
    isPrivate: r.is_private ?? true,
    closetVisibility: (r.closet_visibility as Visibility | undefined) ?? 'friends',
    suspendedAt: opt(r.suspended_at),
    pushPrefs: parsePushPrefs(r.push_prefs),
    plan: r.plan === 'pro' || r.plan === 'pro_plus' ? r.plan : 'free',
    planExpiresAt: opt(r.plan_expires_at),
    termsVersion: opt(r.terms_version),
  };
}

export function passportToRows(entries: SizePassportEntry[]): SizePassportRow[] {
  return entries.map((e) => ({ slot: e.slot, brand: nil(e.brand), size: e.size, fit: nil(e.fit) }));
}

export function rowsToPassport(rows: SizePassportRow[]): SizePassportEntry[] {
  return rows.map((r) => ({ slot: r.slot as Slot, brand: opt(r.brand), size: r.size, fit: opt(r.fit) as Fit | undefined }));
}

// ------------------------------------------------------------------------------------- merge

export interface RemoteChange<T> {
  key: string;
  /** null = deleted on the server. */
  value: T | null;
}

/**
 * Applies remote changes to a local list. Keys still in the outbox are skipped: the local edit
 * is newer and will be pushed. Unchanged keys keep their object identity (cheap re-renders).
 */
export function mergeRemote<T>(local: T[], changes: RemoteChange<T>[], keyOf: (item: T) => string, pending: Record<string, unknown>): T[] {
  if (changes.length === 0) return local;
  const byKey = new Map(local.map((item) => [keyOf(item), item]));
  for (const change of changes) {
    if (change.key in pending) continue;
    if (change.value === null) byKey.delete(change.key);
    else byKey.set(change.key, change.value);
  }
  return [...byKey.values()];
}

/** Newest server timestamp in a batch, to use as the next pull cursor. */
export function latestCursor(current: ISODateTime | null, rows: Array<{ updated_at?: string }>): ISODateTime | null {
  let best = current;
  for (const r of rows) if (r.updated_at && (!best || r.updated_at > best)) best = r.updated_at;
  return best;
}

/**
 * Pull window start. Rows committed slightly out of timestamp order would be missed by a strict
 * "after the cursor", so pulls overlap a few seconds; merging is idempotent.
 */
export function pullSince(cursor: ISODateTime | null, overlapMs = 5000): ISODateTime | null {
  if (!cursor) return null;
  return new Date(new Date(cursor).getTime() - overlapMs).toISOString();
}

// ------------------------------------------------------------------------------------- images

/**
 * Expiry (ms since epoch) of a Supabase signed URL, read from its token. null when the URL isn't
 * a signed one (a local file, a public URL) or can't be read.
 */
export function signedUrlExpiry(url: string | undefined): number | null {
  const token = url?.match(/[?&]token=([^&#]+)/)?.[1];
  const payload = token?.split('.')[1];
  if (!payload) return null;
  try {
    const b64 = payload.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(payload.length / 4) * 4, '=');
    const exp = (JSON.parse(globalThis.atob(b64)) as { exp?: unknown }).exp;
    return typeof exp === 'number' ? exp * 1000 : null;
  } catch {
    return null;
  }
}

/**
 * Does the garment's stored picture still have its background? The server keeps a transparent
 * cut-out as PNG and only a plain crop as JPEG (scan without fal, or a shop photo on white), so the
 * extension says. Only those can go through remove-background.
 */
export function hasBackground(g: Pick<Garment, 'imagePath'>): boolean {
  return !!g.imagePath && /\.jpe?g$/i.test(g.imagePath);
}

/** Should this garment get a fresh signed URL for its cut-out? */
export function needsImageUrl(g: Pick<Garment, 'imagePath' | 'imageUri'>, now: number, marginMs = 30 * 86_400_000): boolean {
  if (!g.imagePath) return false;
  if (!g.imageUri) return true;
  const exp = signedUrlExpiry(g.imageUri);
  return exp !== null && exp - now < marginMs;
}
