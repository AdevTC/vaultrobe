import { TERMS_VERSION } from '@closeteca/core';

import { SITE_URL } from './site';

/**
 * Who runs the service, as the legal pages must say (LSSI, GDPR). Set on the server (Netlify), not
 * in the repository: for a sole trader these are personal details. Until they're set, the pages
 * show placeholders and a draft notice (docs/LAUNCH.md, step 13).
 */
export const LEGAL = {
  owner: process.env.LEGAL_OWNER || '[Titular / Owner]',
  taxId: process.env.LEGAL_TAX_ID || '[NIF]',
  address: process.env.LEGAL_ADDRESS || '[Dirección / Address]',
  email: process.env.LEGAL_EMAIL || '[email]',
  /** Public host of the site, for "your profile appears at …". */
  host: new URL(SITE_URL).host,
  /** Last important change: the version the app asks everyone to accept. */
  updated: TERMS_VERSION,
  /** True until a lawyer has reviewed the texts and the details above are filled in. */
  draft: process.env.LEGAL_REVIEWED !== 'true',
};

export type LegalDetails = typeof LEGAL;
