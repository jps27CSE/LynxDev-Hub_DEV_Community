import { ClerkProvider } from "@clerk/nextjs";
import AppShell from "./_components/AppShell";
import UserDetailProvider from "./_components/UserDetailProvider";

export default function RoutesLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <ClerkProvider>
      <UserDetailProvider>
        <AppShell>{children}</AppShell>
      </UserDetailProvider>
    </ClerkProvider>
  );
}
