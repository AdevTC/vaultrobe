// POST { imagePath, category, name? } → { imagePath, cutoutUrl, signature }
//
// Takes the background off a garment you already have. Its picture was cropped with the background
// when fal wasn't set up, or a shop's photo came on white. The picture is already cropped to the
// garment, and a box around all of it makes SAM 3 pick the background, so SAM gets words instead:
// the category's noun ("jeans"), then a broader one ("pants") if the first finds nothing
// (_shared/sam.ts). The masks it returns (both shoes of a pair) cut the picture into a transparent
// PNG saved next to the old one. The app points the garment at it and deletes the old file with
// its next sync, as when a garment is deleted.

import { z } from 'npm:zod@4.6.7';

import { recordUsage, withinQuota } from '../_shared/claude.ts';
import { base64, cutoutFromMasks, hasTransparency, Image, segmentByText, store } from '../_shared/garments.ts';
import { adminClient, callerOf, corsHeaders, fail, json } from '../_shared/http.ts';
import { samPrompts } from '../_shared/sam.ts';
import { CATEGORY_IDS } from '../_shared/vocab.ts';

const Input = z.object({
  imagePath: z.string().min(3).max(200),
  category: z.enum(CATEGORY_IDS),
  name: z.string().max(120).optional(),
});

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return fail('bad_request', 405);

  const user = await callerOf(req);
  if (!user) return fail('unauthorized', 401);
  const input = Input.safeParse(await req.json().catch(() => null));
  if (!input.success) return fail('bad_request', 400);
  const { imagePath, category, name } = input.data;
  // Only your own folder, no traversal.
  if (!imagePath.startsWith(`${user.id}/`) || imagePath.includes('..')) return fail('bad_request', 400);
  if (!Deno.env.get('FAL_KEY')) return fail('ai_unavailable', 503);

  const admin = adminClient();
  try {
    if (!(await withinQuota(admin, user.id, 'cutout'))) return fail('quota_exceeded', 402);

    const file = await admin.storage.from('garments').download(imagePath);
    if (file.error || !file.data) return fail('bad_request', 404);
    const bytes = new Uint8Array(await file.data.arrayBuffer());
    const photo = (await Image.decode(bytes)) as Image;
    if (hasTransparency(photo.bitmap)) return fail('already_cut', 409);

    // The picture travels inside the request (a stored crop is small): no link to it leaves the
    // server, and fal can read it even from a local stack it couldn't reach.
    const dataUri = `data:${file.data.type || 'image/jpeg'};base64,${base64(bytes)}`;
    let masks: Uint8Array[] = [];
    for (const prompt of samPrompts(category, name).slice(0, 2)) {
      masks = (await segmentByText(dataUri, prompt)) ?? [];
      if (masks.length) break;
    }
    await recordUsage(admin, user.id, 'cutout');

    const cut = masks.length ? await cutoutFromMasks(photo, masks) : null;
    if (!cut) return fail('no_garment', 422);
    const stored = await store(admin, user.id, cut);
    if (!stored) return fail('internal', 500);
    return json({ imagePath: stored.path, cutoutUrl: stored.url, signature: cut.signature });
  } catch (error) {
    console.error('remove-background failed', error);
    return fail('ai_unavailable', 502);
  }
});
