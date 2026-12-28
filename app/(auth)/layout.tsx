import { ClerkProvider } from "@clerk/nextjs";

/**
 * Clerk Elements needs ClerkProvider, but only auth pages need it. Keeping it
 * out of the root layout leaves public pages (/ and /blog) Clerk-free.
 */
export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <ClerkProvider>{children}</ClerkProvider>;
}
