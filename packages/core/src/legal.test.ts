import { describe, expect, it } from 'vitest';

import { legalUrl, needsTermsAcceptance, TERMS_VERSION } from './legal';
import { profileToRow, rowToProfile, type ProfileRow } from './sync';

const row: ProfileRow = {
  id: 'u1',
  handle: 'carla',
  name: 'Carla',
  avatar_hue: 200,
  city: null,
  locale: 'es',
  plan: 'free',
  is_private: true,
  closet_visibility: 'friends',
};

describe('legal', () => {
  it('links to the pages in the reader’s language', () => {
    expect(legalUrl('privacy', 'es')).toBe('https://closeteca.netlify.app/es/privacy');
    expect(legalUrl('delete-account', 'en')).toBe('https://closeteca.netlify.app/en/delete-account');
    expect(legalUrl('terms', 'fr')).toBe('https://closeteca.netlify.app/fr/terms');
  });

  it('asks to accept until the current version is on the profile', () => {
    expect(needsTermsAcceptance(rowToProfile(row, []))).toBe(true);
    expect(needsTermsAcceptance(rowToProfile({ ...row, terms_version: '2020-01-01' }, []))).toBe(true);
    expect(needsTermsAcceptance(rowToProfile({ ...row, terms_version: TERMS_VERSION }, []))).toBe(false);
  });

  it('never pushes the accepted version: only the server sets it', () => {
    const profile = rowToProfile({ ...row, terms_version: TERMS_VERSION }, []);
    expect(profile.termsVersion).toBe(TERMS_VERSION);
    expect(profileToRow(profile)).not.toHaveProperty('terms_version');
  });
});
