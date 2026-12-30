/**
 * Resolves a validated "Ask Lynx" context ref into the label, link and prompt
 * text the mentor uses. Server-side only — application code imports the guarded
 * re-export in `./mentor-context-data`, never this file directly.
 *
 * Why this file has no `import "server-only"` itself: the test runner
 * (`node --import tsx --test`) sets no `react-server` condition, so a module
 * that does `import "server-only"` throws at import time and could not be
 * tested. The cipher splits for the same reason (`lib/crypto/seal.ts` +
 * `lib/crypto/secrets.ts`). The guard still turns a Client Component import
 * into a build error via `mentor-context-data.ts`.
 *
 * The three content loaders are injectable so the lesson path can be exercised
 * without a database — `npm test` runs before `Build` in CI with no
 * `DATABASE_URL` (see `tests/roadmaps-platform.test.ts`). Production callers
 * omit the second argument and get the real data functions.
 */

import { getCourseById, getChaptersByCourseId } from "@/lib/course-data";
import { resolveWorkspaceProblem } from "@/lib/problem-data";
import { getModule, getLesson } from "@/config/dsa/registry";
import {
  truncateMentorContext,
  type MentorContextRef,
} from "@/lib/mentor-context";

export type ResolvedMentorContext = {
  label: string;
  href: string;
  text: string;
};

export type MentorContextDataDeps = {
  getCourseById: (id: number) => Promise<{ id: number; title: string } | null>;
  getChaptersByCourseId: (courseId: number) => Promise<
    readonly {
      id: number;
      title: string;
      content: { instructions: string };
    }[]
  >;
  resolveWorkspaceProblem: (key: string) => Promise<{
    key: string;
    title: string;
    difficulty: string;
    topics: readonly string[];
    statement: string;
  } | null>;
};

const defaultDeps: MentorContextDataDeps = {
  getCourseById,
  getChaptersByCourseId,
  resolveWorkspaceProblem,
};

/**
 * A resolved ref before the prose is assembled.
 *
 * `text` is a thunk so the label-only caller (the mentor page rendering the
 * chip) never joins 4 KB of lesson prose it will not display.
 */
type ContextEntry = {
  label: string;
  href: string;
  text: () => string;
};

/** In-house problems are keyed `db:<id>` but their page URL is `/problems/<id>`. */
function problemHref(key: string): string {
  return key.startsWith("db:")
    ? `/problems/${key.slice(3)}`
    : `/problems/${key}`;
}

function dsaHref(moduleSlug: string, lessonSlug: string): string {
  return `/dsa/${moduleSlug}/lesson/${lessonSlug}`;
}

/** The lesson shape read from the DSA registry — derived, not re-imported. */
type DsaLessonShape = NonNullable<ReturnType<typeof getLesson>>;

/**
 * Builds the context block from every prose-bearing section.
 *
 * `code` and `visual` are skipped on purpose: their starter/solution code would
 * spend the 4,000-character budget on the answer the learner is meant to write.
 */
function dsaLessonText(
  title: string,
  sections: DsaLessonShape["sections"],
): string {
  const parts: string[] = [`Lesson: ${title}`];

  for (const section of sections) {
    switch (section.kind) {
      case "scenario":
      case "concept":
        parts.push(`${section.title}\n${section.body}`);
        break;
      case "compare":
        parts.push(section.body);
        break;
      case "recap":
        if (section.points.length > 0) {
          parts.push(
            `Recap:\n${section.points.map((p) => `- ${p}`).join("\n")}`,
          );
        }
        break;
      default:
        break;
    }
  }

  return parts.join("\n\n");
}

async function resolveEntry(
  ref: MentorContextRef,
  deps: MentorContextDataDeps,
): Promise<ContextEntry | null> {
  switch (ref.kind) {
    case "lesson": {
      const course = await deps.getCourseById(ref.courseId);
      if (!course) return null;

      const chapters = await deps.getChaptersByCourseId(ref.courseId);
      const chapter = chapters.find((c) => c.id === ref.chapterId);
      if (!chapter) return null;

      return {
        label: `${course.title} — ${chapter.title}`,
        href: `/learn/${ref.courseId}/${ref.chapterId}`,
        text: () =>
          `Course: ${course.title}\nChapter: ${chapter.title}\n\n${chapter.content.instructions}`,
      };
    }

    case "problem": {
      // In-house keys are `db:<id>`, but the workspace loader takes the route
      // slug (`<id>`). Top-problem slugs are passed through unchanged.
      const lookupKey = ref.key.startsWith("db:") ? ref.key.slice(3) : ref.key;
      const problem = await deps.resolveWorkspaceProblem(lookupKey);
      if (!problem) return null;

      const topics =
        problem.topics.length > 0
          ? `\nTopics: ${problem.topics.join(", ")}`
          : "";

      return {
        label: problem.title,
        href: problemHref(problem.key),
        text: () =>
          `Problem: ${problem.title}\nDifficulty: ${problem.difficulty}${topics}\n\n${problem.statement}`,
      };
    }

    case "dsa": {
      const module = getModule(ref.moduleSlug);
      const lesson = getLesson(ref.moduleSlug, ref.lessonSlug);
      if (!module || !lesson) return null;

      return {
        label: `${module.title} — ${lesson.title}`,
        href: dsaHref(ref.moduleSlug, ref.lessonSlug),
        text: () => dsaLessonText(lesson.title, lesson.sections),
      };
    }
  }
}

/**
 * Resolves a ref into the label, link and capped context text.
 *
 * Returns `null` when the content no longer exists — a stale or tampered ref is
 * ignored by the caller rather than surfaced as an error (plan D5).
 */
export async function resolveMentorContext(
  ref: MentorContextRef,
  deps: MentorContextDataDeps = defaultDeps,
): Promise<ResolvedMentorContext | null> {
  const entry = await resolveEntry(ref, deps);
  if (!entry) return null;

  return {
    label: entry.label,
    href: entry.href,
    text: truncateMentorContext(entry.text()),
  };
}

/**
 * Label-and-link lookup for the mentor page chip — skips prose assembly.
 */
export async function resolveMentorContextLabel(
  ref: MentorContextRef,
  deps: MentorContextDataDeps = defaultDeps,
): Promise<{ label: string; href: string } | null> {
  const entry = await resolveEntry(ref, deps);
  if (!entry) return null;
  return { label: entry.label, href: entry.href };
}
