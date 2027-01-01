/**
 * Curated skill catalog and suggestion rules.
 *
 * Keep this file dependency-free. It is imported by the profile skill
 * combobox (`"use client"`) as well as server-side mentor prompt code; adding
 * an import that reaches `config/db` would drag mysql2 and Node builtins into
 * the browser bundle and fail the build on `Can't resolve 'net'`.
 */

export const MAX_PROFILE_SKILLS = 50;

export type SkillCategoryId =
  | "languages"
  | "frontend"
  | "backend"
  | "data"
  | "ai"
  | "devops"
  | "testing"
  | "stacks"
  | "fundamentals";

export type SkillCategory = { id: SkillCategoryId; label: string };

export type SkillSuggestion = {
  name: string;
  category: SkillCategoryId;
  aliases?: readonly string[];
  featured?: boolean;
};

export const SKILL_CATEGORIES: readonly SkillCategory[] = [
  { id: "languages", label: "Languages" },
  { id: "frontend", label: "Frontend" },
  { id: "backend", label: "Backend" },
  { id: "data", label: "Databases & Data" },
  { id: "ai", label: "AI & ML" },
  { id: "devops", label: "DevOps & Cloud" },
  { id: "testing", label: "Testing" },
  { id: "stacks", label: "Modern Stacks" },
  { id: "fundamentals", label: "CS Fundamentals" },
];

/**
 * Featured entries come first, in the order the empty-query suggestion list
 * expects. Everything after them follows `SKILL_CATEGORIES` order, with
 * entries in the order they were seeded within each category.
 */
export const SKILL_CATALOG: readonly SkillSuggestion[] = [
  // Featured
  {
    name: "React",
    category: "frontend",
    aliases: ["React.js", "ReactJS"],
    featured: true,
  },
  {
    name: "Next.js",
    category: "frontend",
    aliases: ["NextJS"],
    featured: true,
  },
  {
    name: "TypeScript",
    category: "languages",
    aliases: ["TS"],
    featured: true,
  },
  {
    name: "Node.js",
    category: "backend",
    aliases: ["Node", "NodeJS"],
    featured: true,
  },
  { name: "Python", category: "languages", featured: true },
  {
    name: "PostgreSQL",
    category: "data",
    aliases: ["Postgres"],
    featured: true,
  },
  { name: "Docker", category: "devops", featured: true },
  {
    name: "AWS",
    category: "devops",
    aliases: ["Amazon Web Services"],
    featured: true,
  },

  // Languages
  { name: "JavaScript", category: "languages", aliases: ["JS"] },
  { name: "Java", category: "languages" },
  { name: "C#", category: "languages" },
  { name: "C++", category: "languages" },
  { name: "Go", category: "languages" },
  { name: "Rust", category: "languages" },
  { name: "SQL", category: "languages" },
  { name: "Bash", category: "languages" },

  // Frontend
  { name: "HTML", category: "frontend" },
  { name: "CSS", category: "frontend" },
  { name: "Vue.js", category: "frontend", aliases: ["Vue"] },
  { name: "Angular", category: "frontend" },
  { name: "SvelteKit", category: "frontend" },
  {
    name: "Tailwind CSS",
    category: "frontend",
    aliases: ["Tailwind", "TailwindCSS"],
  },
  { name: "React Native", category: "frontend" },
  { name: "Redux Toolkit", category: "frontend" },

  // Backend
  { name: "Express", category: "backend", aliases: ["Express.js"] },
  { name: "NestJS", category: "backend", aliases: ["Nest.js"] },
  { name: "FastAPI", category: "backend" },
  { name: "Django", category: "backend" },
  { name: "Spring Boot", category: "backend", aliases: ["Spring"] },
  { name: "ASP.NET Core", category: "backend", aliases: ["ASP.NET"] },
  { name: "GraphQL", category: "backend" },
  { name: "REST APIs", category: "backend", aliases: ["REST"] },
  { name: "tRPC", category: "backend" },

  // Databases & Data
  { name: "MySQL", category: "data" },
  { name: "MongoDB", category: "data", aliases: ["Mongo"] },
  { name: "Redis", category: "data" },
  { name: "Prisma", category: "data" },
  { name: "Drizzle ORM", category: "data" },
  { name: "Elasticsearch", category: "data" },
  { name: "Kafka", category: "data" },

  // AI & ML
  { name: "Machine Learning", category: "ai", aliases: ["ML"] },
  { name: "PyTorch", category: "ai" },
  { name: "TensorFlow", category: "ai" },
  { name: "LangChain", category: "ai" },
  { name: "RAG", category: "ai" },
  { name: "Vector Databases", category: "ai" },
  { name: "Prompt Engineering", category: "ai" },
  { name: "MLOps", category: "ai" },

  // DevOps & Cloud
  { name: "Kubernetes", category: "devops", aliases: ["K8s"] },
  { name: "Azure", category: "devops" },
  { name: "Google Cloud", category: "devops", aliases: ["GCP"] },
  { name: "CI/CD", category: "devops", aliases: ["CICD"] },
  { name: "GitHub Actions", category: "devops" },
  { name: "Terraform", category: "devops" },
  { name: "Linux", category: "devops" },
  { name: "Nginx", category: "devops" },

  // Testing
  { name: "Jest", category: "testing" },
  { name: "Vitest", category: "testing" },
  { name: "Playwright", category: "testing" },
  { name: "Cypress", category: "testing" },
  { name: "Testing Library", category: "testing" },

  // Modern Stacks
  { name: "MERN Stack", category: "stacks" },
  { name: "MEAN Stack", category: "stacks" },
  { name: "T3 Stack", category: "stacks" },
  { name: "Full-Stack TypeScript", category: "stacks" },
  { name: "Serverless", category: "stacks" },
  { name: "Microservices", category: "stacks" },
  { name: "Monorepo (Turborepo)", category: "stacks" },
  { name: "Edge Functions", category: "stacks" },

  // CS Fundamentals
  {
    name: "Data Structures & Algorithms",
    category: "fundamentals",
    aliases: ["DSA", "Data Structures"],
  },
  { name: "System Design", category: "fundamentals" },
  { name: "Operating Systems", category: "fundamentals" },
  { name: "Computer Networks", category: "fundamentals" },
  { name: "Database Design", category: "fundamentals" },
];

const CATALOG_INDEX = new Map<SkillSuggestion, number>(
  SKILL_CATALOG.map((skill, index) => [skill, index]),
);

export function normalizeSkillQuery(raw: string): string {
  return raw.trim().toLowerCase().replace(/\s+/g, " ");
}

export function isSameSkill(a: string, b: string): boolean {
  return normalizeSkillQuery(a) === normalizeSkillQuery(b);
}

export function isSkillSelected(
  skill: SkillSuggestion,
  selected: readonly string[],
): boolean {
  const skillNames = [skill.name, ...(skill.aliases ?? [])];
  return selected.some((value) =>
    skillNames.some((name) => isSameSkill(value, name)),
  );
}

function compareSuggestionOrder(
  a: SkillSuggestion,
  b: SkillSuggestion,
): number {
  const featuredDiff = Number(!a.featured) - Number(!b.featured);
  if (featuredDiff !== 0) return featuredDiff;
  return (CATALOG_INDEX.get(a) ?? 0) - (CATALOG_INDEX.get(b) ?? 0);
}

function matchRank(skill: SkillSuggestion, query: string): number {
  const name = normalizeSkillQuery(skill.name);
  const aliases = (skill.aliases ?? []).map(normalizeSkillQuery);

  if (name.startsWith(query)) return 0;
  if (aliases.some((alias) => alias.startsWith(query))) return 1;
  if (name.includes(query)) return 2;
  if (aliases.some((alias) => alias.includes(query))) return 3;
  return -1;
}

export function suggestSkills(
  query: string,
  selected: readonly string[],
  limit = 8,
): SkillSuggestion[] {
  if (limit <= 0) return [];

  const remaining = SKILL_CATALOG.filter(
    (skill) => !isSkillSelected(skill, selected),
  );
  const normalizedQuery = normalizeSkillQuery(query);

  if (normalizedQuery === "") {
    return remaining.slice().sort(compareSuggestionOrder).slice(0, limit);
  }

  return remaining
    .map((skill) => ({ skill, rank: matchRank(skill, normalizedQuery) }))
    .filter((entry) => entry.rank >= 0)
    .sort((a, b) => a.rank - b.rank || compareSuggestionOrder(a.skill, b.skill))
    .slice(0, limit)
    .map((entry) => entry.skill);
}

export function summarizeSkillCategories(
  skills: readonly string[],
): SkillCategory[] {
  const normalizedSelected = new Set(skills.map(normalizeSkillQuery));
  const matched = new Set<SkillCategoryId>();

  for (const skill of SKILL_CATALOG) {
    const names = [skill.name, ...(skill.aliases ?? [])];
    if (
      names.some((name) => normalizedSelected.has(normalizeSkillQuery(name)))
    ) {
      matched.add(skill.category);
    }
  }

  return SKILL_CATEGORIES.filter((category) => matched.has(category.id));
}
