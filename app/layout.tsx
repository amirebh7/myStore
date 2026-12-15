import type { Metadata } from 'next';
import localFont from 'next/font/local';
import {
  JetBrains_Mono,
  Readex_Pro,
  Noto_Naskh_Arabic,
} from 'next/font/google';
import './globals.css';

const vazirmatn = localFont({
  src: [
    {
      path: './fonts/vazir/Vazirmatn-Light.woff2',
      weight: '300',
      style: 'normal',
    },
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
  fallback: ['Tahoma', 'Arial', 'sans-serif'],
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-mono',
  display: 'swap',
});

const readexPro = Readex_Pro({
  subsets: ['arabic', 'latin'],
  weight: ['400', '600', '700'],
  variable: '--font-readex-pro',
  display: 'swap',
});

const notoNaskhArabic = Noto_Naskh_Arabic({
  subsets: ['arabic'],
  weight: ['400', '600', '700'],
  variable: '--font-noto-naskh',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'فولاد و قله | سامانه فروشگاهی ابزارآلات ساختمانی و تجهیزات کمپینگ',
  description:
    'پلتفرم جامع فروشگاهی ابزارآلات ساختمانی و تجهیزات کمپینگ با معماری ماژولار، چندانباری، قیمت‌گذاری ارزی و تقویم شمسی',
  openGraph: {
    title: 'فولاد و قله | سامانه فروشگاهی ابزارآلات ساختمانی و تجهیزات کمپینگ',
    description:
      'پلتفرم جامع فروشگاهی ابزارآلات ساختمانی و تجهیزات کمپینگ با معماری ماژولار، چندانباری، قیمت‌گذاری ارزی و تقویم شمسی',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'فولاد و قله | سامانه فروشگاهی ابزارآلات ساختمانی و تجهیزات کمپینگ',
    description:
      'پلتفرم جامع فروشگاهی ابزارآلات ساختمانی و تجهیزات کمپینگ با معماری ماژولار، چندانباری، قیمت‌گذاری ارزی و تقویم شمسی',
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
      className={`${vazirmatn.variable} ${jetbrainsMono.variable} ${readexPro.variable} ${notoNaskhArabic.variable}`}
    >
      <body
        suppressHydrationWarning
        className="min-h-screen bg-white text-slate-900 antialiased selection:bg-blue-600 selection:text-white"
        style={{ fontFamily: 'var(--font-vazirmatn), sans-serif' }}
      >
        {children}
      </body>
    </html>
  );
}
