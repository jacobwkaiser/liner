import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  images: { unoptimized: true },
  // The desktop app runs this server from its own folder.
  output: 'standalone',
};

export default nextConfig;
