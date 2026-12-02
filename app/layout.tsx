import { Analytics } from '@vercel/analytics/next'
import type { Metadata, Viewport } from 'next'
import { Inter, Noto_Nastaliq_Urdu } from 'next/font/google'
import Script from 'next/script'
import { Providers } from '@/components/providers'
import './globals.css'

const inter = Inter({ subsets: ['latin'], variable: '--font-inter', display: 'swap' })
const urdu = Noto_Nastaliq_Urdu({ subsets: ['arabic'], variable: '--font-urdu', display: 'swap' })

const siteUrl =
  process.env.SITE_URL ??
  (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : 'http://localhost:3000')

const description = 'Run your restaurant or shop with Soqive. Manage sales, orders, stock and staff across all your locations.'

export const metadata: Metadata = {
  // Resolves the relative icon and preview-image URLs Next generates into absolute ones.
  metadataBase: new URL(siteUrl),
  title: {
    default: 'Soqive | Restaurant & Shop Management System',
    template: '%s | Soqive',
  },
  description,
  applicationName: 'Soqive',
  generator: 'v0.app',
  verification: { google: 'a1KEMWie_uYogo7DcHaePUd5a6LTr-GBhNzdgsCKagg' },
  openGraph: {
    type: 'website',
    siteName: 'Soqive',
    title: 'Soqive | Restaurant & Shop Management System',
    description,
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Soqive | Restaurant & Shop Management System',
    description,
  },
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  colorScheme: 'light dark',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#fdf8f4' },
    { media: '(prefers-color-scheme: dark)', color: '#1c1012' },
  ],
}

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" suppressHydrationWarning className={`${inter.variable} ${urdu.variable} bg-background`}>
      <body className="font-sans antialiased">
        <Script id="gtm-init" strategy="afterInteractive">{`window.dataLayer = window.dataLayer || [];
function gtag(){dataLayer.push(arguments);}
gtag('js', new Date());`}</Script>
        <Script id="gtm" src="https://www.googletagmanager.com/gtm.js?id=GTM-TSVZRFP7" strategy="afterInteractive" />
        <Script id="clarity" strategy="afterInteractive">{`(function(c,l,a,r,i,t,y){
  c[a]=c[a]||function(){(c[a].q=c[a].q||[]).push(arguments)};
  t=l.createElement(r);t.async=1;t.src="https://www.clarity.ms/tag/"+i;
  y=l.getElementsByTagName(r)[0];y.parentNode.insertBefore(t,y);
})(window, document, "clarity", "script", "zm9zep2h3e");`}</Script>
        <Providers>{children}</Providers>
        {process.env.NODE_ENV === 'production' && <Analytics />}
      </body>
    </html>
  )
}
