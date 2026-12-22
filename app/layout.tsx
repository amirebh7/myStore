import type { Metadata } from 'next';
import localFont from 'next/font/local';
import './globals.css';
import { getSiteBaseUrl } from '../lib/seo/seo-and-feeds.ts';

const vazirmatn = localFont({
  src: [
    {
      path: './fonts/vazir/Vazirmatn-Regular.woff2',
      weight: '400',
      style: 'normal',
    },
    {
      path: './fonts/vazir/Vazirmatn-Medium.woff2',
      weight: '500',
      style: 'normal',
    },
    {
      path: './fonts/vazir/Vazirmatn-SemiBold.woff2',
      weight: '600',
      style: 'normal',
    },
    {
      path: './fonts/vazir/Vazirmatn-Bold.woff2',
      weight: '700',
      style: 'normal',
    },
    {
      path: './fonts/vazir/Vazirmatn-ExtraBold.woff2',
      weight: '800',
      style: 'normal',
    },
  ],
  variable: '--font-vazirmatn',
  display: 'swap',
  // Prevent all 5 font weights (~250 KB) from competing with mobile LCP hero image on initial load.
  preload: false,
  fallback: ['Tahoma', 'Arial', 'sans-serif'],
});

const defaultTitle = 'فولاد و قله | فروشگاه تخصصی ابزارآلات و تجهیزات کمپینگ';
const defaultDescription =
  'خرید ابزارآلات صنعتی و ساختمانی و تجهیزات کمپینگ با ضمانت اصالت، مقایسه مشخصات و ارسال سراسری از فولاد و قله.';

export const metadata: Metadata = {
  metadataBase: new URL(getSiteBaseUrl()),
  applicationName: 'فولاد و قله',
  title: defaultTitle,
  description: defaultDescription,
  referrer: 'origin-when-cross-origin',
  formatDetection: { telephone: false },
  openGraph: {
    title: defaultTitle,
    description: defaultDescription,
    siteName: 'فولاد و قله',
    locale: 'fa_IR',
    type: 'website',
  },
  twitter: {
    card: 'summary',
    title: defaultTitle,
    description: defaultDescription,
  },
  robots: {
    index: true,
    follow: true,
    googleBot: { index: true, follow: true },
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="fa"
      dir="rtl"
      className={vazirmatn.variable}
    >
      <body
        suppressHydrationWarning
        className="min-h-screen antialiased"
        style={{ fontFamily: 'var(--font-vazirmatn), sans-serif' }}
      >
        {children}
      </body>
    </html>
  );
}
