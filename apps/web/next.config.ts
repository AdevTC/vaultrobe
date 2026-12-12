import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // The shared package ships TypeScript source.
  transpilePackages: ['@closeteca/core'],
  // Written into the server code at build time, so /u/<handle> finds the project on any host: Netlify
  // gives its functions the variables set in its panel, but not .env files.
  env: { SUPABASE_URL: process.env.SUPABASE_URL ?? '', SUPABASE_ANON_KEY: process.env.SUPABASE_ANON_KEY ?? '' },
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      '*.css': {
        loaders: ['@tailwindcss/turbopack'],
        as: '*.css',
      },
    },
  },
};

export default nextConfig;
