// What to ask SAM 3 for when it gets words instead of a box: remove-background cuts out a garment
// from a picture that is already cropped to it, where a box around the whole picture would pick the
// background. SAM 3 reads English nouns: the category's own first, then a broader one.

import type { CategoryId } from './vocab.ts';

const BY_CATEGORY: Record<CategoryId, string[]> = {
  tshirt: ['t-shirt', 'shirt'],
  polo: ['polo shirt', 'shirt'],
  shirt: ['shirt', 'clothing'],
  sweater: ['sweater', 'clothing'],
  hoodie: ['hoodie', 'sweatshirt'],
  jacket: ['jacket', 'coat'],
  coat: ['coat', 'jacket'],
  jeans: ['jeans', 'pants'],
  trousers: ['pants', 'clothing'],
  shorts: ['shorts', 'pants'],
  skirt: ['skirt', 'clothing'],
  dress: ['dress', 'clothing'],
  sneakers: ['sneaker', 'shoe'],
  boots: ['boot', 'shoe'],
  dress_shoes: ['shoe', 'footwear'],
  sandals: ['sandal', 'shoe'],
  cap: ['cap', 'hat'],
  bag: ['bag', 'handbag'],
  accessory: ['accessory'],
};

/** Accessories say what they are in their name, in any of the app's languages (accents dropped). */
const ACCESSORIES: Array<[string, string[]]> = [
  ['belt', ['belt', 'cinturon', 'ceinture', 'cintura', 'gurtel', 'guertel', 'cinto']],
  ['scarf', ['scarf', 'bufanda', 'panuelo', 'foulard', 'echarpe', 'sciarpa', 'schal', 'halstuch', 'cachecol', 'lenco']],
  ['watch', ['watch', 'reloj', 'montre', 'orologio', 'uhr', 'relogio']],
  ['sunglasses', ['sunglasses', 'glasses', 'gafas', 'lunettes', 'occhiali', 'brille', 'oculos']],
  ['tie', ['necktie', 'tie', 'corbata', 'cravate', 'cravatta', 'krawatte', 'gravata']],
  ['necklace', ['necklace', 'collar', 'collier', 'collana', 'halskette', 'colar']],
  ['bracelet', ['bracelet', 'pulsera', 'bracciale', 'armband', 'pulseira']],
  ['hat', ['hat', 'beanie', 'sombrero', 'gorro', 'chapeau', 'bonnet', 'cappello', 'berretto', 'hut', 'mutze', 'chapeu']],
  ['gloves', ['glove', 'guante', 'gant', 'guanti', 'handschuh', 'luva']],
  ['socks', ['sock', 'calcetin', 'chaussette', 'calzin', 'socken', 'meia']],
  ['wallet', ['wallet', 'cartera', 'billetera', 'portefeuille', 'portafoglio', 'geldborse', 'geldboerse', 'carteira']],
];

function plain(text: string): string {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}

/** At most two prompts, most specific first; remove-background tries the second only if the first finds nothing. */
export function samPrompts(category: CategoryId, name = ''): string[] {
  if (category !== 'accessory') return BY_CATEGORY[category];
  const words = plain(name).split(/[^\p{L}]+/u).filter(Boolean);
  const found = ACCESSORIES.find(([, stems]) => words.some((w) => stems.some((s) => w.startsWith(s))));
  return found ? [found[0], 'accessory'] : BY_CATEGORY.accessory;
}
