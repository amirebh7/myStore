import { createPageMetadata } from '../../lib/seo/metadata.ts';
import StorefrontCartPageClient from '../../components/StorefrontCartPageClient.tsx';

export const metadata = createPageMetadata({
  title: 'سبد خرید',
  description: 'مدیریت کالاهای انتخاب‌شده برای خرید از فروشگاه فولاد و قله.',
  path: '/cart',
  noIndex: true,
});

export default function CartPage() {
  return <StorefrontCartPageClient />;
}
