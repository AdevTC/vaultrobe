import Anthropic from 'npm:@anthropic-ai/sdk@1.18.0';
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2.120.0';

import { env } from './http.ts';

export { betaZodOutputFormat } from 'npm:@anthropic-ai/sdk@1.18.0/helpers/beta/zod';

/** Vision + structured outputs. Thinking is always on (adaptive) for this model. */
export const MODEL = 'claude-opus-5-5';

/**
 * Server-side refusal fallback: if a safety classifier declines (rare for clothes, but it happens
 * on photos with people), the API re-runs the request on Anthropic's recommended model.
 */
export const FALLBACK_BETA = 'server-side-fallback-2026-07-01';

let client: Anthropic | undefined;
export function anthropic(): Anthropic {
  client ??= new Anthropic({ apiKey: env('ANTHROPIC_API_KEY') });
  return client;
}

export type UsageKind = 'scan' | 'stylist' | 'import' | 'cutout';

/** Free plan limits. Pro and Pro+ are unlimited (fair use). */
const FREE_LIMITS: Record<UsageKind, { max: number; window: 'month' | 'day' }> = {
  scan: { max: 10, window: 'month' },
  stylist: { max: 3, window: 'day' },
  import: { max: 30, window: 'month' },
  // Removing the background of a garment you already have (one SAM 3 call, two at most).
  cutout: { max: 50, window: 'month' },
};

export async function withinQuota(admin: SupabaseClient, userId: string, kind: UsageKind): Promise<boolean> {
  const { data: profile } = await admin.from('profiles').select('plan, plan_expires_at').eq('id', userId).single();
  const paid = profile && profile.plan !== 'free' && (!profile.plan_expires_at || new Date(profile.plan_expires_at) > new Date());
  if (paid) return true;

  const limit = FREE_LIMITS[kind];
  const since = new Date();
  since.setUTCHours(0, 0, 0, 0);
  if (limit.window === 'month') since.setUTCDate(1);
  const { count } = await admin
    .from('usage_events')
    .select('id', { count: 'exact', head: true })
    .eq('owner_id', userId)
    .eq('kind', kind)
    .gte('created_at', since.toISOString());
  return (count ?? 0) < limit.max;
}

export async function recordUsage(admin: SupabaseClient, userId: string, kind: UsageKind, units = 1): Promise<void> {
  await admin.from('usage_events').insert({ owner_id: userId, kind, units });
}
