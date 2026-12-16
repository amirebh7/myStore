import type { Metadata } from 'next';
import StorefrontCartPageClient from '../../components/StorefrontCartPageClient.tsx';

export const metadata: Metadata = {
  title: 'سبد خرید | فولاد و قله',
  description: 'مشاهده و مدیریت کالاهای انتخاب‌شده برای خرید از فروشگاه فولاد و قله.',
};

export default function CartPage() {
  return <StorefrontCartPageClient />;
}
