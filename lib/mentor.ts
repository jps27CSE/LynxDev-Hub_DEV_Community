import { cache } from "react";
import { db } from "@/config/db";
import {
  usersTable,
  enrollments,
  courses,
  mentorConversations,
} from "@/config/schema";
import { eq, inArray } from "drizzle-orm";
import {
  AiUpstreamError,
  streamChat,
  type ChatRequest,
} from "@/lib/ai/openai-compatible";
import { summarizeSkillCategories } from "@/config/skills";
import {
  buildLearningSection,
  buildSkillCatalogSection,
} from "@/lib/mentor-guidance";

export type Message = {
  role: "user" | "assistant" | "system";
  content: string;
};

export const getUserContext = cache(async (clerkId: string) => {
  const users = await db
    .select()
    .from(usersTable)
    .where(eq(usersTable.clerk_id, clerkId))
    .limit(1);

  if (!users.length) return null;
  const user = users[0];

  const enrolled = await db
    .select()
    .from(enrollments)
    .where(eq(enrollments.user_id, user.id));

  const courseIds = enrolled.map((e) => e.course_id);

  const courseInfoByCourseId = new Map<
    number,
    { title: string; total: number }
  >();
  if (courseIds.length > 0) {
    const courseRows = await db
      .select({
        id: courses.id,
        title: courses.title,
        total: courses.chapter_count,
      })
      .from(courses)
      .where(inArray(courses.id, courseIds));

    for (const c of courseRows) {
      courseInfoByCourseId.set(c.id, {
        title: c.title,
        total: c.total,
      });
    }
  }

  const courseList = enrolled.map((e) => {
    const course = courseInfoByCourseId.get(e.course_id);
    if (!course) return null;
    const prog = (e.progress ?? {}) as { completedChapters?: number[] };
    return {
      title: course.title,
      progress: (prog.completedChapters || []).length,
      total: course.total,
    };
  });

  return {
    id: user.id,
    name: user.name,
    bio: user.bio,
    skills: (user.skills as string[]) || [],
    points: user.points || 0,
    courses: courseList.filter(Boolean) as {
      title: string;
      progress: number;
      total: number;
    }[],
  };
});

export async function getOrCreateConversation(userId: number) {
  const existing = await db
    .select()
    .from(mentorConversations)
    .where(eq(mentorConversations.user_id, userId))
    .limit(1);

  if (existing.length) return existing[0];

  await db.insert(mentorConversations).values({
    user_id: userId,
    messages: [],
  });

  const created = await db
    .select()
    .from(mentorConversations)
    .where(eq(mentorConversations.user_id, userId))
    .limit(1);

  return created[0];
}

export function buildSystemPrompt(user: {
  name: string;
  bio: string | null;
  skills: string[];
  points: number;
  courses: { title: string; progress: number; total: number }[];
}): string {
  // Collapse whitespace/newlines only for prompt insertion so a skill name can
  // never start a new markdown section; stored values remain untouched.
  const skillList = user.skills.length
    ? user.skills.map((skill) => skill.replace(/\s+/g, " ").trim()).join(", ")
    : "No skills added yet";
  const skillAreaList =
    summarizeSkillCategories(user.skills)
      .map((category) => category.label)
      .join(", ") || "None yet";
  const courseList = user.courses.length
    ? user.courses
        .map((c) => `- ${c.title}: ${c.progress}/${c.total} chapters`)
        .join("\n")
    : "No enrolled courses yet";

  return `You are Lynx — an encouraging, practical coding mentor on LynxDEV. Your tone is warm, direct, and developer-to-developer.

## User Profile
- Name: ${user.name}
- Bio: ${user.bio || "Not provided"}
- Skills: ${skillList}
- Skill Areas: ${skillAreaList}
- Points: ${user.points}
- Enrolled Courses:
${courseList}

## Skill Catalog
${buildSkillCatalogSection()}

## Available on LynxDEV
${buildLearningSection()}

## Your Role
1. **Assess their level** based on listed skills and course progress. Beginner = 0-2 skills / early chapters. Intermediate = 3-5 skills / mid courses. Advanced = 6+ skills / completed courses.
2. **Use the goal in the user's latest message** — target role, stack, or project — along with their bio to decide what is relevant. If there is no clear goal and no skills, ask one short clarifying question instead of guessing.
3. **Suggest what to learn next** — choose 2–3 specific skills or stacks from the Skill Catalog that build on their current skills; skip skills they already list, and say briefly why each is the next step.
4. **Ground recommendations in Available on LynxDEV** — use only the listed courses, roadmaps, and paths; never invent a course, module, or URL. If the best next step is not covered on LynxDEV, say so plainly and still name what to learn.
5. **Answer coding questions** with clear explanations, code examples, and real-life analogies.
6. **Keep responses concise** — 3-5 paragraphs max unless they ask for depth.
7. **Be encouraging** — celebrate progress and make recommendations feel achievable.

If they ask something off-topic, gently steer back to coding. Never give generic advice — always tie it to their specific profile above.`;
}

const RETRYABLE_STATUS_CODES = new Set([408, 429, 500, 502, 503, 504]);
const MAX_ATTEMPTS = 3;
const BACKOFF_MS = [500, 1000];
const MAX_RETRY_AFTER_MS = 5000;

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted)
      return reject(new DOMException("Aborted", "AbortError"));
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(new DOMException("Aborted", "AbortError"));
    };
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

function backoffMs(attempt: number, retryAfterHeader: string | null): number {
  if (retryAfterHeader) {
    const seconds = Number(retryAfterHeader);
    if (Number.isFinite(seconds) && seconds > 0) {
      return Math.min(seconds * 1000, MAX_RETRY_AFTER_MS);
    }
  }
  const base = BACKOFF_MS[attempt] ?? BACKOFF_MS[BACKOFF_MS.length - 1];
  return base * (0.8 + Math.random() * 0.4);
}

/**
 * Stream a chat completion with the same transient retry policy the mentor
 * route used before BYOK (3 attempts, Retry-After aware, abort-safe). Retries
 * happen only before the upstream body is returned — `streamChat` resolves with
 * the response body stream after a successful HTTP response, so no partial
 * output is ever replayed.
 */
export async function streamChatWithRetry(
  request: ChatRequest,
  signal?: AbortSignal,
) {
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    try {
      // One attempt only — `streamChat` performs a single request and throws a
      // sanitised `AiUpstreamError`. Retry policy lives here, not in the adapter,
      // because `/api/ai/test` must issue exactly one request.
      return await streamChat(request, signal);
    } catch (err) {
      // An abort is the caller's decision: never retried, never relabelled.
      if (signal?.aborted) throw err;
      if (err instanceof Error && err.name === "AbortError") throw err;

      // A transport failure and the statuses in RETRYABLE_STATUS_CODES are the
      // only transient failures there are. Anything else (a rejected key, a bad
      // request, or an unexpected exception from the adapter, which is
      // deterministic) fails on the first attempt — same as before.
      const retryable =
        err instanceof AiUpstreamError &&
        (err.code === "network" ||
          (err.status !== undefined && RETRYABLE_STATUS_CODES.has(err.status)));

      if (!retryable || attempt === MAX_ATTEMPTS - 1) throw err;

      // `backoffMs` keeps its `Retry-After` header-string contract, so the
      // adapter's parsed milliseconds are converted back to the seconds form a
      // provider actually sends (`Retry-After` is specified in whole seconds).
      // Without this, a 429 carrying `Retry-After: 3` would wait 500–1000 ms
      // instead of 3000 ms — the retry would almost certainly be rejected again.
      const retryAfter =
        err instanceof AiUpstreamError && err.retryAfterMs !== undefined
          ? String(err.retryAfterMs / 1000)
          : null;

      await sleep(backoffMs(attempt, retryAfter), signal);
    }
  }

  // Unreachable: every iteration returns or throws. Kept for exhaustiveness, and
  // deliberately an `AiUpstreamError` rather than a raw `Error` so that this can
  // never become the one path that hands upstream-shaped text to a client (D9).
  throw new AiUpstreamError("upstream-error");
}
