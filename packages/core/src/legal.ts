import { PUBLIC_WEB } from './social';
import type { Locale, Profile } from './types';

/**
 * The terms everyone has accepted, as the date they last changed in an important way. Bumping it
 * asks every account to accept again before carrying on; the website shows it as "last updated".
 */
export const TERMS_VERSION = '2026-12-09';

export type LegalPage = 'privacy' | 'terms' | 'delete-account';

/**
 * The legal pages live on the website, in the app's language: <web>/fr/privacy. The text
 * itself is Spanish or English; the other languages show the English one with a note in theirs.
 */
export const legalUrl = (page: LegalPage, locale: Locale) => `${PUBLIC_WEB}/${locale}/${page}`;

/** True until this account has accepted the current terms (App Store guideline 1.2). */
export const needsTermsAcceptance = (profile: Pick<Profile, 'termsVersion'>) => profile.termsVersion !== TERMS_VERSION;
