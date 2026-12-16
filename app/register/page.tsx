import { createPageMetadata } from '../../lib/seo/metadata.ts';
import AuthExperience from '../../components/AuthExperience.tsx';

export const metadata = createPageMetadata({
  title: 'ثبت‌نام در فروشگاه',
  description: 'ایجاد حساب کاربری برای خرید از فروشگاه فولاد و قله.',
  path: '/register',
  noIndex: true,
});

export default function RegisterPage() {
  return <AuthExperience initialMode="register" />;
}
