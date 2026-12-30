"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";

type AuthState = "unknown" | "signed-in" | "signed-out";

/**
 * Public header auth control without Clerk's browser script.
 *
 * Public routes (`/`, `/blog`) are Clerk-free so Lighthouse and anonymous
 * visitors do not pay for clerk.browser.js, the dev handshake, or third-party
 * Clerk cookies. We still want signed-in visitors to see the dashboard link
 * (and keep the old `/` → `/dashboard` redirect). One same-origin fetch to
 * `/api/auth-state` gives us that; it runs through clerkMiddleware as a
 * non-document request, which authenticates the session cookie without
 * triggering a handshake redirect.
 */
export default function HeaderAuthControls({
  redirectIfSignedIn = false,
}: {
  redirectIfSignedIn?: boolean;
}) {
  const router = useRouter();
  const [state, setState] = useState<AuthState>("unknown");

  useEffect(() => {
    const controller = new AbortController();

    fetch("/api/auth-state", {
      credentials: "same-origin",
      cache: "no-store",
      signal: controller.signal,
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { signedIn?: boolean } | null) => {
        if (data?.signedIn) {
          setState("signed-in");
          if (redirectIfSignedIn) router.replace("/dashboard");
        } else {
          setState("signed-out");
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) setState("signed-out");
      });

    return () => controller.abort();
  }, [redirectIfSignedIn, router]);

  if (state === "signed-in") {
    return (
      <Link href="/dashboard">
        <Button
          size="sm"
          className="rounded-lg bg-gradient-to-r from-cyan-500 to-fuchsia-500 text-white font-mono shadow-[0_0_16px_rgba(34,211,238,0.3)] hover:brightness-110 transition-all"
        >
          ./dashboard
        </Button>
      </Link>
    );
  }

  return (
    <Link href="/sign-in">
      <Button
        variant="ghost"
        size="sm"
        className="rounded-lg border border-cyan-400/30 bg-transparent font-mono text-cyan-100 hover:bg-cyan-400/10 hover:border-cyan-400/60 hover:text-white"
      >
        $ sign-in
      </Button>
    </Link>
  );
}
