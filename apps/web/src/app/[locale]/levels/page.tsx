import { notFound } from 'next/navigation';
import { LevelsAndJourneySection } from '@/components/sections/LevelsAndJourneySection';

export default async function StandaloneLevelsPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (locale !== 'ar' && locale !== 'en') {
    notFound();
  }

  return <LevelsAndJourneySection />;
}
