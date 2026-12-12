// Local-first sync, the IO half: push the outbox, pull what changed, merge. The rules (outbox,
// row mapping, merge) live in @closeteca/core/sync and are unit tested there.

import {
  acknowledge,
  garmentToRow,
  isGarmentLimitError,
  latestCursor,
  mergeRemote,
  needsImageUrl,
  normalizeOutbox,
  outfitToRow,
  passportToRows,
  markPart,
  mergeTrip,
  tripToRow,
  planDayToRow,
  profileToRow,
  pullSince,
  rowToGarment,
  rowToOutfit,
  rowToPlanDay,
  rowToProfile,
  rowToWearLog,
  rowsToPassport,
  wearLogToRow,
  type Garment,
  type GarmentRow,
  type Outbox,
  type OutfitRow,
  type PlannedRow,
  type ProfileRow,
  type RemoteChange,
  type SizePassportRow,
  type TripRow,
  type WearLogRow,
} from '@closeteca/core';
import { useEffect } from 'react';
import { AppState } from 'react-native';
import { create } from 'zustand';

import { useCloset, type Cursors } from './store';
import { supabase } from './supabase';

export type SyncStatus = 'idle' | 'syncing' | 'offline' | 'error';

/** Transient (not persisted): what the sync engine is doing right now. */
export const useSyncStatus = create<{ status: SyncStatus }>(() => ({ status: 'idle' }));
const setStatus = (status: SyncStatus) => useSyncStatus.setState({ status });

const PAGE = 1000; // supabase/config.toml [api] max_rows
const CHUNK = 200;
export const IMAGE_URL_TTL = 60 * 60 * 24 * 365; // seconds; refreshed a month before it runs out
const DEBOUNCE_MS = 1500;
const POLL_MS = 3 * 60_000;
/** With live sync connected, polling is only a safety net: every this many rounds. */
const LIVE_POLL_EVERY = 5;

let live = false;
/** Set by the live channel (live.ts): connected means other devices' changes arrive on their own. */
export function setLive(connected: boolean): void {
  live = connected;
}

class SyncAborted extends Error {}

interface PgError {
  code?: string;
  message: string;
}

export function check<T>(res: { data: T; error: PgError | null }): T {
  if (res.error) throw Object.assign(new Error(res.error.message), { code: res.error.code });
  return res.data;
}

export const chunks = <T,>(items: T[], size = CHUNK) => Array.from({ length: Math.ceil(items.length / size) }, (_, i) => items.slice(i * size, (i + 1) * size));

/** Postgres rejected the data itself (bad value, failed check): retrying won't help. */
const isDataError = (e: unknown) => /^(22|23)/.test(String((e as { code?: string }).code ?? ''));

export function isNetworkError(e: unknown): boolean {
  const msg = String((e as Error)?.message ?? e);
  return /network|fetch|timeout|offline|Failed to fetch|AuthRetryableFetchError/i.test(msg);
}

/**
 * Upserts in chunks. If a chunk is rejected for its data, rows go one by one and the bad ones are
 * returned so they can leave the outbox instead of blocking it forever. Garments refused because
 * a free closet is full are `held`: they stay in the outbox and go up once there's room.
 */
async function upsertRows(table: string, rows: object[], onConflict?: string, keyOf?: (row: never) => string): Promise<{ rejected: string[]; held: string[] }> {
  const rejected: string[] = [];
  const held: string[] = [];
  if (!supabase) return { rejected, held };
  for (const batch of chunks(rows)) {
    try {
      check(await supabase.from(table).upsert(batch, onConflict ? { onConflict } : undefined));
    } catch (e) {
      if (!(isDataError(e) || isGarmentLimitError(e)) || !keyOf) throw e;
      for (const row of batch) {
        try {
          check(await supabase.from(table).upsert(row, onConflict ? { onConflict } : undefined));
        } catch (rowError) {
          if (isGarmentLimitError(rowError)) {
            held.push(keyOf(row as never));
            continue;
          }
          if (!isDataError(rowError)) throw rowError;
          console.warn(`[sync] ${table} row rejected`, rowError);
          rejected.push(keyOf(row as never));
        }
      }
    }
  }
  return { rejected, held };
}

async function softDelete(table: 'garments' | 'outfits', ids: string[]) {
  if (!supabase || ids.length === 0) return;
  const deletedAt = new Date().toISOString();
  for (const batch of chunks(ids)) check(await supabase.from(table).update({ deleted_at: deletedAt }).in('id', batch));
}

// ------------------------------------------------------------------------------------- push

async function push(userId: string): Promise<void> {
  if (!supabase) return;
  const s = useCloset.getState();
  const sent = normalizeOutbox(s.outbox);
  const entries = (table: keyof Pick<Outbox, 'garments' | 'wear_logs' | 'outfits' | 'planned_outfits'>) => Object.entries(sent[table]);
  const rejected: Outbox = { ...sent, garments: {}, wear_logs: {}, outfits: {}, planned_outfits: {} };

  // Garments (in the closet or in the history)
  const garmentsById = new Map([...s.garments, ...s.retired].map((g) => [g.id, g]));
  const garmentUps = entries('garments').filter(([, e]) => e.op === 'upsert').map(([id]) => garmentsById.get(id)).filter((g): g is Garment => !!g);
  const garmentDels = entries('garments').filter(([id, e]) => e.op === 'delete' || !garmentsById.has(id)).map(([id]) => id);
  const garmentResult = await upsertRows('garments', garmentUps.map((g) => garmentToRow(g, userId)), undefined, (r: { id: string }) => r.id);
  for (const id of garmentResult.rejected) rejected.garments[id] = sent.garments[id]!;
  const held = new Set(garmentResult.held);
  await softDelete('garments', garmentDels);

  // Wear logs (one per day; a removed day travels as a tombstone)
  const logsByDate = new Map(s.wearLogs.map((l) => [l.date, l]));
  const logRows = entries('wear_logs').map(([date, e]) => {
    const log = e.op === 'upsert' ? logsByDate.get(date) : undefined;
    return log ? wearLogToRow(log, userId) : wearLogToRow({ id: '', date, garmentIds: [] }, userId, true);
  });
  for (const date of (await upsertRows('wear_logs', logRows, 'owner_id,worn_on', (r: { worn_on: string }) => r.worn_on)).rejected) rejected.wear_logs[date] = sent.wear_logs[date]!;

  // Saved outfits
  const outfitsById = new Map(s.savedOutfits.map((o) => [o.id, o]));
  const outfitUps = entries('outfits').filter(([id, e]) => e.op === 'upsert' && outfitsById.has(id)).map(([id]) => outfitToRow(outfitsById.get(id)!, userId));
  const outfitDels = entries('outfits').filter(([id, e]) => e.op === 'delete' || !outfitsById.has(id)).map(([id]) => id);
  for (const id of (await upsertRows('outfits', outfitUps, undefined, (r: { id: string }) => r.id)).rejected) rejected.outfits[id] = sent.outfits[id]!;
  await softDelete('outfits', outfitDels);

  // Planned week (a cleared day is sent with no garments)
  const planByDate = new Map(s.plan.map((d) => [d.date, d]));
  const planRows = entries('planned_outfits').map(([date]) => planDayToRow(planByDate.get(date), date, userId));
  for (const date of (await upsertRows('planned_outfits', planRows, 'owner_id,planned_on', (r: { planned_on: string }) => r.planned_on)).rejected) rejected.planned_outfits[date] = sent.planned_outfits[date]!;

  // Profile and size passport
  if (sent.profile !== null) check(await supabase.from('profiles').update(profileToRow(s.profile)).eq('id', userId));
  if (sent.sizePassport !== null) check(await supabase.rpc('replace_size_passport', { entries: passportToRows(s.profile.sizePassport) }));

  // The trip, whole (a cleared one goes up as null so the other phones clear it too)
  if (sent.trip !== null) check(await supabase.from('trips').upsert(tripToRow(s.trip, userId), { onConflict: 'owner_id' }));

  // Cut-outs of deleted garments (only ever inside the user's own folder)
  const files = Object.keys(sent.removeFiles).filter((p) => p.startsWith(`${userId}/`));
  if (files.length) check(await supabase.storage.from('garments').remove(files));

  if (useCloset.getState().account?.userId !== userId) throw new SyncAborted();
  if (Object.keys(rejected.garments).length + Object.keys(rejected.wear_logs).length + Object.keys(rejected.outfits).length + Object.keys(rejected.planned_outfits).length) {
    console.warn('[sync] dropped rows the server rejected', rejected);
  }
  // Held garments stay queued; when nothing else went up, the outbox (and the store) don't change.
  const acked: Outbox = held.size ? { ...sent, garments: Object.fromEntries(Object.entries(sent.garments).filter(([id]) => !held.has(id))) } : sent;
  useCloset.setState((cur) => {
    const before = normalizeOutbox(cur.outbox);
    const after = acknowledge(before, acked);
    return after === before ? cur : { outbox: after };
  });
}

// ------------------------------------------------------------------------------------- pull

async function fetchSince<T extends { updated_at?: string }>(table: string, userId: string, cursor: string | null | undefined): Promise<T[]> {
  if (!supabase) return [];
  const since = pullSince(cursor ?? null);
  const rows: T[] = [];
  for (let from = 0; ; from += PAGE) {
    let q = supabase.from(table).select('*').eq('owner_id', userId).order('updated_at', { ascending: true }).range(from, from + PAGE - 1);
    if (since) q = q.gte('updated_at', since);
    const page = check(await q) as T[];
    rows.push(...page);
    if (page.length < PAGE) return rows;
  }
}

/** Fresh signed URLs for cut-outs that have none yet or whose URL is about to expire. */
async function signImages(garments: Garment[]): Promise<Map<string, string>> {
  const urls = new Map<string, string>();
  if (!supabase) return urls;
  const now = Date.now();
  const paths = [...new Set(garments.filter((g) => needsImageUrl(g, now)).map((g) => g.imagePath!))];
  for (const batch of chunks(paths)) {
    const signed = check(await supabase.storage.from('garments').createSignedUrls(batch, IMAGE_URL_TTL)) as { path: string | null; signedUrl: string | null; error: string | null }[];
    for (const item of signed) if (item.path && item.signedUrl) urls.set(item.path, item.signedUrl);
  }
  return urls;
}

async function pull(userId: string): Promise<void> {
  if (!supabase) return;
  const cursors = useCloset.getState().cursors;
  const [garmentRows, logRows, outfitRows, planRows, profileRows, passportRows, tripRows] = await Promise.all([
    fetchSince<GarmentRow>('garments', userId, cursors.garments),
    fetchSince<WearLogRow>('wear_logs', userId, cursors.wear_logs),
    fetchSince<OutfitRow>('outfits', userId, cursors.outfits),
    fetchSince<PlannedRow>('planned_outfits', userId, cursors.planned_outfits),
    supabase.from('profiles').select('id, handle, name, avatar_hue, city, locale, plan, is_private, closet_visibility, suspended_at, push_prefs, plan_expires_at, terms_version').eq('id', userId).then((r) => check(r) as ProfileRow[]),
    supabase.from('size_passport').select('slot, brand, size, fit').eq('owner_id', userId).order('created_at').then((r) => check(r) as SizePassportRow[]),
    supabase.from('trips').select('trip, updated_at').eq('owner_id', userId).then((r) => check(r) as TripRow[]),
  ]);
  if (useCloset.getState().account?.userId !== userId) throw new SyncAborted();

  const local = new Map([...useCloset.getState().garments, ...useCloset.getState().retired].map((g) => [g.id, g]));
  const garmentChanges: RemoteChange<Garment>[] = garmentRows.map((r) => {
    if (r.deleted_at) return { key: r.id, value: null };
    const mine = local.get(r.id);
    return { key: r.id, value: rowToGarment(r, mine?.imagePath === r.image_path ? mine?.imageUri : undefined) };
  });

  useCloset.setState((cur) => {
    const pending = normalizeOutbox(cur.outbox);
    // The closet and the history merge as one list: a garment can move between them on another phone.
    const merged = garmentChanges.length ? mergeRemote([...cur.garments, ...cur.retired], garmentChanges, (g) => g.id, pending.garments) : null;
    const garments = merged ? merged.filter((g) => !g.retired).sort((a, b) => b.createdAt.localeCompare(a.createdAt)) : cur.garments;
    const retired = merged ? merged.filter((g) => !!g.retired).sort((a, b) => b.retired!.date.localeCompare(a.retired!.date) || b.updatedAt.localeCompare(a.updatedAt)) : cur.retired;
    const profileRow = profileRows[0];
    const trip = mergeTrip(cur.trip, tripRows[0], pending.trip !== null);
    const cursorsNext: Cursors = {
      garments: latestCursor(cur.cursors.garments ?? null, garmentRows),
      wear_logs: latestCursor(cur.cursors.wear_logs ?? null, logRows),
      outfits: latestCursor(cur.cursors.outfits ?? null, outfitRows),
      planned_outfits: latestCursor(cur.cursors.planned_outfits ?? null, planRows),
    };
    return {
      garments,
      retired,
      wearLogs: mergeRemote(
        cur.wearLogs,
        logRows.map((r) => ({ key: r.worn_on, value: r.deleted_at || r.garment_ids.length === 0 ? null : rowToWearLog(r) })),
        (l) => l.date,
        pending.wear_logs,
      ),
      savedOutfits: mergeRemote(cur.savedOutfits, outfitRows.map((r) => ({ key: r.id, value: r.deleted_at ? null : rowToOutfit(r) })), (o) => o.id, pending.outfits),
      plan: mergeRemote(cur.plan, planRows.map((r) => ({ key: r.planned_on, value: rowToPlanDay(r) })), (d) => d.date, pending.planned_outfits).sort((a, b) =>
        a.date.localeCompare(b.date),
      ),
      profile: profileRow
        ? {
            ...rowToProfile(profileRow, pending.sizePassport !== null ? cur.profile.sizePassport : rowsToPassport(passportRows)),
            // An unsent edit beats the server copy.
            ...(pending.profile !== null
              ? {
                  name: cur.profile.name,
                  avatarHue: cur.profile.avatarHue,
                  city: cur.profile.city,
                  isPrivate: cur.profile.isPrivate,
                  closetVisibility: cur.profile.closetVisibility,
                  pushPrefs: cur.profile.pushPrefs,
                }
              : {}),
          }
        : cur.profile,
      trip: trip.trip,
      // A trip planned before trips synced goes up on the next push.
      ...(trip.upload ? { outbox: markPart(pending, 'trip') } : {}),
      cursors: cursorsNext,
    };
  });

  const urls = await signImages([...useCloset.getState().garments, ...useCloset.getState().retired]);
  if (urls.size && useCloset.getState().account?.userId === userId) {
    const signed = (g: Garment) => (g.imagePath && urls.has(g.imagePath) ? { ...g, imageUri: urls.get(g.imagePath) } : g);
    useCloset.setState((cur) => ({ garments: cur.garments.map(signed), retired: cur.retired.map(signed) }));
  }
}

// ------------------------------------------------------------------------------------- engine

let running: Promise<void> | null = null;
let again = false;

/** Push then pull. Concurrent calls coalesce into one extra round. */
export function syncNow(): Promise<void> {
  if (running) {
    again = true;
    return running;
  }
  running = (async () => {
    do {
      again = false;
      const userId = useCloset.getState().account?.userId;
      if (!supabase || !userId) return;
      setStatus('syncing');
      try {
        await push(userId);
        await pull(userId);
        if (useCloset.getState().account?.userId === userId) useCloset.setState({ lastSyncedAt: new Date().toISOString() });
        setStatus('idle');
      } catch (e) {
        if (e instanceof SyncAborted) return setStatus('idle');
        console.warn('[sync]', e);
        setStatus(isNetworkError(e) ? 'offline' : 'error');
        return;
      }
    } while (again);
  })().finally(() => {
    running = null;
  });
  return running;
}

/** Waits for any sync in flight (used before signing out). */
export async function settleSync(): Promise<void> {
  await syncNow();
}

/**
 * Mount once at the root: syncs on sign-in, shortly after each local change, when the app comes
 * back to the foreground, when another device changes something (live.ts) and, as a safety net,
 * every few minutes while it's open (every quarter of an hour while live sync is connected). Also
 * pauses token refresh in the background, as Supabase recommends for React Native.
 */
export function useSyncEngine(enabled: boolean) {
  useEffect(() => {
    if (!enabled || !supabase) return;
    const client = supabase;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const soon = () => {
      clearTimeout(timer);
      timer = setTimeout(() => void syncNow(), DEBOUNCE_MS);
    };

    void syncNow();
    const unsubscribe = useCloset.subscribe((s, prev) => {
      if (s.account?.userId !== prev.account?.userId) void syncNow();
      else if (s.outbox !== prev.outbox && s.account) soon();
    });
    const appState = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        client.auth.startAutoRefresh();
        void syncNow();
      } else {
        client.auth.stopAutoRefresh();
      }
    });
    let rounds = 0;
    const poll = setInterval(() => {
      rounds++;
      if (AppState.currentState === 'active' && (!live || rounds % LIVE_POLL_EVERY === 0)) void syncNow();
    }, POLL_MS);

    return () => {
      clearTimeout(timer);
      clearInterval(poll);
      unsubscribe();
      appState.remove();
    };
  }, [enabled]);
}
