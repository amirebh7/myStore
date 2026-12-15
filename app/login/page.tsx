import type { Metadata } from 'next';
import AuthExperience from '../../components/AuthExperience.tsx';

export const metadata: Metadata = {
  title: 'ورود به حساب کاربری | فولاد و قله',
  description:
    'ورود به حساب کاربری در فروشگاه تخصصی ابزارآلات ساختمانی و تجهیزات کمپینگ فولاد و قله',
};

export default function LoginPage() {
  return <AuthExperience initialMode="login" />;
}
