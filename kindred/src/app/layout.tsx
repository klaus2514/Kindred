
import type { Metadata } from 'next';
import './globals.css';

import { SiteNav } from '@/components/SiteNav';
import { AuthProvider } from '@/components/AuthProvider';
import { ThemeProvider } from '@/components/ThemeProvider';

export const metadata: Metadata = {
  title: 'kindred. — Find your kind of connection',
  description: 'A more thoughtful way to meet people who get you.',
};

const themeInitializer = `
(function () {
  try {
    var saved = localStorage.getItem('kindred-theme');
    var theme = saved === 'light' || saved === 'dark'
      ? saved
      : (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');

    document.documentElement.dataset.theme = theme;
  } catch (error) {
    document.documentElement.dataset.theme = 'light';
  }
})();
`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitializer }} />
      </head>

      <body>
        <ThemeProvider>
          <AuthProvider>
            <SiteNav />
            {children}
          </AuthProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
