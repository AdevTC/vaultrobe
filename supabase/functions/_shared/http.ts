import { createClient, type SupabaseClient, type User } from 'npm:@supabase/supabase-js@2.120.0';

export const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

export function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
}

/** Error codes the app maps to its own copy; never leak internals to the client. */
export type ErrorCode = 'unauthorized' | 'bad_request' | 'quota_exceeded' | 'ai_unavailable' | 'refused' | 'unreadable' | 'not_clothing' | 'no_garment' | 'already_cut' | 'internal';

export function fail(code: ErrorCode, status: number): Response {
  return json({ error: code }, status);
}

export function env(name: string): string {
  const value = Deno.env.get(name);
  if (!value) throw new Error(`Missing env ${name}`);
  return value;
}

/** Service-role client: bypasses RLS, so every query must scope to the caller's id by hand. */
export function adminClient(): SupabaseClient {
  return createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), { auth: { persistSession: false } });
}

/** Resolves the signed-in caller from the request's JWT, or null. */
export async function callerOf(req: Request): Promise<User | null> {
  const authorization = req.headers.get('Authorization');
  if (!authorization) return null;
  const client = createClient(env('SUPABASE_URL'), env('SUPABASE_ANON_KEY'), {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false },
  });
  const { data, error } = await client.auth.getUser();
  return error ? null : data.user;
}
