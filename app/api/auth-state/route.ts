import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { withRequestLog } from "@/lib/request-log";

/**
 * Minimal signed-in flag for the Clerk-free public header.
 *
 * Deliberately returns a boolean rather than user data: public routes only
 * need to decide between "$ sign-in" and "./dashboard". The response is
 * `private, no-store` because it is session-specific.
 */
export async function GET() {
  return withRequestLog("GET /api/auth-state", async () => {
    const { userId } = await auth();
    return NextResponse.json(
      { signedIn: Boolean(userId) },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  });
}
