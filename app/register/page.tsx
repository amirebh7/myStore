import type { Metadata } from 'next';
import AuthExperience from '../../components/AuthExperience.tsx';

export const metadata: Metadata = {
  title: 'ثبت‌نام در فروشگاه | فولاد و قله',
  description:
    'ایجاد حساب کاربری در فروشگاه تخصصی ابزارآلات ساختمانی و تجهیزات کمپینگ فولاد و قله',
};

export default function RegisterPage() {
  return <AuthExperience initialMode="register" />;
}
