import { describe, expect, it } from 'vitest';

import { demoCloset, demoFriends } from './demo';
import {
  answerRequest,
  applyFollow,
  buildFeed,
  buildGraph,
  cleanText,
  defaultVisibility,
  demoFeed,
  demoPeople,
  demoPublicHandles,
  demoPublicProfile,
  feedDay,
  followButton,
  followIntent,
  followResult,
  hasOpenQuestion,
  normalizeQuery,
  normalizeShopUrl,
  parsePublicProfile,
  profileUrl,
  publicStyles,
  questionBoxes,
  rowToQuestion,
  sharedRowToGarment,
  shopLink,
  showcase,
  storeFromUrl,
  toggleLike,
  visibleTo,
  type FeedInput,
  type FollowEdgeRow,
  type ProfileCardRow,
  type WhereFromQuestion,
} from './social';
import { profileToRow, rowToProfile, type ProfileRow } from './sync';

const ME = 'me';
const card = (id: string, name: string, isPrivate = true): ProfileCardRow => ({ id, handle: name.toLowerCase(), name, avatar_hue: 10, is_private: isPrivate });
const edge = (from: string, to: string, status: FollowEdgeRow['status'], at = '2026-12-01T10:00:00Z'): FollowEdgeRow => ({ follower_id: from, followee_id: to, status, created_at: at });

describe('follow button', () => {
  it('says what tapping does', () => {
    expect(followButton({ isPrivate: true, follow: 'none', followsMe: false })).toBe('request');
    expect(followButton({ isPrivate: false, follow: 'none', followsMe: false })).toBe('follow');
    expect(followButton({ isPrivate: false, follow: 'none', followsMe: true })).toBe('followBack');
    expect(followButton({ isPrivate: true, follow: 'requested', followsMe: true })).toBe('requested');
    expect(followButton({ isPrivate: true, follow: 'following', followsMe: false })).toBe('following');
    expect(followIntent({ follow: 'following' })).toBe('unfollow');
    expect(followIntent({ follow: 'requested' })).toBe('cancelRequest');
    expect(followIntent({ follow: 'none' })).toBe('follow');
    expect(followResult(true)).toBe('requested');
    expect(followResult(false)).toBe('following');
  });
});

describe('graph', () => {
  const profiles = [card('ana', 'Ana'), card('bea', 'Bea', false), card('carlos', 'Carlos'), card('dani', 'Dani')];
  const edges = [
    edge(ME, 'bea', 'accepted'),
    edge(ME, 'ana', 'accepted'),
    edge(ME, 'carlos', 'pending'),
    edge('ana', ME, 'accepted'),
    edge('dani', ME, 'pending', '2026-12-02T10:00:00Z'),
    edge('carlos', ME, 'pending', '2026-12-03T10:00:00Z'),
    edge('ghost', ME, 'accepted'), // profile not visible (blocked): ignored
  ];
  const graph = buildGraph(ME, edges, profiles);

  it('splits follows, requests and followers', () => {
    expect(graph.following.map((p) => p.id)).toEqual(['ana', 'bea']);
    expect(graph.requested.map((p) => p.id)).toEqual(['carlos']);
    expect(graph.followers.map((p) => p.id)).toEqual(['ana']);
    expect(graph.requests.map((p) => p.id)).toEqual(['carlos', 'dani']);
    expect(graph.following[0]).toMatchObject({ follow: 'following', followsMe: true, isPrivate: true });
    expect(graph.requests[0]).toMatchObject({ follow: 'requested', followsMe: false });
  });

  it('applies follow changes optimistically', () => {
    const dani = graph.requests.find((p) => p.id === 'dani')!;
    const next = applyFollow(graph, dani, 'requested');
    expect(next.requested.map((p) => p.id)).toEqual(['dani', 'carlos']);
    expect(next.requests.find((p) => p.id === 'dani')!.follow).toBe('requested');
    const unfollowed = applyFollow(graph, graph.following[0]!, 'none');
    expect(unfollowed.following.map((p) => p.id)).toEqual(['bea']);
    expect(unfollowed.followers[0]!.follow).toBe('none');
  });

  it('answers requests', () => {
    const approved = answerRequest(graph, 'dani', true);
    expect(approved.requests.map((p) => p.id)).toEqual(['carlos']);
    expect(approved.followers.map((p) => p.id)).toEqual(['ana', 'dani']);
    const declined = answerRequest(graph, 'dani', false);
    expect(declined.followers.map((p) => p.id)).toEqual(['ana']);
    expect(declined.requests).toHaveLength(1);
  });
});

describe('shared garments', () => {
  it('map without private fields', () => {
    const g = sharedRowToGarment(
      { id: 'g', owner_id: 'o', name: 'Camisa', category: 'shirt', brand: 'COS', colors: [{ hex: '#ffffff', family: 'white' }], pattern: 'solid', material: null, seasons: ['summer'], formality: 2, styles: ['minimal'], size: null, fit: null, purchase_store: 'COS', purchase_url: 'https://cos.com', image_path: 'o/g.png', visibility: 'friends', created_at: '2026-12-01T00:00:00Z' },
      'https://img',
    );
    expect(g).toMatchObject({ id: 'g', brand: 'COS', imageUri: 'https://img', imagePath: 'o/g.png', visibility: 'friends', status: 'available', purchase: { store: 'COS', url: 'https://cos.com' } });
    expect(g.purchase?.price).toBeUndefined();
    expect(g.notes).toBeUndefined();
  });
});

describe('search', () => {
  it('normalizes queries', () => {
    expect(normalizeQuery('  @Ana.García ')).toBe('ana.garcía');
    expect(normalizeQuery('@a')).toBe('');
    expect(normalizeQuery('ana   garcía')).toBe('ana garcía');
  });
});

describe('feed', () => {
  const closet = demoCloset('2026-12-10');
  const [shirt, jeans, coat] = closet as [(typeof closet)[0], (typeof closet)[0], (typeof closet)[0]];
  const base: FeedInput = {
    me: ME,
    today: '2026-12-10',
    people: [
      { id: 'ana', handle: 'ana', name: 'Ana', avatarHue: 1 },
      { id: 'bea', handle: 'bea', name: 'Bea', avatarHue: 2 },
      { id: ME, handle: 'yo', name: 'Yo', avatarHue: 3 },
    ],
    logs: [
      { id: 'l1', ownerId: 'ana', date: '2026-12-09', garmentIds: [shirt.id, jeans.id], updatedAt: '2026-12-09T08:00:00Z' },
      { id: 'l2', ownerId: 'bea', date: '2026-12-10', garmentIds: [coat.id, 'private-one'], updatedAt: '2026-12-10T07:00:00Z' },
      { id: 'l3', ownerId: 'ana', date: '2026-12-10', garmentIds: [shirt.id], updatedAt: '2026-12-10T09:00:00Z' },
      { id: 'old', ownerId: 'ana', date: '2026-12-01', garmentIds: [shirt.id] },
      { id: 'hidden', ownerId: 'bea', date: '2026-12-09', garmentIds: ['private-one'] },
      { id: 'stranger', ownerId: 'zoe', date: '2026-12-10', garmentIds: [shirt.id] },
    ],
    garments: [shirt, jeans, coat],
    likes: [
      { wearLogId: 'l2', userId: ME },
      { wearLogId: 'l2', userId: 'ana' },
      { wearLogId: 'l1', userId: 'bea' },
    ],
    comments: [
      { id: 'c2', wearLogId: 'l2', authorId: 'ana', body: 'Guapa', createdAt: '2026-12-10T10:00:00Z' },
      { id: 'c1', wearLogId: 'l2', authorId: ME, body: '¡Me encanta!', createdAt: '2026-12-10T09:30:00Z' },
      { id: 'c3', wearLogId: 'l2', authorId: 'unknown', body: '?', createdAt: '2026-12-10T11:00:00Z' },
    ],
  };
  const feed = buildFeed(base);

  it('shows the last two days, newest first, without empty or unknown posts', () => {
    expect(feed.map((p) => p.id)).toEqual(['l3', 'l2', 'l1']);
  });

  it('counts hidden garments, likes and comments', () => {
    const bea = feed.find((p) => p.id === 'l2')!;
    expect(bea.garments.map((g) => g.id)).toEqual([coat.id]);
    expect(bea.hiddenCount).toBe(1);
    expect(bea.likes).toBe(2);
    expect(bea.likedByMe).toBe(true);
    expect(bea.comments.map((c) => c.id)).toEqual(['c1', 'c2']);
    expect(bea.comments.map((c) => c.canDelete)).toEqual([true, false]);
    expect(feed.find((p) => p.id === 'l1')!.likedByMe).toBe(false);
  });

  it('lets owners delete comments on their own outfits', () => {
    const mine = buildFeed({ ...base, logs: [{ id: 'mine', ownerId: ME, date: '2026-12-10', garmentIds: [shirt.id] }], comments: [{ id: 'c', wearLogId: 'mine', authorId: 'ana', body: 'hola', createdAt: '2026-12-10T10:00:00Z' }] });
    expect(mine[0]!.comments[0]!.canDelete).toBe(true);
  });

  it('toggles likes', () => {
    const post = feed[0]!;
    const liked = toggleLike(post);
    expect(liked).toMatchObject({ likedByMe: true, likes: post.likes + 1 });
    expect(toggleLike(liked)).toMatchObject({ likedByMe: false, likes: post.likes });
  });

  it('names the day', () => {
    expect(feedDay('2026-12-10', '2026-12-10')).toBe('today');
    expect(feedDay('2026-12-09', '2026-12-10')).toBe('yesterday');
    expect(feedDay('2026-11-30', '2026-12-01')).toBe('yesterday');
    expect(feedDay('2026-12-01', '2026-12-10')).toBe('earlier');
  });

  it('cleans text', () => {
    expect(cleanText('   ')).toBeNull();
    expect(cleanText('  hola  \r\n\n\n\n adiós ')).toBe('hola\n\n adiós');
    expect(cleanText('x'.repeat(300))).toHaveLength(280);
    expect(cleanText('👗'.repeat(300), 5)).toBe('👗👗👗👗👗');
  });

  it('turns the demo friends into the same shapes', () => {
    const friends = demoFriends('2026-12-10');
    const people = demoPeople(friends, [friends[0]!.id]);
    expect(people[0]!.follow).toBe('following');
    expect(people[1]!.follow).toBe('none');
    const posts = demoFeed(friends, '2026-12-10', [`post_${friends[0]!.id}`]);
    expect(posts).toHaveLength(friends.length);
    expect(posts[0]!.likedByMe).toBe(true);
    expect(posts.every((p) => p.garments.length > 0 && p.likes > 0)).toBe(true);
    expect(demoFeed(friends, '2026-12-10')[1]!.likes).toBe(posts[1]!.likes);
  });
});

describe('where is it from', () => {
  const q = (over: Partial<WhereFromQuestion>): WhereFromQuestion => ({
    id: 'q',
    garmentId: 'g',
    askerId: 'ana',
    ownerId: ME,
    status: 'open',
    createdAt: '2026-12-01T10:00:00Z',
    ...over,
  });

  it('maps rows', () => {
    expect(
      rowToQuestion({
        id: 'q1',
        garment_id: 'g1',
        asker_id: 'a',
        owner_id: 'b',
        message: null,
        answer: 'COS',
        answer_store: 'COS',
        answer_url: 'https://cos.com',
        status: 'answered',
        created_at: 'x',
        answered_at: 'y',
        seen_at: null,
      }),
    ).toEqual({ id: 'q1', garmentId: 'g1', askerId: 'a', ownerId: 'b', message: undefined, answer: 'COS', answerStore: 'COS', answerUrl: 'https://cos.com', status: 'answered', createdAt: 'x', answeredAt: 'y', seenAt: undefined });
  });

  it('sorts the boxes and counts the badge', () => {
    const boxes = questionBoxes(
      [
        q({ id: 'new', createdAt: '2026-12-05T10:00:00Z' }),
        q({ id: 'old', createdAt: '2026-12-02T10:00:00Z' }),
        q({ id: 'done', status: 'answered', answeredAt: '2026-12-03T10:00:00Z' }),
        q({ id: 'dismissed', status: 'dismissed' }),
        q({ id: 'waiting', askerId: ME, ownerId: 'bea', createdAt: '2026-12-06T10:00:00Z' }),
        q({ id: 'unread', askerId: ME, ownerId: 'bea', status: 'answered', answeredAt: '2026-12-04T10:00:00Z' }),
        q({ id: 'read', askerId: ME, ownerId: 'bea', status: 'answered', seenAt: '2026-12-05T10:00:00Z', createdAt: '2026-12-07T10:00:00Z' }),
      ],
      ME,
    );
    expect(boxes.toAnswer.map((x) => x.id)).toEqual(['old', 'new']);
    expect(boxes.answeredByMe.map((x) => x.id)).toEqual(['done']);
    expect(boxes.asked.map((x) => x.id)).toEqual(['unread', 'waiting', 'read']);
    expect(boxes.badge).toBe(3);
    expect(hasOpenQuestion([q({ askerId: ME })], ME, 'g')).toBe(true);
    expect(hasOpenQuestion([q({ askerId: ME, status: 'answered' })], ME, 'g')).toBe(false);
  });
});

describe('shop links', () => {
  it('normalizes addresses', () => {
    expect(normalizeShopUrl('zara.com/es/abc?x=1')).toBe('https://zara.com/es/abc?x=1');
    expect(normalizeShopUrl(' HTTPS://WWW.Cos.com/Shirt ')).toBe('https://www.cos.com/Shirt');
    expect(normalizeShopUrl('http://shop.example.co.uk:8080/a#b')).toBe('http://shop.example.co.uk:8080/a#b');
    expect(normalizeShopUrl('javascript:alert(1)')).toBeNull();
    expect(normalizeShopUrl('ftp://x.com')).toBeNull();
    expect(normalizeShopUrl('la de la esquina')).toBeNull();
    expect(normalizeShopUrl('localhost:3000')).toBeNull();
    expect(normalizeShopUrl('http://192.168.1.1')).toBeNull();
    expect(normalizeShopUrl(`x.com/${'a'.repeat(600)}`)).toBeNull();
    expect(normalizeShopUrl('')).toBeNull();
  });

  it('guesses the store', () => {
    expect(storeFromUrl('https://www.zara.com/es/abc')).toBe('Zara');
    expect(storeFromUrl('https://www2.hm.com/es_es')).toBe('HM');
    expect(storeFromUrl('https://cos.com')).toBe('COS');
    expect(storeFromUrl('https://shop.arket.co.uk/x')).toBe('Arket');
    expect(storeFromUrl('https://massimo-dutti.com')).toBe('Massimo Dutti');
    expect(storeFromUrl('nope')).toBeUndefined();
  });

  it('tags links once', () => {
    expect(shopLink('https://cos.com/shirt')).toBe('https://cos.com/shirt?utm_source=closeteca&utm_medium=social&utm_campaign=where_from');
    expect(shopLink('https://cos.com/s?c=1#top', 'friend')).toBe('https://cos.com/s?c=1&utm_source=closeteca&utm_medium=social&utm_campaign=friend#top');
    expect(shopLink('https://cos.com/s?utm_source=ig')).toBe('https://cos.com/s?utm_source=ig');
  });
});

describe('privacy', () => {
  it('defaults new garments to friends and maps the profile', () => {
    expect(defaultVisibility({})).toBe('friends');
    expect(defaultVisibility({ closetVisibility: 'private' })).toBe('private');
    expect(visibleTo('friends', 'follower')).toBe(true);
    expect(visibleTo('friends', 'anyone')).toBe(false);
    expect(visibleTo('private', 'follower')).toBe(false);
    expect(profileUrl('ana.garcia')).toBe('https://closeteca.netlify.app/u/ana.garcia');
    const row: ProfileRow = { id: 'x', handle: 'ana', name: 'Ana', avatar_hue: 3, city: null, locale: 'es', plan: 'free', is_private: false, closet_visibility: 'public' };
    const profile = rowToProfile(row, []);
    expect(profile).toMatchObject({ isPrivate: false, closetVisibility: 'public' });
    expect(profileToRow(profile)).toEqual({
      name: 'Ana',
      avatar_hue: 3,
      city: null,
      is_private: false,
      closet_visibility: 'public',
      push_prefs: { follows: true, comments: true, questions: true, likes: false },
    });
    expect(profileToRow({ name: 'B', handle: 'b', avatarHue: 1, sizePassport: [] })).toMatchObject({ is_private: true, closet_visibility: 'friends' });
  });
});

describe('public web profile', () => {
  const row = {
    handle: 'bruno',
    name: 'Bruno Sanz',
    avatarHue: 210,
    isPrivate: false,
    garments: [
      { id: 'g1', name: 'Vaqueros rectos', category: 'jeans', brand: "Levi's", colors: [{ hex: '#3A5A8C', family: 'denim' }], pattern: 'denim', styles: ['classic', 'workwear'], store: null, url: 'levi.com/es/501' },
      { id: 'g2', name: 'Raro', category: 'spaceship', colors: [], pattern: 'solid', styles: [] },
      { id: 'g3', name: 'Camiseta', category: 'tshirt', colors: [{ hex: 'red', family: 'red' }], pattern: 'zigzag', styles: ['minimal', 'nope'], url: 'javascript:alert(1)' },
    ],
  };

  it('keeps what it can show and drops anything unexpected', () => {
    const p = parsePublicProfile(row)!;
    expect(p.garments.map((g) => g.id)).toEqual(['g1', 'g3']);
    expect(p.garments[0]).toMatchObject({ store: 'Levi', url: 'https://levi.com/es/501?utm_source=closeteca&utm_medium=social&utm_campaign=profile' });
    expect(p.garments[1]).toMatchObject({ pattern: 'solid', styles: ['minimal'], url: undefined });
    expect(p.garments[1]!.colors[0]!.hex).toMatch(/^#/);
  });

  it('shows nothing of a private account, and rejects junk', () => {
    expect(parsePublicProfile({ ...row, isPrivate: true })!.garments).toEqual([]);
    expect(parsePublicProfile(null)).toBeNull();
    expect(parsePublicProfile({ name: 'x' })).toBeNull();
  });

  it('serves the sample people without a backend', () => {
    const handles = demoPublicHandles('2026-12-09');
    expect(handles.length).toBeGreaterThan(0);
    const p = demoPublicProfile(handles[0]!.toUpperCase(), '2026-12-09')!;
    expect(p.garments.length).toBeGreaterThan(0);
    expect(demoPublicProfile('nobody.here', '2026-12-09')).toBeNull();
  });

  it('summarises styles and picks one piece per slot for the share image', () => {
    const p = demoPublicProfile(demoPublicHandles('2026-12-09')[0]!, '2026-12-09')!;
    expect(publicStyles(p.garments).length).toBeGreaterThan(0);
    const picked = showcase(p.garments, 3);
    expect(picked).toHaveLength(Math.min(3, p.garments.length));
    expect(new Set(picked.map((g) => g.id)).size).toBe(picked.length);
  });
});
