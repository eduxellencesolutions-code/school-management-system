import type { Metadata, Viewport } from 'next'
import { Inter, JetBrains_Mono } from 'next/font/google'
import Script from 'next/script'
import { Toaster } from 'react-hot-toast'
import { NextIntlClientProvider } from 'next-intl'
import { getLocale, getMessages } from 'next-intl/server'
import AnnouncementTicker from '@/components/announcements/AnnouncementTicker'
import TawkWidget from '@/components/support/TawkWidget'
import SiteFooter from '@/components/brand/SiteFooter'
import { getSupportConfig } from '@/lib/support/getSupportConfig'
import '@/styles/globals.css'

const META_PIXEL_ID = '5577477592316970'

// Google Fonts using Next.js built-in optimization
const inter = Inter({
  subsets: ['latin'],
  variable: '--font-inter',
  display: 'swap',
})
const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  variable: '--font-mono',
  display: 'swap',
})

// Comprehensive SEO Metadata configuration
export const metadata: Metadata = {
  metadataBase: new URL('https://results.eduxellence.org'),
  title: {
    default: 'Eduxellence Results | Smart Academic Assessment & Result Portal',
    template: '%s | Eduxellence Results',
  },
  description: 'Streamlined academic assessment, student grading, report card generation, and result management platform for primary, secondary, and tertiary institutions.',
  keywords: [
    'school result checker',
    'academic records portal',
    'report card generator',
    'result management system',
    'student grading software',
    'eduxellence results',
    'school management system'
  ],
  authors: [{ name: 'Eduxellence Solutions', url: 'https://results.eduxellence.org' }],
  creator: 'Eduxellence Solutions',
  publisher: 'Eduxellence Solutions',
  alternates: {
    canonical: 'https://results.eduxellence.org',
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      'max-video-preview': -1,
      'max-image-preview': 'large',
      'max-snippet': -1,
    },
  },
  openGraph: {
    type: 'website',
    locale: 'en_US',
    url: 'https://results.eduxellence.org',
    title: 'Eduxellence Results | Smart Academic Assessment & Result Portal',
    description: 'Streamlined academic assessment, student grading, report card generation, and result management platform for modern schools.',
    siteName: 'Eduxellence Results',
    images: [
      {
        url: 'https://raw.githubusercontent.com/jesylvesterboy-source/my-website/main/Eduxellence.ico',
        width: 512,
        height: 512,
        alt: 'Eduxellence Results Logo',
      },
    ],
  },
  twitter: {
    card: 'summary',
    title: 'Eduxellence Results | Smart Academic Assessment Portal',
    description: 'Automated student result processing, report card generation, and grade tracking.',
    images: ['https://raw.githubusercontent.com/jesylvesterboy-source/my-website/main/Eduxellence.ico'],
  },
  manifest: '/manifest.json',
  icons: {
    icon: 'https://raw.githubusercontent.com/jesylvesterboy-source/my-website/main/Eduxellence.ico',
    apple: 'https://raw.githubusercontent.com/jesylvesterboy-source/my-website/main/Eduxellence.ico',
    shortcut: 'https://raw.githubusercontent.com/jesylvesterboy-source/my-website/main/Eduxellence.ico',
  },
}

export const viewport: Viewport = {
  themeColor: '#1C6EF2',
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const locale = await getLocale()
  const messages = await getMessages()
  const support = await getSupportConfig()

  return (
    <html lang={locale} className={`${inter.variable} ${jetbrainsMono.variable}`}>
      <body className="overflow-x-hidden w-full max-w-[100vw]">
        <Script id="meta-pixel-base" strategy="afterInteractive">
          {`
            !function(f,b,e,v,n,t,s)
            {if(f.fbq)return;n=f.fbq=function(){n.callMethod?
            n.callMethod.apply(n,arguments):n.queue.push(arguments)};
            if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';
            n.queue=[];t=b.createElement(e);t.async=!0;
            t.src=v;s=b.getElementsByTagName(e)[0];
            s.parentNode.insertBefore(t,s)}(window, document,'script',
            'https://connect.facebook.net/en_US/fbevents.js');
            fbq('init', '${META_PIXEL_ID}');
            fbq('track', 'PageView');
          `}
        </Script>
        <noscript>
          <img
            height="1"
            width="1"
            style={{ display: 'none' }}
            src={`https://www.facebook.com/tr?id=${META_PIXEL_ID}&ev=PageView&noscript=1`}
            alt=""
          />
        </noscript>
        <NextIntlClientProvider locale={locale} messages={messages}>
          {/* Global Announcement Ticker */}
          <AnnouncementTicker />
          {/* Tawk.to live chat (platform or tenant) */}
          {support.mode === 'platform' && <TawkWidget />}
          {support.mode === 'tenant' && <TawkWidget propertyId={support.propertyId} widgetId={support.widgetId} />}
          {children}
          <SiteFooter />
        </NextIntlClientProvider>
        <Toaster
          position="top-right"
          toastOptions={{
            duration: 4000,
            style: {
              background: '#0D1117',
              color: '#fff',
              fontSize: '14px',
              borderRadius: '6px',
              padding: '10px 14px',
            },
            success: { iconTheme: { primary: '#22c55e', secondary: '#fff' } },
            error:   { iconTheme: { primary: '#ef4444', secondary: '#fff' } },
          }}
        />
        <Script
          id="hs-script-loader"
          src="https://js-eu1.hs-scripts.com/149783007.js"
          strategy="afterInteractive"
        />
        <Script
          src="https://www.googletagmanager.com/gtag/js?id=G-CE238105D3"
          strategy="afterInteractive"
        />
        <Script id="google-analytics" strategy="afterInteractive">
          {`
            window.dataLayer = window.dataLayer || [];
            function gtag(){dataLayer.push(arguments);}
            gtag('js', new Date());
            gtag('config', 'G-CE238105D3');
          `}
        </Script>
      </body>
    </html>
  )
}
