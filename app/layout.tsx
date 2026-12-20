import type { Metadata, Viewport } from 'next';
import '@fontsource-variable/instrument-sans';
import '@fontsource/instrument-serif/400.css';
import '@fontsource/instrument-serif/400-italic.css';
import '@fontsource/ibm-plex-mono/400.css';
import '@fontsource/ibm-plex-mono/500.css';
import './styles/base.css';
import './styles/views.css';
import './styles/player.css';
import './styles/modals.css';
import './styles/drawer.css';
import './styles/public.css';
import './styles/responsive.css';

export const metadata: Metadata = {
  title: 'liner — a quiet home for your music',
  description:
    'liner is a private studio for your music. Store every version, shape ideas, and share tracks with the people who matter.',
};

export const viewport: Viewport = {
  themeColor: '#f2efe7',
  width: 'device-width',
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
