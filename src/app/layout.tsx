import { Inter, JetBrains_Mono, Rajdhani } from 'next/font/google';
import './globals.css';
import { SkipLink } from '@/components/shared/ui/SkipLink';

// Rajdhani for titles and buttons, Inter for reading, JetBrains Mono for data and
// every piece of text the game draws. globals.css @theme points its font tokens here.
const rajdhani = Rajdhani({ subsets: ['latin'], weight: ['500', '600', '700'], variable: '--font-rajdhani' });
const inter = Inter({ subsets: ['latin'], variable: '--font-inter' });
const jetbrainsMono = JetBrains_Mono({ subsets: ['latin'], weight: ['400'], variable: '--font-jetbrains-mono' });

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      className={`dark ${rajdhani.variable} ${inter.variable} ${jetbrainsMono.variable}`}
      suppressHydrationWarning
    >
      <body suppressHydrationWarning>
        <SkipLink />
        <div className="relative">{children}</div>
      </body>
    </html>
  );
}
