import { describe, expect, it } from 'vitest';

import * as pushActivity from '../../../supabase/functions/_shared/activity.ts';
import * as sharedProduct from '../../../supabase/functions/_shared/product.ts';
import * as sharedLocale from '../../../supabase/functions/_shared/locale.ts';
import * as sharedOrders from '../../../supabase/functions/_shared/orders.ts';
import * as sharedSam from '../../../supabase/functions/_shared/sam.ts';
import * as sharedSignature from '../../../supabase/functions/_shared/signature.ts';
import * as vocab from '../../../supabase/functions/_shared/vocab.ts';
import { ACTIVITY_KINDS, activityPath, DEFAULT_PUSH_PREFS, pushCategory } from './activity';
import { inferCare } from './care';
import { es } from './i18n/es';
import { LOCALE_TAGS, LOCALES } from './i18n/locales';
import { MESSAGES } from './i18n/messages';
import { WEARABLE } from './laundry';
import { productUrl, storeName } from './links';
import { ORDER_MAX_ITEMS, ORDER_TEXT_MAX } from './orders';
import { rng } from './outfits';
import { imageSignature, SIGNATURE_VERSION, signatureSimilarity } from './signature';
import { CATEGORIES } from './taxonomy';

// The Edge Functions run on Deno and can't import this package, so they keep their own copy of
// the vocabularies the AI answers in. These tests fail the moment the two drift apart.
describe('backend vocab parity', () => {
  it('categories', () => expect([...vocab.CATEGORY_IDS].sort()).toEqual(CATEGORIES.map((c) => c.id).sort()));
  it('patterns', () => expect([...vocab.PATTERNS].sort()).toEqual(Object.keys(es.pattern).sort()));
  it('seasons', () => expect([...vocab.SEASONS].sort()).toEqual(Object.keys(es.season).sort()));
  it('styles', () => expect([...vocab.STYLES].sort()).toEqual(Object.keys(es.style).sort()));
  it('occasions', () => expect([...vocab.OCCASIONS].sort()).toEqual(Object.keys(es.occasion).sort()));
  it('statuses', () => expect([...vocab.STATUSES].sort()).toEqual(Object.keys(es.status).sort()));
  it('wearable statuses', () => expect([...vocab.WEARABLE_STATUSES].sort()).toEqual([...WEARABLE].sort()));
});

describe('push activity parity', () => {
  it('kinds and defaults', () => {
    expect([...pushActivity.ACTIVITY_KINDS]).toEqual([...ACTIVITY_KINDS]);
    expect(pushActivity.DEFAULT_PUSH_PREFS).toEqual(DEFAULT_PUSH_PREFS);
  });
  it('categories and paths', () => {
    for (const kind of ACTIVITY_KINDS) {
      expect(pushActivity.pushCategory(kind)).toBe(pushCategory(kind));
      for (const t of [{ actorId: 'p' }, { actorId: 'p', wearLogId: 'w', questionId: 'q' }]) {
        expect(pushActivity.activityPath(kind, t)).toBe(activityPath(kind, t));
      }
    }
  });
  it('copy matches the app in every language', () => {
    expect(Object.keys(pushActivity.ACTIVITY_COPY).sort()).toEqual([...LOCALES].sort());
    for (const locale of LOCALES) {
      for (const kind of ACTIVITY_KINDS) expect(pushActivity.ACTIVITY_COPY[locale][kind], `${locale} ${kind}`).toBe(MESSAGES[locale].activity[`text_${kind}`]);
    }
  });
});

describe('locale parity', () => {
  it('speaks the same languages as the app', () => {
    expect([...sharedLocale.LOCALES]).toEqual([...LOCALES]);
    expect(sharedLocale.LOCALE_TAGS).toEqual(LOCALE_TAGS);
  });

  it('reads what any version of the app sends', () => {
    expect(sharedLocale.requestLocale(undefined)).toBe('es');
    expect(sharedLocale.requestLocale('pt')).toBe('pt');
    expect(sharedLocale.requestLocale('de-AT')).toBe('de');
    expect(sharedLocale.requestLocale('nl')).toBe('en');
    expect(sharedLocale.requestLocale(42)).toBe('en');
  });

  it('asks shops for the reader’s language first', () => {
    expect(sharedLocale.acceptLanguage('fr')).toBe('fr-FR,fr;q=0.9,en;q=0.6');
    expect(sharedLocale.acceptLanguage('en')).toBe('en-GB,en;q=0.9');
  });
});

describe('image signature parity', () => {
  // Noisy pictures of every shape, with and without transparency, reach every branch of the code.
  const random = rng(7);
  const pictures = [
    [64, 64, 0],
    [120, 80, 0.5],
    [33, 97, 0.2],
    [200, 150, 1],
    [5, 5, 0],
  ].map(([w, h, holes]) => {
    const px = new Uint8Array(w! * h! * 4).map((_, i) => (i % 4 === 3 ? (random() < holes! ? Math.floor(random() * 128) : 255) : Math.floor(random() * 256)));
    return { px, w: w!, h: h! };
  });

  it('describes a picture the same way in the app and on the server', () => {
    expect(sharedSignature.SIGNATURE_VERSION).toBe(SIGNATURE_VERSION);
    const signatures = pictures.map(({ px, w, h }) => {
      const mine = imageSignature(px, w, h);
      expect(sharedSignature.imageSignature(px, w, h)).toBe(mine);
      return mine;
    });
    expect(signatures.filter(Boolean).length).toBeGreaterThan(2);
    for (const a of signatures) for (const b of signatures) if (a && b) expect(sharedSignature.signatureSimilarity(a, b)).toBe(signatureSimilarity(a, b));
  });
});

describe('product link parity', () => {
  const texts = [
    'Mira esto: https://www.zara.com/es/es/chaqueta-p0123.html?v1=9&utm_source=ig#top',
    'mango.com/es/camisa_1.html',
    'https://www2.hm.com/es_es/productpage.1.html?fbclid=x&colour=2',
    'https://www.amazon.co.uk/dp/B0?ref=x',
    'https://www.thenorthface.es/x',
    'http://127.0.0.1/x',
    'https://zara.com:8443/x',
    'nada que ver',
  ];

  it('cleans links and names shops the same way in the app and on the server', () => {
    for (const text of texts) {
      const url = productUrl(text);
      expect(sharedProduct.productUrl(text), text).toBe(url);
      if (url) expect(sharedProduct.storeName(url)).toBe(storeName(url));
    }
  });
});

describe('order import parity', () => {
  it('caps the text and the garments the same way on the phone and on the server', () => {
    expect(sharedOrders.ORDER_TEXT_MAX).toBe(ORDER_TEXT_MAX);
    expect(sharedOrders.ORDER_MAX_ITEMS).toBe(ORDER_MAX_ITEMS);
  });
});

describe('fabrics in the reader’s language', () => {
  const { FABRIC_NAMES, localMaterial, writeIn } = sharedLocale;

  it('translates a fabric left in English, and nothing else', () => {
    expect(localMaterial('cotton', 'es')).toBe('algodón');
    expect(localMaterial(' Cotton ', 'de')).toBe('Baumwolle');
    expect(localMaterial('100% cotton', 'fr')).toBe('100% coton');
    expect(localMaterial('cotton', 'en')).toBe('cotton');
    expect(localMaterial('algodón', 'es')).toBe('algodón');
    expect(localMaterial('organic cotton', 'es')).toBe('organic cotton');
    expect(localMaterial('  ', 'es')).toBeNull();
    expect(localMaterial(null, 'it')).toBeNull();
  });

  it('gives the prompt examples in the reader’s language', () => {
    expect(writeIn('es', 'names and materials')).toContain('algodón, vaquero, lana');
    expect(writeIn('en', 'names and materials')).toBe('Write names and materials in English.');
  });

  it('writes every fabric the way care.ts understands it', () => {
    for (const [locale, names] of Object.entries(FABRIC_NAMES)) {
      const care = (material: string) => inferCare({ category: 'tshirt', material, colors: [{ hex: '#3C7BD9', family: 'blue' }] });
      expect([locale, care(names.wool).wash]).toEqual([locale, 'hand']);
      expect([locale, care(names.silk).wash]).toEqual([locale, 'hand']);
      expect([locale, care(names.cashmere).wash]).toEqual([locale, 'hand']);
      expect([locale, care(names.leather).wash]).toEqual([locale, 'dryClean']);
      expect([locale, care(names.suede).wash]).toEqual([locale, 'dryClean']);
      expect([locale, care(names.linen).dryer]).toEqual([locale, false]);
      expect([locale, care(names.cotton).wash]).toEqual([locale, 'machine']);
    }
  });
});

describe('what remove-background asks SAM 3 for', () => {
  const { samPrompts } = sharedSam;

  it('has one or two English nouns for every category', () => {
    for (const category of vocab.CATEGORY_IDS) {
      const prompts = samPrompts(category);
      expect([category, prompts.length >= 1 && prompts.length <= 2]).toEqual([category, true]);
      for (const p of prompts) expect(p).toMatch(/^[a-z -]+$/);
    }
    expect(samPrompts('jeans')).toEqual(['jeans', 'pants']);
  });

  it('reads what an accessory is from its name, in every language', () => {
    expect(samPrompts('accessory', 'Cinturón de cuero negro')[0]).toBe('belt');
    expect(samPrompts('accessory', 'Black leather belt')[0]).toBe('belt');
    expect(samPrompts('accessory', 'Écharpe en laine')[0]).toBe('scarf');
    expect(samPrompts('accessory', 'Orologio d’acciaio')[0]).toBe('watch');
    expect(samPrompts('accessory', 'Gürtel aus Leder')[0]).toBe('belt');
    expect(samPrompts('accessory', 'Óculos de sol')[0]).toBe('sunglasses');
    expect(samPrompts('accessory', 'Pañuelo de seda')).toEqual(['scarf', 'accessory']);
    expect(samPrompts('accessory', 'Broche')).toEqual(['accessory']);
  });
});
