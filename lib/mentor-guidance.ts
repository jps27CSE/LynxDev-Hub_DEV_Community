/**
 * Learning manifest for the AI mentor prompt.
 *
 * Kept dependency-light on purpose: this module may only import `@/config/skills`
 * (zero imports, client-safe). It must never reach `config/courses/*`,
 * `config/roadmaps/*`, `config/db`, or React — the mentor prompt runs in the
 * route handler and these lists are frozen prompt text, not live data.
 *
 * Drift between these lists and the real courses/roadmaps/routes is guarded by
 * `tests/mentor-guidance.test.ts`. Update both together.
 */
import {
  SKILL_CATALOG,
  SKILL_CATEGORIES,
  type SkillCategory,
} from "@/config/skills";

export type MentorTrack = { title: string; slug?: string };
export type MentorPlatformArea = { label: string; href: string };

export const MENTOR_COURSE_TRACKS: readonly MentorTrack[] = [
  { title: "Learn HTML — Build Websites From Scratch" },
  { title: "CSS Essentials — Style the Web" },
  { title: "JavaScript Fundamentals — Code It Yourself" },
  { title: "TypeScript — Type-Safe JavaScript" },
  { title: "React — Build Interactive UIs" },
  { title: "Node.js & Express — Backend from Scratch" },
  { title: "Learn SQL — Query Databases From Scratch" },
  { title: "Git & GitHub — Version Control from Scratch" },
  { title: "Linux Commands — The Terminal from Scratch" },
];

export const MENTOR_ROADMAP_TRACKS: readonly MentorTrack[] = [
  { title: "Frontend Developer", slug: "frontend" },
  { title: "Backend Developer", slug: "backend" },
  { title: "Full Stack Developer", slug: "full-stack" },
  { title: "AI Engineer", slug: "ai-engineer" },
  { title: "System Design", slug: "system-design" },
];

export const MENTOR_PLATFORM_AREAS: readonly MentorPlatformArea[] = [
  { label: "DSA", href: "/dsa" },
  { label: "System Design", href: "/system-design" },
  { label: "Interview Prep", href: "/interview" },
  { label: "Coding Problems", href: "/problems" },
  { label: "CV Builder", href: "/cv-builder" },
];

function buildCategoryLine(category: SkillCategory): string {
  const names = SKILL_CATALOG.filter(
    (skill) => skill.category === category.id,
  ).map((skill) => skill.name);
  return `${category.label}: ${names.join(", ")}`;
}

export function buildSkillCatalogSection(): string {
  return SKILL_CATEGORIES.map(buildCategoryLine).join("\n");
}

export function buildLearningSection(): string {
  const courses = MENTOR_COURSE_TRACKS.map((track) => track.title).join("; ");
  const roadmaps = MENTOR_ROADMAP_TRACKS.map(
    (track) => `${track.title} (/roadmaps/${track.slug})`,
  ).join("; ");
  const areas = MENTOR_PLATFORM_AREAS.map(
    (area) => `${area.label} (${area.href})`,
  ).join("; ");

  return [
    `- Courses: ${courses}`,
    `- Roadmaps: ${roadmaps}`,
    `- Also available: ${areas}`,
  ].join("\n");
}
