import { redirect } from 'next/navigation';

export default async function LegacyLocaleRegisterRedirectPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale: raw } = await params;
  const locale = raw === 'en' ? 'en' : 'ar';
  redirect(`/${locale}/clients/register`);
}
