import type { NextConfig } from 'next';

const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? '';

const nextConfig: NextConfig = {
  output: 'export',
  basePath,
  trailingSlash: true,
  images: { unoptimized: true },
  reactStrictMode: true,
  // Color profiles are imported as bytes, so CMYK export needs no requests.
  experimental: { turbopackImportTypeBytes: true },
  turbopack: { rules: { 'lcms.js': { loaders: ['./scripts/lcms-browser-loader.cjs'] } } },
};

export default nextConfig;
