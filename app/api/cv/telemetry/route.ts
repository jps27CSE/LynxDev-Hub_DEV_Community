import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@clerk/nextjs/server";
import {
  badJson,
  rateLimited,
  unauthorized,
  validationError,
} from "@/lib/api-error";
import { createLogger } from "@/lib/logger";
import { createMemoryRateLimiter } from "@/lib/memory-rate-limit";
import { getRateLimitConfig } from "@/config/rate-limits";
import { withRequestLog } from "@/lib/request-log";
import { isAllowedCvFailure } from "@/lib/cv/telemetry";

const log = createLogger("api/cv/telemetry");

const ROUTE_PATH = "/api/cv/telemetry";

/**
 * Per-instance limit, not the shared TiDB counter.
 *
 * The same trade as `/api/dsa/progress` and `/api/system-design/state`, for a
 * stronger reason: this route exists to report that the database is not
 * involved. Spending two TiDB statements to guard a log line would make the
 * diagnostic cost more than the failures it reports. A per-instance counter is
 * enough to stop a broken client looping.
 */
const limiter = createMemoryRateLimiter(getRateLimitConfig(ROUTE_PATH, "POST"));

/**
 * `superRefine` rather than two enums: the table in `lib/cv/telemetry` is the
 * single definition of which event goes with which reason, and a flat enum
 * would accept nonsense pairs like `cv.render` + `recovered`.
 */
const BodySchema = z
  .object({
    event: z.string().max(32),
    reason: z.string().max(32),
  })
  .strict()
  .superRefine((value, ctx) => {
    if (!isAllowedCvFailure(value.event, value.reason)) {
      ctx.addIssue({
        code: "custom",
        message: "unknown failure event/reason pair",
      });
    }
  });

/**
 * Receive one CV builder failure and log it.
 *
 * The body is a closed set of event/reason pairs — no field values, no file
 * names, no user id. The signed-in user is authenticated because an
 * unauthenticated log-writing endpoint is a free way to fill the drain, but the
 * id itself is not recorded: counts are the point, and a Clerk id is an
 * identifier this log does not need.
 */
export async function POST(request: NextRequest) {
  return withRequestLog("POST /api/cv/telemetry", async () => {
    const { userId } = await auth();
    if (!userId) return unauthorized();

    const decision = limiter(userId);
    if (!decision.allowed) {
      return rateLimited(
        Math.ceil((decision.resetMs - Date.now()) / 1000),
        decision.limit,
        decision.remaining,
        decision.resetMs,
      );
    }

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return badJson();
    }

    const parsed = BodySchema.safeParse(body);
    if (!parsed.success) return validationError(parsed.error);

    log.warn("cv.failure", {
      event: parsed.data.event,
      reason: parsed.data.reason,
    });

    return new NextResponse(null, { status: 204 });
  });
}
