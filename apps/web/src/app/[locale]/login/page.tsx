import { redirect } from 'next/navigation';

export default async function LegacyLocaleLoginRedirectPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ next?: string }>;
}) {
  const { locale: raw } = await params;
  const { next } = await searchParams;
  const locale = raw === 'en' ? 'en' : 'ar';
  const query = next && /^\/(?!\/)[a-zA-Z0-9/_-]*$/.test(next) ? `?next=${encodeURIComponent(next)}` : '';
  redirect(`/${locale}/clients/login${query}`);
}
