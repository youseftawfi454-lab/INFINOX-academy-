import type { Metadata } from 'next';
import { InstructorAuthProvider } from '@/portals/instructors/auth-context';

export const metadata: Metadata = {
  title: 'بوابة المحاضرين | Instructors Portal',
  robots: {
    index: false,
    follow: false,
  },
};

export default function InstructorsPortalLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <InstructorAuthProvider>{children}</InstructorAuthProvider>;
}
