import { Analytics } from '@vercel/analytics/next'
import type { Metadata, Viewport } from 'next'
import { Inter, Noto_Nastaliq_Urdu } from 'next/font/google'
import Script from 'next/script'
import { Providers } from '@/components/providers'
import './globals.css'

const inter = Inter({ subsets: ['latin'], variable: '--font-inter', display: 'swap' })
const urdu = Noto_Nastaliq_Urdu({ subsets: ['arabic'], variable: '--font-urdu', display: 'swap' })

export const metadata: Metadata = {
  title: {
    default: 'Zaiqa RMS - Restaurant Management System',
    template: '%s | Zaiqa RMS',
  },
  description:
    'Multi-tenant restaurant management platform: POS, orders, inventory, vendors, menu, finance and reports in English and Urdu.',
  generator: 'v0.app',
  verification: { google: 'a1KEMWie_uYogo7DcHaePUd5a6LTr-GBhNzdgsCKagg' },
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  colorScheme: 'light dark',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#f6f7fa' },
    { media: '(prefers-color-scheme: dark)', color: '#14151f' },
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
        <Providers>{children}</Providers>
        {process.env.NODE_ENV === 'production' && <Analytics />}
      </body>
    </html>
  )
}
