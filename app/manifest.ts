import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'orbit',
    short_name: 'orbit',
    description: 'A private home for your unreleased music.',
    start_url: '/',
    display: 'standalone',
    background_color: '#050507',
    theme_color: '#050507',
    icons: [
      { src: '/brand/orbit-app-icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/brand/orbit-app-icon-512.png', sizes: '512x512', type: 'image/png' },
    ],
  };
}
