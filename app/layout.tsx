
import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'DREAM GARAGE',
  description: 'YOUR GAME. YOUR DREAM. YOUR HISTORY.',
  applicationName: 'DREAM GARAGE',
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="ko">
      <body>{children}</body>
    </html>
  );
}
