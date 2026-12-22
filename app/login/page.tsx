import { createPageMetadata } from '../../lib/seo/metadata.ts';
import AuthExperience from '../../components/AuthExperience.tsx';

export const metadata = createPageMetadata({
  title: 'ورود یا ثبت‌نام',
  description: 'ورود و ثبت‌نام امن در فروشگاه فولاد و قله.',
  path: '/login',
  noIndex: true,
});

interface LoginPageProps {
  searchParams?: Promise<{ next?: string | string[] }>;
}

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const resolved = searchParams ? await searchParams : undefined;
  const rawNext = Array.isArray(resolved?.next) ? resolved.next[0] : resolved?.next;
  return <AuthExperience nextPath={rawNext} />;
}
