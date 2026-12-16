import type { Metadata } from 'next';
import localFont from 'next/font/local';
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
