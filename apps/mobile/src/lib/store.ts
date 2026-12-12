import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  DEMO_PROFILE,
  demoCloset,
  demoWearLogs,
  localizeDemo,
  emptyOutbox,
  isUuid,
  isWearable,
  mark,
  markFileRemoval,
  markPart,
  newId,
  outboxFor,
  retire,
  transition,
  transitionMany,
  unretire,
  withDayWorn,
  type Garment,
  type LaundryAction,
  type Locale,
  type Outbox,
  type Outfit,
  type DayPin,
  type PlannedDay,
  type Profile,
  type ReminderLog,
  type Retirement,
  type ReminderPrefs,
  type ReminderTimes,
  type SizePassportEntry,
  type SyncTable,
  type Trip,
  type WearLog,
} from '@closeteca/core';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { localToday } from './format';
import { currentLocale } from './i18n';
import { isDemoMode } from './supabase';

export type ThemePreference = 'dark' | 'light' | 'system';
export type LanguagePreference = Locale | 'system';

export interface SentOffer {
  listingId: string;
  amount: number;
  date: string;
}

/** The signed-in person this device's closet belongs to. */
export interface Account {
  userId: string;
  email?: string;
}

/** Pull cursors: newest server updated_at seen per table. */
export type Cursors = Partial<Record<SyncTable, string | null>>;

interface ClosetState {
  garments: Garment[];
  /** Garments that left the closet (sold, donated…), newest first; they sync like the rest. */
  retired: Garment[];
  wearLogs: WearLog[];
  savedOutfits: Outfit[];
  plan: PlannedDay[];
  profile: Profile;
  /**
   * pushToken: this device's Expo push token while notifications are on here.
   * reminders: which local reminders this device shows (missing in older saved state: defaults).
   * reminderTimes: when this device shows them (missing: the default times).
   */
  settings: { theme: ThemePreference; language: LanguagePreference; pushToken?: string | null; reminders?: ReminderPrefs; reminderTimes?: ReminderTimes };
  /** Bumped by "show another" on the Today screen. */
  todaySeed: number;
  /** The day "show another" was last used: that day's planned or announced outfit no longer applies. */
  shuffledOn: string | null;
  /** Outfits that outfit reminders announced. */
  dayPins: DayPin[];
  reminderLog: ReminderLog;
  following: string[];
  askedAbout: string[];
  offers: SentOffer[];
  /** The trip being packed for; kept on this device only. */
  trip: Trip | null;

  /** null in demo mode, as a guest, or signed out. */
  account: Account | null;
  /** Chose to look around without an account (only meaningful with a backend). */
  guest: boolean;
  outbox: Outbox;
  cursors: Cursors;
  lastSyncedAt: string | null;

  addGarments: (items: Garment[]) => void;
  updateGarment: (id: string, patch: Partial<Garment>) => void;
  /** A new picture for the garment (its background removed); the old file is deleted with the next sync. */
  replacePicture: (id: string, picture: Pick<Garment, 'imageUri' | 'imagePath' | 'imageSignature'>) => void;
  /** Deletes a garment for good, from the closet or from the history. */
  removeGarment: (id: string) => void;
  /** It left the closet: off the plans and saved outfits, into the history. */
  retireGarment: (id: string, retirement: Retirement) => void;
  /** Back from the history into the closet. */
  restoreGarment: (id: string) => void;
  applyAction: (id: string, action: LaundryAction, opts?: { lentTo?: string }) => void;
  applyBulk: (ids: string[], action: LaundryAction) => number;
  logWear: (garmentIds: string[], date?: string) => void;
  /**
   * Sets what was worn on a day from the diary; an empty list clears it. Today goes through
   * logWear (the clothes go to "worn"); an earlier day only fixes the record, the laundry stays.
   */
  setDayWear: (date: string, garmentIds: string[]) => void;
  saveOutfit: (garmentIds: string[], source: Outfit['source']) => string;
  removeOutfit: (id: string) => void;
  setPlan: (plan: PlannedDay[]) => void;
  updateProfile: (patch: Partial<Pick<Profile, 'name' | 'avatarHue' | 'city' | 'isPrivate' | 'closetVisibility' | 'pushPrefs'>>) => void;
  setSizePassport: (entries: SizePassportEntry[]) => void;
  setTheme: (theme: ThemePreference) => void;
  setLanguage: (language: LanguagePreference) => void;
  setPushToken: (token: string | null) => void;
  setReminderPrefs: (prefs: ReminderPrefs) => void;
  setReminderTimes: (times: ReminderTimes) => void;
  setReminderState: (log: ReminderLog, pins: DayPin[]) => void;
  shuffleToday: () => void;
  toggleFollow: (friendId: string) => void;
  askWhere: (garmentId: string) => void;
  makeOffer: (offer: SentOffer) => void;
  setTrip: (trip: Trip | null) => void;
  togglePacked: (garmentId: string) => void;
  resetDemo: () => void;
  /** The sample closet in another language (guests and the demo build only). */
  localizeDemo: (locale: Locale) => void;

  startGuest: () => void;
  enterAccount: (account: Account) => void;
  leaveAccount: () => void;
}

const EMPTY_PROFILE: Profile = { name: '', handle: '', avatarHue: 352, sizePassport: [] };

function demoState() {
  const today = localToday();
  const garments = demoCloset(today, currentLocale());
  return {
    garments,
    retired: [] as Garment[],
    wearLogs: demoWearLogs(garments, today),
    savedOutfits: [] as Outfit[],
    plan: [] as PlannedDay[],
    profile: DEMO_PROFILE,
    todaySeed: 1,
    shuffledOn: null as string | null,
    dayPins: [] as DayPin[],
    reminderLog: {} as ReminderLog,
    following: ['f_lucia', 'f_marcos', 'f_nora'],
    askedAbout: [] as string[],
    offers: [] as SentOffer[],
    trip: null as Trip | null,
  };
}

/** What a signed-out device holds: nothing of anyone's. */
function blankState() {
  return {
    garments: [] as Garment[],
    retired: [] as Garment[],
    wearLogs: [] as WearLog[],
    savedOutfits: [] as Outfit[],
    plan: [] as PlannedDay[],
    profile: EMPTY_PROFILE,
    todaySeed: 1,
    shuffledOn: null as string | null,
    dayPins: [] as DayPin[],
    reminderLog: {} as ReminderLog,
    following: [] as string[],
    askedAbout: [] as string[],
    offers: [] as SentOffer[],
    trip: null as Trip | null,
    account: null,
    guest: false,
    outbox: emptyOutbox(),
    cursors: {} as Cursors,
    lastSyncedAt: null,
  };
}

/**
 * Signing in from the demo: the sample closet stays behind (demo ids aren't uuids), anything
 * the person made themselves comes along and is uploaded.
 */
function ownData(s: Pick<ClosetState, 'garments' | 'retired' | 'wearLogs' | 'savedOutfits' | 'plan'>) {
  const garments = s.garments.filter((g) => isUuid(g.id));
  const retired = (s.retired ?? []).filter((g) => isUuid(g.id));
  const keep = (ids: string[]) => ids.filter(isUuid);
  return {
    garments,
    retired,
    wearLogs: s.wearLogs.map((l) => ({ ...l, garmentIds: keep(l.garmentIds) })).filter((l) => l.garmentIds.length > 0),
    savedOutfits: s.savedOutfits.filter((o) => isUuid(o.id) && o.garmentIds.every(isUuid)),
    plan: s.plan.map((d) => ({ ...d, garmentIds: keep(d.garmentIds) })).filter((d) => d.garmentIds.length > 0),
  };
}

/**
 * A garment leaving (deleted or out of the closet): saved outfits with it go, and it comes off the
 * planned days (a day left empty goes too). Returns those lists and the outbox with the changes.
 */
function withoutGarment(s: ClosetState, id: string, outbox: Outbox): Pick<ClosetState, 'savedOutfits' | 'plan' | 'outbox'> {
  const droppedOutfits = s.savedOutfits.filter((o) => o.garmentIds.includes(id)).map((o) => o.id);
  const plan = s.plan.map((d) => (d.garmentIds.includes(id) ? { ...d, garmentIds: d.garmentIds.filter((x) => x !== id) } : d));
  const touchedDays = plan.filter((d, i) => d !== s.plan[i]).map((d) => d.date);
  if (s.account) outbox = mark(mark(outbox, 'outfits', droppedOutfits, 'delete'), 'planned_outfits', touchedDays);
  return {
    savedOutfits: s.savedOutfits.filter((o) => !droppedOutfits.includes(o.id)),
    plan: plan.filter((d) => d.garmentIds.length > 0),
    outbox,
  };
}

const sameIds = (a: string[], b: string[]) => a.length === b.length && a.every((x, i) => x === b[i]);
const samePlanDay = (a: PlannedDay | undefined, b: PlannedDay | undefined) =>
  !!a && !!b && sameIds(a.garmentIds, b.garmentIds) && a.occasion === b.occasion && !!a.locked === !!b.locked;

/** Ids whose object changed between two versions of a list (transitions return new objects). */
function changedIds<T extends { id: string }>(before: T[], after: T[]): string[] {
  const prev = new Map(before.map((x) => [x.id, x]));
  return after.filter((x) => prev.get(x.id) !== x).map((x) => x.id);
}

export const useCloset = create<ClosetState>()(
  persist(
    (set, get) => {
      /** Records a change for the next push; no-op without an account. */
      const track = (s: ClosetState, table: SyncTable, keys: Iterable<string>, op: 'upsert' | 'delete' = 'upsert') =>
        s.account ? mark(s.outbox, table, keys, op) : s.outbox;

      return {
        ...demoState(),
        settings: { theme: 'dark', language: 'system' },
        account: null,
        guest: false,
        outbox: emptyOutbox(),
        cursors: {},
        lastSyncedAt: null,

        addGarments: (items) =>
          set((s) => ({
            garments: [...items, ...s.garments],
            outbox: track(s, 'garments', items.map((g) => g.id)),
          })),

        updateGarment: (id, patch) =>
          set((s) => ({
            garments: s.garments.map((g) => (g.id === id ? { ...g, ...patch, updatedAt: new Date().toISOString() } : g)),
            outbox: track(s, 'garments', [id]),
          })),

        replacePicture: (id, picture) =>
          set((s) => {
            const old = s.garments.find((g) => g.id === id)?.imagePath;
            const outbox = track(s, 'garments', [id]);
            return {
              garments: s.garments.map((g) => (g.id === id ? { ...g, ...picture, updatedAt: new Date().toISOString() } : g)),
              outbox: s.account && old && old !== picture.imagePath ? markFileRemoval(outbox, [old]) : outbox,
            };
          }),

        removeGarment: (id) =>
          set((s) => {
            const gone = s.garments.find((g) => g.id === id) ?? s.retired.find((g) => g.id === id);
            const { savedOutfits, plan, outbox } = withoutGarment(s, id, track(s, 'garments', [id], 'delete'));
            return {
              garments: s.garments.filter((g) => g.id !== id),
              retired: s.retired.filter((g) => g.id !== id),
              savedOutfits,
              plan,
              outbox: s.account && gone?.imagePath ? markFileRemoval(outbox, [gone.imagePath]) : outbox,
            };
          }),

        retireGarment: (id, retirement) =>
          set((s) => {
            const g = s.garments.find((x) => x.id === id);
            if (!g) return s;
            const left = { ...retire(g, retirement), updatedAt: new Date().toISOString() };
            const { savedOutfits, plan, outbox } = withoutGarment(s, id, track(s, 'garments', [id]));
            return {
              garments: s.garments.filter((x) => x.id !== id),
              retired: [left, ...s.retired],
              savedOutfits,
              plan,
              outbox,
              trip: s.trip?.packed.includes(id) ? { ...s.trip, packed: s.trip.packed.filter((x) => x !== id) } : s.trip,
            };
          }),

        restoreGarment: (id) =>
          set((s) => {
            const g = s.retired.find((x) => x.id === id);
            if (!g) return s;
            const back = { ...unretire(g), updatedAt: new Date().toISOString() };
            return {
              garments: [back, ...s.garments].sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
              retired: s.retired.filter((x) => x.id !== id),
              outbox: track(s, 'garments', [id]),
            };
          }),

        applyAction: (id, action, opts) =>
          set((s) => {
            const garments = s.garments.map((g) => (g.id === id ? transition(g, action, opts) : g));
            return { garments, outbox: track(s, 'garments', changedIds(s.garments, garments)) };
          }),

        applyBulk: (ids, action) => {
          const s = get();
          const after = transitionMany(s.garments, new Set(ids), action);
          const changed = changedIds(s.garments, after);
          set({ garments: after, outbox: track(s, 'garments', changed) });
          return changed.length;
        },

        logWear: (garmentIds, date = localToday()) =>
          set((s) => {
            // Re-logging the same day replaces that day's outfit instead of double counting.
            const previous = s.wearLogs.find((l) => l.date === date);
            const log: WearLog = { id: previous?.id ?? newId(), date, garmentIds };
            const ids = new Set(garmentIds);
            const prevIds = new Set(previous?.garmentIds ?? []);
            const garments = s.garments.map((g) => (ids.has(g.id) && !prevIds.has(g.id) && isWearable(g) ? transition(g, 'wear') : g));
            let outbox = track(s, 'wear_logs', [date]);
            outbox = track({ ...s, outbox }, 'garments', changedIds(s.garments, garments));
            return { wearLogs: [...s.wearLogs.filter((l) => l.date !== date), log], garments, outbox };
          }),

        setDayWear: (date, garmentIds) => {
          if (garmentIds.length > 0 && date === localToday()) {
            get().logWear(garmentIds, date);
            return;
          }
          set((s) => ({ wearLogs: withDayWorn(s.wearLogs, date, garmentIds, newId()), outbox: track(s, 'wear_logs', [date]) }));
        },

        saveOutfit: (garmentIds, source) => {
          const key = garmentIds.slice().sort().join();
          const existing = get().savedOutfits.find((o) => o.garmentIds.slice().sort().join() === key);
          if (existing) return existing.id;
          const outfit: Outfit = { id: newId(), garmentIds, createdAt: new Date().toISOString(), source };
          set((s) => ({ savedOutfits: [outfit, ...s.savedOutfits], outbox: track(s, 'outfits', [outfit.id]) }));
          return outfit.id;
        },

        removeOutfit: (id) =>
          set((s) => ({ savedOutfits: s.savedOutfits.filter((o) => o.id !== id), outbox: track(s, 'outfits', [id], 'delete') })),

        setPlan: (plan) =>
          set((s) => {
            const before = new Map(s.plan.map((d) => [d.date, d]));
            const after = new Map(plan.map((d) => [d.date, d]));
            const touched = [...new Set([...before.keys(), ...after.keys()])].filter((date) => !samePlanDay(before.get(date), after.get(date)));
            return { plan, outbox: track(s, 'planned_outfits', touched) };
          }),

        updateProfile: (patch) =>
          set((s) => ({ profile: { ...s.profile, ...patch }, outbox: s.account ? markPart(s.outbox, 'profile') : s.outbox })),

        setSizePassport: (entries) =>
          set((s) => ({ profile: { ...s.profile, sizePassport: entries }, outbox: s.account ? markPart(s.outbox, 'sizePassport') : s.outbox })),

        setTheme: (theme) => set((s) => ({ settings: { ...s.settings, theme } })),
        setLanguage: (language) => set((s) => ({ settings: { ...s.settings, language } })),
        setPushToken: (pushToken) => set((s) => ({ settings: { ...s.settings, pushToken } })),
        setReminderPrefs: (reminders) => set((s) => ({ settings: { ...s.settings, reminders } })),
        setReminderTimes: (reminderTimes) => set((s) => ({ settings: { ...s.settings, reminderTimes } })),
        setReminderState: (reminderLog, dayPins) => set({ reminderLog, dayPins }),
        shuffleToday: () => set((s) => ({ todaySeed: s.todaySeed + 1, shuffledOn: localToday() })),
        toggleFollow: (friendId) =>
          set((s) => ({
            following: s.following.includes(friendId) ? s.following.filter((f) => f !== friendId) : [...s.following, friendId],
          })),
        askWhere: (garmentId) => set((s) => ({ askedAbout: [...new Set([...s.askedAbout, garmentId])] })),
        makeOffer: (offer) => set((s) => ({ offers: [...s.offers.filter((o) => o.listingId !== offer.listingId), offer] })),
        setTrip: (trip) => set((s) => ({ trip, outbox: s.account ? markPart(s.outbox, 'trip') : s.outbox })),
        togglePacked: (garmentId) =>
          set((s) => {
            if (!s.trip) return s;
            const packed = s.trip.packed.includes(garmentId) ? s.trip.packed.filter((id) => id !== garmentId) : [...s.trip.packed, garmentId];
            return { trip: { ...s.trip, packed }, outbox: s.account ? markPart(s.outbox, 'trip') : s.outbox };
          }),
        resetDemo: () => set({ ...demoState() }),
        localizeDemo: (locale) => {
          const garments = localizeDemo(get().garments, locale);
          if (garments !== get().garments) set({ garments });
        },

        startGuest: () => set({ ...demoState(), guest: true }),

        enterAccount: (account) =>
          set((s) => {
            if (s.account?.userId === account.userId) return s.account.email === account.email ? s : { account };
            // Another person signed in on this device: start from nothing. From the demo or as a
            // guest: keep what they made themselves and queue it for upload.
            const own = s.account ? blankState() : ownData(s);
            return {
              ...blankState(),
              ...own,
              following: s.account ? [] : s.following,
              account,
              outbox: outboxFor({ ...own, garments: [...own.garments, ...own.retired] }),
            };
          }),

        leaveAccount: () => set({ ...blankState() }),
      };
    },
    {
      name: 'closeteca/v1',
      storage: createJSONStorage(() => AsyncStorage),
      version: 1,
    },
  ),
);

export function useGarment(id: string | undefined): Garment | undefined {
  return useCloset((s) => s.garments.find((g) => g.id === id));
}

/** Garments that left the closet (empty in state saved before there was a history). */
export function useRetired(): Garment[] {
  return useCloset((s) => s.retired ?? NO_GARMENTS);
}

const NO_GARMENTS: Garment[] = [];

/** Showing the sample closet: no backend at all, or looking around without an account. */
export function useSampleMode(): boolean {
  return useCloset((s) => isDemoMode || (s.guest && s.account === null));
}

/** The signed-in user's id, or null (demo, guest, signed out). */
export function accountId(): string | null {
  return useCloset.getState().account?.userId ?? null;
}
