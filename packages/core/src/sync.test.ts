import { describe, expect, it } from 'vitest';

import { isPlaceholderHandle, isValidHandle, normalizeHandle, suggestHandle, typeHandle } from './handles';
import { isUuid, newId } from './ids';
import { generateOutfits, planWeek } from './outfits';
import { indexWears, utilisation, wardrobeValue } from './stats';
import { computeStyleDNA } from './style';
import {
  acknowledge,
  emptyOutbox,
  garmentToRow,
  hasBackground,
  latestCursor,
  mark,
  markFileRemoval,
  markPart,
  needsImageUrl,
  normalizeOutbox,
  signedUrlExpiry,
  mergeRemote,
  outboxFor,
  pendingCount,
  planDayToRow,
  pullSince,
  rowToGarment,
  rowToPlanDay,
  rowsToPassport,
  passportToRows,
} from './sync';
import type { Garment } from './types';

const garment = (over: Partial<Garment> = {}): Garment => ({
  id: newId(),
  name: 'Camisa Oxford',
  category: 'shirt',
  brand: 'Uniqlo',
  colors: [{ hex: '#A9C4E8', family: 'blue' }],
  pattern: 'solid',
  seasons: ['spring', 'autumn'],
  formality: 3,
  styles: ['classic'],
  size: { system: 'letter', value: 'M' },
  purchase: { price: 29.9, currency: 'EUR', date: '2025-10-02', store: 'Uniqlo' },
  imagePath: 'user/abc.png',
  imageSignature: 'AQIDBA==',
  imageUri: 'https://signed.example/abc.png',
  status: 'available',
  wearsSinceWash: 0,
  visibility: 'friends',
  createdAt: '2026-01-01T10:00:00.000Z',
  updatedAt: '2026-01-01T10:00:00.000Z',
  ...over,
});

describe('ids', () => {
  it('makes v4 uuids', () => {
    const ids = new Set(Array.from({ length: 200 }, newId));
    expect(ids.size).toBe(200);
    for (const id of ids) {
      expect(isUuid(id)).toBe(true);
      expect(id[14]).toBe('4');
    }
    expect(isUuid('demo_00')).toBe(false);
  });
});

describe('handles', () => {
  it('validates', () => {
    expect(isValidHandle('alex')).toBe(true);
    expect(isValidHandle('al')).toBe(false);
    expect(isValidHandle('Alex')).toBe(false);
    expect(isValidHandle('.alex')).toBe(false);
    expect(isValidHandle('al..ex')).toBe(false);
    expect(isValidHandle('a'.repeat(25))).toBe(false);
  });
  it('normalizes and suggests', () => {
    expect(normalizeHandle('José Luis Núñez')).toBe('jose.luis.nunez');
    expect(normalizeHandle('  ..Ana__  ')).toBe('ana');
    expect(suggestHandle('Al', 'maria.g+test@mail.com')).toBe('maria.gtest');
    expect(suggestHandle('', '')).toBe('');
  });
  it('lets you type dots and underscores', () => {
    // Each step is what the field holds after one more keystroke.
    expect(typeHandle('adrian.')).toBe('adrian.');
    expect(typeHandle('adrian.t')).toBe('adrian.t');
    expect(typeHandle('adrian_')).toBe('adrian_');
    expect(typeHandle('adrian_tc')).toBe('adrian_tc');
    expect(typeHandle('Adrián Tomás')).toBe('adrian_tomas');
    expect(typeHandle('.adrian')).toBe('adrian');
    expect(typeHandle('a..b')).toBe('a.b');
    expect(typeHandle('a._b')).toBe('a_b');
    expect(typeHandle('a/b-c@d')).toBe('abcd');
    expect(typeHandle('a'.repeat(30))).toHaveLength(24);
    expect(isValidHandle(typeHandle('adrian.'))).toBe(false);
    expect(isValidHandle(typeHandle('adrian.tc'))).toBe(true);
  });
  it('spots the server placeholder', () => {
    expect(isPlaceholderHandle('u1a2b3c4d5e6')).toBe(true);
    expect(isPlaceholderHandle('alex')).toBe(false);
  });
});

describe('outbox', () => {
  it('keeps the last op per key and counts pending', () => {
    let o = mark(emptyOutbox(), 'garments', ['a', 'b']);
    o = mark(o, 'garments', ['a'], 'delete');
    o = markPart(o, 'profile');
    expect(o.garments.a?.op).toBe('delete');
    expect(pendingCount(o)).toBe(3);
  });

  it('acknowledges only what was sent unchanged', () => {
    let o = mark(emptyOutbox(), 'garments', ['a', 'b']);
    o = markPart(o, 'sizePassport');
    const sent = o;
    o = mark(o, 'garments', ['b']); // edited again while the push was in flight
    o = mark(o, 'wear_logs', ['2026-12-09']);
    const after = acknowledge(o, sent);
    expect(Object.keys(after.garments)).toEqual(['b']);
    expect(Object.keys(after.wear_logs)).toEqual(['2026-12-09']);
    expect(after.sizePassport).toBeNull();
  });

  it('sends the trip whole and clears it only if it did not change meanwhile', () => {
    let o = markPart(emptyOutbox(), 'trip');
    expect(pendingCount(o)).toBe(1);
    const sent = o;
    expect(acknowledge(o, sent).trip).toBeNull();
    o = markPart(o, 'trip'); // a piece ticked while the push was in flight
    expect(acknowledge(o, sent).trip).toBe(o.trip);
    // An outbox saved before trips synced has no trip part at all.
    const old = { ...emptyOutbox(), trip: undefined } as unknown as ReturnType<typeof emptyOutbox>;
    expect(pendingCount(old)).toBe(0);
    expect(normalizeOutbox(old).trip).toBeNull();
  });

  it('keeps the same outbox when nothing was acknowledged', () => {
    const o = mark(emptyOutbox(), 'garments', ['a']);
    const held = { ...o, garments: {} };
    expect(acknowledge(o, held)).toBe(o);
    expect(acknowledge(o, o)).not.toBe(o);
  });

  it('tracks cut-outs to delete and clears them once sent', () => {
    let o = markFileRemoval(emptyOutbox(), ['u/a.png', undefined]);
    const sent = o;
    o = markFileRemoval(o, ['u/b.png']);
    expect(Object.keys(acknowledge(o, sent).removeFiles)).toEqual(['u/b.png']);
    expect(pendingCount(o)).toBe(0);
  });

  it('upgrades outboxes saved by older builds', () => {
    const old = { rev: 3, garments: { a: { op: 'upsert' as const, rev: 3 } } };
    expect(normalizeOutbox(old).removeFiles).toEqual({});
    expect(normalizeOutbox(old).garments.a?.rev).toBe(3);
  });

  it('queues what a device holds, skipping demo ids', () => {
    const o = outboxFor({
      garments: [garment(), garment({ id: 'demo_01' })],
      wearLogs: [{ id: 'x', date: '2026-12-01', garmentIds: [] }],
      savedOutfits: [],
      plan: [{ date: '2026-12-10', garmentIds: ['g'] }],
    });
    expect(Object.keys(o.garments)).toHaveLength(1);
    expect(Object.keys(o.wear_logs)).toEqual(['2026-12-01']);
    expect(Object.keys(o.planned_outfits)).toEqual(['2026-12-10']);
  });
});

describe('rows', () => {
  it('round-trips a garment, keeping the local image uri', () => {
    const g = garment({ favorite: true, notes: 'Bajo de la manga cosido' });
    const row = { ...garmentToRow(g, 'owner'), updated_at: g.updatedAt, deleted_at: null };
    expect(row.owner_id).toBe('owner');
    expect(rowToGarment({ ...row, purchase_price: '29.90' }, g.imageUri)).toEqual(g);
  });

  it('round-trips a garment that left the closet, and one kept after the review', () => {
    const sold = garment({ retired: { date: '2026-12-01', reason: 'sold', price: 25 } });
    const row = { ...garmentToRow(sold, 'owner'), updated_at: sold.updatedAt, deleted_at: null };
    expect([row.retired_at, row.retired_reason, row.retired_price]).toEqual(['2026-12-01', 'sold', 25]);
    expect(rowToGarment({ ...row, retired_price: '25.00' }, sold.imageUri)).toEqual(sold);

    const kept = garment({ keepUntil: '2027-06-01', care: { wash: 'machine', temp: 40, dryer: false }, retired: { date: '2026-12-01', reason: 'donated' } });
    const keptRow = { ...garmentToRow(kept, 'owner'), updated_at: kept.updatedAt, deleted_at: null };
    expect(keptRow.retired_price).toBeNull();
    expect(keptRow.care).toEqual({ wash: 'machine', temp: 40, dryer: false });
    expect(rowToGarment(keptRow, kept.imageUri)).toEqual(kept);
  });

  it('round-trips a garment without optional data', () => {
    const g = garment({ brand: undefined, size: undefined, purchase: undefined, imagePath: undefined, imageUri: undefined });
    const row = { ...garmentToRow(g, 'owner'), purchase_currency: null, updated_at: g.updatedAt, deleted_at: null };
    expect(row.care).toBeNull();
    expect(rowToGarment(row)).toEqual(g);
  });

  it('sends cleared plan days as empty and drops them on the way back', () => {
    const row = planDayToRow(undefined, '2026-12-10', 'owner');
    expect(row.garment_ids).toEqual([]);
    expect(rowToPlanDay(row)).toBeNull();
    expect(rowToPlanDay({ ...row, garment_ids: ['a'] })?.garmentIds).toEqual(['a']);
  });

  it('round-trips the size passport', () => {
    const entries = [{ slot: 'top' as const, size: { system: 'letter' as const, value: 'M' } }, { slot: 'shoes' as const, brand: 'Veja', size: { system: 'shoe_eu' as const, value: '43' } }];
    expect(rowsToPassport(passportToRows(entries))).toEqual(entries);
  });
});

describe('merge', () => {
  const key = (g: Garment) => g.id;

  it('applies upserts and deletes, skipping keys with unsent edits', () => {
    const a = garment({ name: 'A' });
    const b = garment({ name: 'B' });
    const c = garment({ name: 'C' });
    const merged = mergeRemote(
      [a, b],
      [
        { key: a.id, value: { ...a, name: 'A from server' } },
        { key: b.id, value: null },
        { key: c.id, value: c },
      ],
      key,
      {},
    );
    expect(merged.map((g) => g.name).sort()).toEqual(['A from server', 'C']);

    const kept = mergeRemote([a], [{ key: a.id, value: { ...a, name: 'older' } }], key, { [a.id]: { op: 'upsert', rev: 1 } });
    expect(kept[0]).toBe(a);
  });

  it('moves the cursor forward and overlaps the next pull', () => {
    expect(latestCursor(null, [{ updated_at: '2026-12-09T10:00:00+00:00' }, { updated_at: '2026-12-09T11:00:00+00:00' }])).toBe('2026-12-09T11:00:00+00:00');
    expect(latestCursor('2026-12-09T12:00:00+00:00', [{ updated_at: '2026-12-09T11:00:00+00:00' }])).toBe('2026-12-09T12:00:00+00:00');
    expect(pullSince('2026-12-09T12:00:05.000Z')).toBe('2026-12-09T12:00:00.000Z');
    expect(pullSince(null)).toBeNull();
  });
});

describe('signed image urls', () => {
  const b64 = (o: object) => btoa(JSON.stringify(o)).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
  const url = (exp: number) => `https://x.supabase.co/storage/v1/object/sign/garments/u/a.png?token=${b64({ alg: 'HS256' })}.${b64({ url: 'garments/u/a.png', exp })}.sig`;
  const now = Date.UTC(2026, 11, 9);

  it('reads the expiry from the token', () => {
    expect(signedUrlExpiry(url(1_800_000_000))).toBe(1_800_000_000_000);
    expect(signedUrlExpiry('file:///local/cutout.png')).toBeNull();
    expect(signedUrlExpiry(undefined)).toBeNull();
    expect(signedUrlExpiry('https://x/y?token=not.a-jwt.at-all')).toBeNull();
  });

  it('asks for a new url when missing or about to expire', () => {
    expect(needsImageUrl({ imagePath: 'u/a.png' }, now)).toBe(true);
    expect(needsImageUrl({ imagePath: 'u/a.png', imageUri: url(now / 1000 + 86_400) }, now)).toBe(true);
    expect(needsImageUrl({ imagePath: 'u/a.png', imageUri: url(now / 1000 + 200 * 86_400) }, now)).toBe(false);
    expect(needsImageUrl({ imageUri: 'file:///x.png' }, now)).toBe(false);
  });

  it('knows a stored picture still has its background by its format', () => {
    expect(hasBackground({ imagePath: 'u/a.jpg' })).toBe(true);
    expect(hasBackground({ imagePath: 'u/a.JPEG' })).toBe(true);
    expect(hasBackground({ imagePath: 'u/a.png' })).toBe(false);
    expect(hasBackground({ imagePath: 'u/a.webp' })).toBe(false);
    expect(hasBackground({})).toBe(false);
  });
});

describe('a brand-new account (empty closet)', () => {
  it('does not break any of the closet maths', () => {
    const index = indexWears([]);
    expect(generateOutfits([], { date: '2026-12-09' })).toEqual([]);
    expect(planWeek([], [{ date: '2026-12-09' }]).every((d) => d.garmentIds.length === 0)).toBe(true);
    expect(utilisation([], index, '2026-12-09')).toBe(0);
    expect(wardrobeValue([])).toBe(0);
    expect(computeStyleDNA([]).primary).toBe('minimal');
  });
});
