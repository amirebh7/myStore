import { createPageMetadata } from '../../lib/seo/metadata.ts';
import AuthExperience from '../../components/AuthExperience.tsx';

export const metadata = createPageMetadata({
  title: 'ورود به حساب کاربری',
  description: 'ورود امن به حساب کاربری فروشگاه فولاد و قله.',
  path: '/login',
  noIndex: true,
});

export default function LoginPage() {
  return <AuthExperience initialMode="login" />;
}
