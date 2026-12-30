import type { Metadata } from 'next';
import { DM_Sans, JetBrains_Mono, Plus_Jakarta_Sans } from 'next/font/google';
import { QueryProvider } from '@/components/query-provider';
import './globals.css';

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-plus-jakarta',
  display: 'swap',
});

const dmSans = DM_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-dm-sans',
  display: 'swap',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-jetbrains-mono',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'Bugasura Board',
  description:
    'A clean, Jira-inspired workspace for managing Bugasura issues, sprints, requirements, and comments via the Bugasura REST API.',
  openGraph: {
    title: 'Bugasura Board',
    description:
      'A clean, Jira-inspired workspace for managing Bugasura issues, sprints, requirements, and comments via the Bugasura REST API.',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Bugasura Board',
    description:
      'A clean, Jira-inspired workspace for managing Bugasura issues, sprints, requirements, and comments via the Bugasura REST API.',
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      className={`${plusJakarta.variable} ${dmSans.variable} ${jetbrainsMono.variable}`}
    >
      <body className="min-h-screen bg-white text-[#172B4D] antialiased" suppressHydrationWarning>
        <QueryProvider>{children}</QueryProvider>
      </body>
    </html>
  );
}
