import { isValidHandle } from './handles';
import { addDays, demoFriends, type DemoFriend } from './demo';
import { ARCHETYPES } from './style';
import { rowToGarment, type GarmentRow } from './sync';
import { CATEGORIES, slotOf } from './taxonomy';
import type { CategoryId, Garment, GarmentColor, ISODate, Locale, Pattern, Profile, StyleArchetype, Visibility } from './types';

// ---------------------------------------------------------------------------------------------
// People and follows
// ---------------------------------------------------------------------------------------------

/** How I relate to someone: nothing yet, a request waiting for them, or an accepted follow. */
export type FollowState = 'none' | 'requested' | 'following';

export interface PersonSummary {
  id: string;
  handle: string;
  name: string;
  avatarHue: number;
}

export interface SocialPerson extends PersonSummary {
  isPrivate: boolean;
  /** Me → them. */
  follow: FollowState;
  /** Them → me, accepted. */
  followsMe: boolean;
}

/** What the follow button says. */
export type FollowButton = 'follow' | 'followBack' | 'request' | 'requested' | 'following';

export function followButton(p: Pick<SocialPerson, 'isPrivate' | 'follow' | 'followsMe'>): FollowButton {
  if (p.follow === 'following') return 'following';
  if (p.follow === 'requested') return 'requested';
  if (p.isPrivate) return 'request';
  return p.followsMe ? 'followBack' : 'follow';
}

/** What tapping the follow button does. Unfollowing asks first in the UI. */
export function followIntent(p: Pick<SocialPerson, 'follow'>): 'follow' | 'cancelRequest' | 'unfollow' {
  if (p.follow === 'following') return 'unfollow';
  if (p.follow === 'requested') return 'cancelRequest';
  return 'follow';
}

/** After asking to follow: public accounts accept at once, private ones get a request. */
export function followResult(isPrivate: boolean): FollowState {
  return isPrivate ? 'requested' : 'following';
}

export interface FollowEdgeRow {
  follower_id: string;
  followee_id: string;
  status: 'pending' | 'accepted';
  created_at: string;
}

export interface ProfileCardRow {
  id: string;
  handle: string;
  name: string;
  avatar_hue: number;
  is_private: boolean;
}

export const rowToPerson = (r: ProfileCardRow): PersonSummary & { isPrivate: boolean } => ({
  id: r.id,
  handle: r.handle,
  name: r.name || r.handle,
  avatarHue: r.avatar_hue,
  isPrivate: r.is_private,
});

export interface SocialGraph {
  /** People I follow (accepted), by name. */
  following: SocialPerson[];
  /** My requests still waiting, newest first. */
  requested: SocialPerson[];
  /** People who follow me (accepted), by name. */
  followers: SocialPerson[];
  /** Requests waiting for my answer, newest first. */
  requests: SocialPerson[];
}

export function buildGraph(me: string, edges: FollowEdgeRow[], profiles: ProfileCardRow[]): SocialGraph {
  const byId = new Map(profiles.map((p) => [p.id, rowToPerson(p)]));
  const out = new Map<string, FollowEdgeRow>();
  const inc = new Map<string, FollowEdgeRow>();
  for (const e of edges) {
    if (e.follower_id === me) out.set(e.followee_id, e);
    else if (e.followee_id === me) inc.set(e.follower_id, e);
  }
  const person = (id: string): SocialPerson | undefined => {
    const p = byId.get(id);
    if (!p) return undefined;
    const o = out.get(id);
    return {
      ...p,
      follow: !o ? 'none' : o.status === 'accepted' ? 'following' : 'requested',
      followsMe: inc.get(id)?.status === 'accepted',
    };
  };
  const pick = (m: Map<string, FollowEdgeRow>, status: FollowEdgeRow['status']) =>
    [...m.values()]
      .filter((e) => e.status === status)
      .map((e) => ({ e, p: person(e.follower_id === me ? e.followee_id : e.follower_id) }))
      .filter((x): x is { e: FollowEdgeRow; p: SocialPerson } => !!x.p);
  const byName = (a: { p: SocialPerson }, b: { p: SocialPerson }) => a.p.name.localeCompare(b.p.name);
  const newest = (a: { e: FollowEdgeRow }, b: { e: FollowEdgeRow }) => b.e.created_at.localeCompare(a.e.created_at);
  return {
    following: pick(out, 'accepted').sort(byName).map((x) => x.p),
    requested: pick(out, 'pending').sort(newest).map((x) => x.p),
    followers: pick(inc, 'accepted').sort(byName).map((x) => x.p),
    requests: pick(inc, 'pending').sort(newest).map((x) => x.p),
  };
}

/** Optimistic graph change after a follow action, before the server answers. */
export function applyFollow(graph: SocialGraph, person: SocialPerson, next: FollowState): SocialGraph {
  const updated: SocialPerson = { ...person, follow: next };
  const without = (list: SocialPerson[]) => list.filter((p) => p.id !== person.id);
  return {
    following: next === 'following' ? [...without(graph.following), updated].sort((a, b) => a.name.localeCompare(b.name)) : without(graph.following),
    requested: next === 'requested' ? [updated, ...without(graph.requested)] : without(graph.requested),
    followers: graph.followers.map((p) => (p.id === person.id ? { ...p, follow: next } : p)),
    requests: graph.requests.map((p) => (p.id === person.id ? { ...p, follow: next } : p)),
  };
}

/** Approving or declining a request moves it out of the waiting list. */
export function answerRequest(graph: SocialGraph, personId: string, approve: boolean): SocialGraph {
  const person = graph.requests.find((p) => p.id === personId);
  const requests = graph.requests.filter((p) => p.id !== personId);
  if (!person || !approve) return { ...graph, requests };
  const followers = [...graph.followers.filter((p) => p.id !== personId), { ...person, followsMe: true }].sort((a, b) => a.name.localeCompare(b.name));
  return { ...graph, requests, followers };
}

// ---------------------------------------------------------------------------------------------
// Other people's garments
// ---------------------------------------------------------------------------------------------

/** What shared_garments() returns: a closet's public face, without notes, prices or laundry. */
export type SharedGarmentRow = Pick<
  GarmentRow,
  'id' | 'owner_id' | 'name' | 'category' | 'brand' | 'colors' | 'pattern' | 'material' | 'seasons' | 'formality' | 'styles' | 'size' | 'fit' | 'purchase_store' | 'purchase_url' | 'image_path' | 'visibility' | 'created_at'
>;

export function sharedRowToGarment(r: SharedGarmentRow, imageUri?: string): Garment {
  return rowToGarment(
    {
      ...r,
      purchase_price: null,
      purchase_currency: null,
      purchase_date: null,
      image_signature: null,
      status: 'available',
      wears_since_wash: 0,
      wears_before_wash: null,
      needs_ironing: null,
      care: null,
      lent_to: null,
      favorite: false,
      notes: null,
      keep_until: null,
      retired_at: null,
      retired_reason: null,
      retired_price: null,
      updated_at: r.created_at,
      deleted_at: null,
    },
    imageUri,
  );
}

// ---------------------------------------------------------------------------------------------
// Search
// ---------------------------------------------------------------------------------------------

export const SEARCH_MIN = 2;

/** "  @Ana.García " → "ana.garcía"; too short → ''. */
export function normalizeQuery(q: string): string {
  const s = q.trim().replace(/^@+/, '').replace(/\s+/g, ' ').toLowerCase();
  return s.length >= SEARCH_MIN ? s : '';
}

// ---------------------------------------------------------------------------------------------
// Feed: what the people I follow wore
// ---------------------------------------------------------------------------------------------

export const COMMENT_MAX = 280;
export const QUESTION_MAX = 280;
export const ANSWER_MAX = 280;

export interface FeedComment {
  id: string;
  author: PersonSummary;
  body: string;
  createdAt: string;
  /** I can delete it: it's mine, or it's on my outfit. */
  canDelete: boolean;
}

export interface FeedPost {
  /** The wear log id. */
  id: string;
  person: PersonSummary;
  date: ISODate;
  /** Garments I'm allowed to see, in outfit order. */
  garments: Garment[];
  /** Garments in the outfit that are private to me. */
  hiddenCount: number;
  likes: number;
  likedByMe: boolean;
  comments: FeedComment[];
}

export interface FeedLog {
  id: string;
  ownerId: string;
  date: ISODate;
  garmentIds: string[];
  updatedAt?: string;
}

export interface FeedInput {
  me: string;
  today: ISODate;
  /** How many days back, today included. Default 2: today and yesterday. */
  days?: number;
  people: PersonSummary[];
  logs: FeedLog[];
  garments: Garment[];
  likes: Array<{ wearLogId: string; userId: string }>;
  comments: Array<{ id: string; wearLogId: string; authorId: string; body: string; createdAt: string }>;
}

export function buildFeed(input: FeedInput): FeedPost[] {
  const from = addDays(input.today, -((input.days ?? 2) - 1));
  const people = new Map(input.people.map((p) => [p.id, p]));
  const garments = new Map(input.garments.map((g) => [g.id, g]));
  const posts: Array<FeedPost & { updatedAt: string }> = [];
  for (const log of input.logs) {
    const person = people.get(log.ownerId);
    if (!person || log.date < from || log.date > input.today) continue;
    const visible = log.garmentIds.map((id) => garments.get(id)).filter((g): g is Garment => !!g);
    if (visible.length === 0) continue;
    const likes = input.likes.filter((l) => l.wearLogId === log.id);
    const comments = input.comments
      .filter((c) => c.wearLogId === log.id)
      .map((c) => ({ c, author: people.get(c.authorId) }))
      .filter((x): x is { c: (typeof input.comments)[number]; author: PersonSummary } => !!x.author)
      .sort((a, b) => a.c.createdAt.localeCompare(b.c.createdAt))
      .map(({ c, author }) => ({ id: c.id, author, body: c.body, createdAt: c.createdAt, canDelete: c.authorId === input.me || log.ownerId === input.me }));
    posts.push({
      id: log.id,
      person,
      date: log.date,
      garments: visible,
      hiddenCount: log.garmentIds.length - visible.length,
      likes: likes.length,
      likedByMe: likes.some((l) => l.userId === input.me),
      comments,
      updatedAt: log.updatedAt ?? '',
    });
  }
  return posts
    .sort((a, b) => b.date.localeCompare(a.date) || b.updatedAt.localeCompare(a.updatedAt) || a.person.name.localeCompare(b.person.name))
    .map(({ updatedAt: _, ...post }) => post);
}

export function toggleLike(post: FeedPost): FeedPost {
  return { ...post, likedByMe: !post.likedByMe, likes: Math.max(0, post.likes + (post.likedByMe ? -1 : 1)) };
}

/** Trimmed, at most two blank lines in a row, cut to the limit; null when empty. */
export function cleanText(text: string, max = COMMENT_MAX): string | null {
  const s = text
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  if (!s) return null;
  return Array.from(s).slice(0, max).join('').trim();
}

export function feedDay(date: ISODate, today: ISODate): 'today' | 'yesterday' | 'earlier' {
  if (date === today) return 'today';
  return date === addDays(today, -1) ? 'yesterday' : 'earlier';
}

// ---------------------------------------------------------------------------------------------
// "Where is it from?"
// ---------------------------------------------------------------------------------------------

export type QuestionStatus = 'open' | 'answered' | 'dismissed';

export interface WhereFromQuestion {
  id: string;
  garmentId: string;
  askerId: string;
  ownerId: string;
  message?: string;
  answer?: string;
  answerStore?: string;
  answerUrl?: string;
  status: QuestionStatus;
  createdAt: string;
  answeredAt?: string;
  seenAt?: string;
}

export interface QuestionRow {
  id: string;
  garment_id: string;
  asker_id: string;
  owner_id: string;
  message: string | null;
  answer: string | null;
  answer_store: string | null;
  answer_url: string | null;
  status: QuestionStatus;
  created_at: string;
  answered_at: string | null;
  seen_at: string | null;
}

const opt = <T>(v: T | null | undefined): T | undefined => (v === null ? undefined : v);

export function rowToQuestion(r: QuestionRow): WhereFromQuestion {
  return {
    id: r.id,
    garmentId: r.garment_id,
    askerId: r.asker_id,
    ownerId: r.owner_id,
    message: opt(r.message),
    answer: opt(r.answer),
    answerStore: opt(r.answer_store),
    answerUrl: opt(r.answer_url),
    status: r.status,
    createdAt: r.created_at,
    answeredAt: opt(r.answered_at),
    seenAt: opt(r.seen_at),
  };
}

export interface QuestionBoxes {
  /** Asked to me: open ones first (oldest first, so nobody waits forever), then answered. */
  toAnswer: WhereFromQuestion[];
  answeredByMe: WhereFromQuestion[];
  /** Mine: new answers first, then waiting, then already read. */
  asked: WhereFromQuestion[];
  /** Badge: open questions for me plus answers I haven't read. */
  badge: number;
}

export function questionBoxes(questions: WhereFromQuestion[], me: string): QuestionBoxes {
  const forMe = questions.filter((q) => q.ownerId === me && q.status !== 'dismissed');
  const mine = questions.filter((q) => q.askerId === me);
  const unread = (q: WhereFromQuestion) => q.status === 'answered' && !q.seenAt;
  const rank = (q: WhereFromQuestion) => (unread(q) ? 0 : q.status === 'open' ? 1 : 2);
  const toAnswer = forMe.filter((q) => q.status === 'open').sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  return {
    toAnswer,
    answeredByMe: forMe.filter((q) => q.status === 'answered').sort((a, b) => (b.answeredAt ?? '').localeCompare(a.answeredAt ?? '')),
    asked: mine.sort((a, b) => rank(a) - rank(b) || b.createdAt.localeCompare(a.createdAt)),
    badge: toAnswer.length + mine.filter(unread).length,
  };
}

/** Whether I already have an open question about this garment (one at a time). */
export const hasOpenQuestion = (questions: WhereFromQuestion[], me: string, garmentId: string) =>
  questions.some((q) => q.askerId === me && q.garmentId === garmentId && q.status === 'open');

// ---------------------------------------------------------------------------------------------
// Shop links
// ---------------------------------------------------------------------------------------------

const URL_PARTS = /^(https?):\/\/([^/?#:@\s]+)(:\d{1,5})?([^?#\s]*)(\?[^#\s]*)?(#\S*)?$/i;

/** "zara.com/es/abc" → "https://zara.com/es/abc". Null unless it's a plausible web address. */
export function normalizeShopUrl(input: string): string | null {
  let s = input.trim();
  if (!s) return null;
  if (!/^[a-z][a-z0-9+.-]*:/i.test(s)) s = `https://${s.replace(/^\/+/, '')}`;
  const m = URL_PARTS.exec(s);
  if (!m) return null;
  const host = m[2]!.toLowerCase();
  if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(host) || /^[\d.]+$/.test(host)) return null;
  const url = `${m[1]!.toLowerCase()}://${host}${m[3] ?? ''}${m[4] ?? ''}${m[5] ?? ''}${m[6] ?? ''}`;
  return url.length <= 600 ? url : null;
}

/** "https://www2.zara.com/…" → "Zara"; short names in capitals ("hm.com" → "HM"). */
export function storeFromUrl(url: string): string | undefined {
  const m = URL_PARTS.exec(url.trim());
  if (!m) return undefined;
  const labels = m[2]!.toLowerCase().split('.');
  const generic = new Set(['www', 'www2', 'm', 'shop', 'store', 'es', 'en', 'eu', 'uk', 'us']);
  const second = new Set(['co', 'com', 'org', 'net']);
  // Drop the TLD (and "co" in co.uk), then take the last meaningful label.
  let parts = labels.slice(0, -1);
  if (parts.length > 1 && second.has(parts[parts.length - 1]!)) parts = parts.slice(0, -1);
  const name = parts.filter((l) => !generic.has(l)).pop();
  if (!name) return undefined;
  const words = name.split('-').filter(Boolean);
  if (words.length === 1 && name.length <= 3) return name.toUpperCase();
  return words.map((w) => w[0]!.toUpperCase() + w.slice(1)).join(' ');
}

/** Opening a shop link from Closeteca: tagged so shops (and later, affiliate networks) see where it came from. */
export function shopLink(url: string, campaign = 'where_from'): string {
  const m = URL_PARTS.exec(url);
  if (!m) return url;
  const query = m[5] ?? '';
  if (/[?&]utm_source=/.test(query)) return url;
  const tag = `utm_source=closeteca&utm_medium=social&utm_campaign=${encodeURIComponent(campaign)}`;
  const base = `${m[1]}://${m[2]}${m[3] ?? ''}${m[4] ?? ''}`;
  return `${base}${query ? `${query}&` : '?'}${tag}${m[6] ?? ''}`;
}

// ---------------------------------------------------------------------------------------------
// Privacy defaults and the public page
// ---------------------------------------------------------------------------------------------

/**
 * The website: legal pages, account deletion and public profiles. On Netlify's free address until we
 * buy closeteca.com (LAUNCH, step 2); then this changes with apps/web/.env.production.
 */
export const PUBLIC_WEB = 'https://closeteca.netlify.app';

export const profileUrl = (handle: string) => `${PUBLIC_WEB}/u/${encodeURIComponent(handle)}`;

/** New garments start with the closet's default: friends (approved followers) unless changed. */
export const defaultVisibility = (profile: Pick<Profile, 'closetVisibility'>): Visibility => profile.closetVisibility ?? 'friends';

/** Whether a follower would see a garment with this visibility. */
export const visibleTo = (visibility: Visibility, viewer: 'follower' | 'anyone'): boolean =>
  visibility === 'public' || (visibility === 'friends' && viewer === 'follower');

// ---------------------------------------------------------------------------------------------
// Demo: the sample friends in the same shapes the real feed uses
// ---------------------------------------------------------------------------------------------

/** Stable small number from a string, for demo like counts. */
const hash = (s: string) => Array.from(s).reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);

export function demoPeople(friends: DemoFriend[], following: string[]): SocialPerson[] {
  return friends.map((f) => ({
    id: f.id,
    handle: f.handle,
    name: f.name,
    avatarHue: f.avatarHue,
    isPrivate: false,
    follow: following.includes(f.id) ? 'following' : 'none',
    followsMe: true,
  }));
}

export function demoFeed(friends: DemoFriend[], today: ISODate, liked: string[] = []): FeedPost[] {
  return friends.map((f) => {
    const id = `post_${f.id}`;
    const base = 3 + (hash(id) % 18);
    const likedByMe = liked.includes(id);
    return {
      id,
      person: { id: f.id, handle: f.handle, name: f.name, avatarHue: f.avatarHue },
      date: today,
      garments: f.wornToday.map((gid) => f.closet.find((g) => g.id === gid)).filter((g): g is Garment => !!g),
      hiddenCount: 0,
      likes: base + (likedByMe ? 1 : 0),
      likedByMe,
      comments: [],
    };
  });
}

/* ------------------------------------------------------------------ public web profile */

/** A garment as the public page shows it: what it is and where to buy it, nothing private. */
export interface PublicGarment {
  id: string;
  name: string;
  category: CategoryId;
  brand?: string;
  colors: GarmentColor[];
  pattern: Pattern;
  styles: StyleArchetype[];
  store?: string;
  /** Shop link, already normalised and tagged. */
  url?: string;
}

/** <web>/u/<handle>. Private accounts show their name and nothing else. */
export interface PublicProfile {
  handle: string;
  name: string;
  avatarHue: number;
  isPrivate: boolean;
  garments: PublicGarment[];
}

const CATEGORY_IDS = new Set<string>(CATEGORIES.map((c) => c.id));
const PATTERNS = new Set<string>(['solid', 'striped', 'checked', 'printed', 'denim', 'knit']);
const HEX = /^#[0-9a-f]{6}$/i;

const str = (v: unknown, max: number): string | undefined => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : undefined);

/** Reads what the public_profile RPC returns. Anything unexpected is dropped, never shown. */
export function parsePublicProfile(value: unknown): PublicProfile | null {
  if (!value || typeof value !== 'object') return null;
  const v = value as Record<string, unknown>;
  const handle = str(v.handle, 40);
  if (!handle) return null;
  const raw = Array.isArray(v.garments) && v.isPrivate !== true ? v.garments : [];
  const garments: PublicGarment[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const g = item as Record<string, unknown>;
    const id = str(g.id, 64);
    const name = str(g.name, 80);
    if (!id || !name || typeof g.category !== 'string' || !CATEGORY_IDS.has(g.category)) continue;
    const colors = (Array.isArray(g.colors) ? g.colors : []).filter(
      (c): c is GarmentColor => !!c && typeof c === 'object' && HEX.test(String((c as GarmentColor).hex)),
    );
    const safe = typeof g.url === 'string' ? normalizeShopUrl(g.url) : null;
    const url = safe ? shopLink(safe, 'profile') : undefined;
    garments.push({
      id,
      name,
      category: g.category as CategoryId,
      brand: str(g.brand, 60),
      colors: colors.length ? colors : [{ hex: '#8A8FA8', family: 'grey' }],
      pattern: typeof g.pattern === 'string' && PATTERNS.has(g.pattern) ? (g.pattern as Pattern) : 'solid',
      styles: (Array.isArray(g.styles) ? g.styles : []).filter((s): s is StyleArchetype => ARCHETYPES.includes(s as StyleArchetype)),
      store: str(g.store, 80) ?? (url ? storeFromUrl(url) : undefined),
      url,
    });
  }
  return {
    handle,
    name: str(v.name, 60) ?? handle,
    avatarHue: typeof v.avatarHue === 'number' && Number.isFinite(v.avatarHue) ? v.avatarHue : 220,
    isPrivate: v.isPrivate === true,
    garments,
  };
}

/** The sample people, for the web page without a backend (demo mode). */
export function demoPublicProfile(handle: string, today: ISODate, locale: Locale = 'es'): PublicProfile | null {
  const friend = demoFriends(today, locale).find((f) => f.handle === handle.toLowerCase());
  if (!friend) return null;
  return {
    handle: friend.handle,
    name: friend.name,
    avatarHue: friend.avatarHue,
    isPrivate: false,
    garments: friend.closet
      .filter((g) => g.visibility === 'public')
      .map((g) => ({
        id: g.id,
        name: g.name,
        category: g.category,
        brand: g.brand,
        colors: g.colors,
        pattern: g.pattern,
        styles: g.styles,
        store: g.purchase?.store,
        url: g.purchase?.url ? shopLink(g.purchase.url, 'profile') : undefined,
      })),
  };
}

export const demoPublicHandles = (today: ISODate): string[] => demoFriends(today).map((f) => f.handle);

/** Whether a path segment could be a handle at all (saves a lookup for junk URLs). */
export const isHandleLike = (value: string): boolean => isValidHandle(value.toLowerCase());

/** The styles that show up most, for the page's one-line summary. */
export function publicStyles(garments: PublicGarment[], max = 3): StyleArchetype[] {
  const counts = new Map<StyleArchetype, number>();
  for (const g of garments) for (const s of g.styles) counts.set(s, (counts.get(s) ?? 0) + 1);
  return [...counts.entries()].sort((a, b) => b[1] - a[1] || ARCHETYPES.indexOf(a[0]) - ARCHETYPES.indexOf(b[0])).slice(0, max).map(([s]) => s);
}

/** Up to \`max\` pieces for the share image, one per slot first so it reads as an outfit. */
export function showcase(garments: PublicGarment[], max = 4): PublicGarment[] {
  const picked: PublicGarment[] = [];
  const slots = new Set<string>();
  for (const g of garments) {
    if (picked.length >= max) break;
    const slot = slotOf(g.category);
    if (slots.has(slot)) continue;
    slots.add(slot);
    picked.push(g);
  }
  for (const g of garments) {
    if (picked.length >= max) break;
    if (!picked.includes(g)) picked.push(g);
  }
  return picked;
}
