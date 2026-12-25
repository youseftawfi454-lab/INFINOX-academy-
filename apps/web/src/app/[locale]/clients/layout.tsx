import { ClientAuthProvider } from '@/portals/clients/auth-context';

export default function ClientsPortalRootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <ClientAuthProvider>{children}</ClientAuthProvider>;
}
