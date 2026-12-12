import { normalizeOutbox, pendingCount, type Locale } from '@closeteca/core';
import * as AppleAuthentication from 'expo-apple-authentication';
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { Platform } from 'react-native';
import { create } from 'zustand';

import { disablePush } from './notifications';
import { useCloset } from './store';
import { supabase, type SocialProvider } from './supabase';
import { syncNow } from './sync';

export type AuthStatus = 'loading' | 'signedOut' | 'signedIn';

/** Mirrors the Supabase session. Without a backend it is always signed out. */
export const useAuth = create<{ status: AuthStatus; email?: string; name?: string }>(() => ({ status: supabase ? 'loading' : 'signedOut' }));

/**
 * Mount once at startup. The device's closet follows the session: signing in adopts it for that
 * account, signing out clears it. (Supabase advises against awaiting its calls in this callback,
 * so it only updates local state; syncing reacts to the store.)
 */
export function startAuthListener(): () => void {
  if (!supabase) return () => {};
  const { data } = supabase.auth.onAuthStateChange((_event, session) => {
    const user = session?.user;
    if (user) {
      const name = typeof user.user_metadata?.name === 'string' ? user.user_metadata.name : undefined;
      useAuth.setState({ status: 'signedIn', email: user.email ?? undefined, name });
      useCloset.getState().enterAccount({ userId: user.id, email: user.email ?? undefined });
    } else {
      useAuth.setState({ status: 'signedOut', email: undefined, name: undefined });
      if (useCloset.getState().account) useCloset.getState().leaveAccount();
    }
  });
  return () => data.subscription.unsubscribe();
}

// ------------------------------------------------------------------------------------- errors

export type AuthErrorKind = 'invalidEmail' | 'invalidCode' | 'tooMany' | 'offline' | 'failed';

export function authErrorKind(e: unknown): AuthErrorKind {
  const err = e as { name?: string; code?: string; status?: number; message?: string };
  const code = err.code ?? '';
  // supabase-js also wraps server errors (5xx) as retryable: those aren't the connection's fault.
  if (typeof err.status === 'number' && err.status >= 500) return 'failed';
  if (err.name === 'AuthRetryableFetchError' || /network|fetch/i.test(err.message ?? '')) return 'offline';
  if (err.status === 429 || code.includes('rate_limit')) return 'tooMany';
  if (code === 'otp_expired' || code === 'invalid_credentials' || code === 'otp_disabled') return 'invalidCode';
  if (code === 'email_address_invalid' || code === 'validation_failed' || code === 'email_address_not_authorized') return 'invalidEmail';
  return 'failed';
}

export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

// ------------------------------------------------------------------------------------- email code

/**
 * What the sign-in email carries. Our template (supabase/templates/code.html) only has the code.
 * Supabase's default one, which a hosted project uses until it has its own SMTP (LAUNCH step 8), has a
 * link instead: it comes back to /auth-callback with a ?code= that this same device can trade for a
 * session (PKCE). EXPO_PUBLIC_AUTH_EMAIL=link tells the sign-in screen to ask for the link.
 */
export const EMAIL_SIGN_IN: 'code' | 'link' = process.env.EXPO_PUBLIC_AUTH_EMAIL === 'link' ? 'link' : 'code';

/** Sends the sign-in email: a code or a link, as EMAIL_SIGN_IN says. */
export async function sendEmailCode(email: string, locale: Locale): Promise<void> {
  if (!supabase) throw new Error('no backend');
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: { shouldCreateUser: true, data: { locale }, emailRedirectTo: authRedirectUrl() },
  });
  if (error) throw error;
}

export async function verifyEmailCode(email: string, token: string): Promise<void> {
  if (!supabase) throw new Error('no backend');
  const { error } = await supabase.auth.verifyOtp({ email, token, type: 'email' });
  if (error) throw error;
}

// ------------------------------------------------------------------------------------- social

/** Native Sign in with Apple exists only on iOS; elsewhere Apple goes through the browser. */
export async function nativeAppleAvailable(): Promise<boolean> {
  return Platform.OS === 'ios' && (await AppleAuthentication.isAvailableAsync());
}

/** Returns false when the person cancels. */
export async function signInWithApple(): Promise<boolean> {
  if (!supabase) throw new Error('no backend');
  let credential: AppleAuthentication.AppleAuthenticationCredential;
  try {
    credential = await AppleAuthentication.signInAsync({
      requestedScopes: [AppleAuthentication.AppleAuthenticationScope.FULL_NAME, AppleAuthentication.AppleAuthenticationScope.EMAIL],
    });
  } catch (e) {
    if ((e as { code?: string }).code === 'ERR_REQUEST_CANCELED') return false;
    throw e;
  }
  if (!credential.identityToken) throw new Error('Apple returned no identity token');
  const { error } = await supabase.auth.signInWithIdToken({ provider: 'apple', token: credential.identityToken });
  if (error) throw error;
  // Apple shares the name only on the very first sign-in: keep it for the profile.
  const name = [credential.fullName?.givenName, credential.fullName?.familyName].filter(Boolean).join(' ');
  if (name) {
    useAuth.setState({ name });
    void supabase.auth.updateUser({ data: { name } });
  }
  return true;
}

export function authRedirectUrl(): string {
  return Platform.OS === 'web' ? `${window.location.origin}/auth-callback` : Linking.createURL('auth-callback');
}

/** Google (and Apple outside iOS) through the system browser, PKCE. Returns false on cancel. */
export async function signInWithProvider(provider: SocialProvider): Promise<boolean> {
  if (!supabase) throw new Error('no backend');
  const redirectTo = authRedirectUrl();
  if (Platform.OS === 'web') {
    const { error } = await supabase.auth.signInWithOAuth({ provider, options: { redirectTo } });
    if (error) throw error;
    return true; // the page navigates away and comes back to /auth-callback
  }
  const { data, error } = await supabase.auth.signInWithOAuth({ provider, options: { redirectTo, skipBrowserRedirect: true } });
  if (error) throw error;
  const result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
  if (result.type !== 'success') return false;
  await completeOAuth(result.url);
  return true;
}

/** Exchanges the ?code= of an OAuth redirect for a session. */
export async function completeOAuth(url: string): Promise<void> {
  const params = new URL(url).searchParams;
  const code = params.get('code');
  if (!code) throw new Error(params.get('error_description') ?? 'missing code');
  await exchangeAuthCode(code);
}

/**
 * Exchanges in flight or done, by code. On Android the same code reaches the app twice: the
 * browser sheet returns it, and the system also opens /auth-callback with it. A code is single use,
 * so a second exchange fails ("flow state not found") and, if it lost the race, the sign-in screen
 * would show an error although the person is signed in. Both callers share one exchange instead.
 */
const exchanges = new Map<string, Promise<void>>();

/** Trades the code of a sign-in redirect (OAuth or the email link) for a session. */
export function exchangeAuthCode(code: string): Promise<void> {
  const known = exchanges.get(code);
  if (known) return known;
  const exchange = (async () => {
    if (!supabase) return;
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) throw error;
  })();
  exchanges.set(code, exchange);
  exchange.catch(() => exchanges.delete(code)); // a failed exchange may be tried again
  return exchange;
}

// ------------------------------------------------------------------------------------- session

/** Uploads what's pending, then signs out (falls back to this device only when offline). */
export async function signOut(): Promise<void> {
  if (!supabase) return;
  await syncNow().catch(() => undefined);
  // This phone stops getting the account's notifications.
  await disablePush().catch(() => undefined);
  const { error } = await supabase.auth.signOut();
  if (error) await supabase.auth.signOut({ scope: 'local' });
}

/** Deletes the account and everything in it on the server, then signs out here. */
export async function deleteAccount(): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.functions.invoke('delete-account', { method: 'POST' });
  if (error) throw error;
  await supabase.auth.signOut({ scope: 'local' });
}

/** Pending local changes: sign-out loses them if they never reach the server. */
export function pendingChanges(): number {
  return pendingCount(normalizeOutbox(useCloset.getState().outbox));
}
