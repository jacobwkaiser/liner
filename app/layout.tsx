import type { Metadata, Viewport } from 'next';
import './styles/tokens.css';
import './styles/base.css';
import './styles/views.css';
import './styles/player.css';
import './styles/modals.css';
import './styles/drawer.css';
import './styles/public.css';
import './styles/stage.css';
import './styles/customize.css';
import './styles/onboarding.css';
import './styles/tour.css';
import './styles/responsive.css';

export const metadata: Metadata = {
  title: 'orbit',
  description: 'A private home for your unreleased music.',
};

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#f7f6f3' },
    { media: '(prefers-color-scheme: dark)', color: '#0b0b0d' },
  ],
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
