import { APP_VERSION } from "@/lib/app-version";

export type WhatsNewFeature = {
  title: string;
  description: string;
  icon: string;
};

export type WhatsNewData = {
  version: string;
  /**
   * Version fragment highlighted in the headline. Optional — defaults to the
   * major.minor of `version`. Set it explicitly so the gradient stays correct
   * if the headline wording changes.
   */
  highlight?: string;
  headline: string;
  summary: string;
  features: WhatsNewFeature[];
  fixesSummary: string[];
};

export const WHATS_NEW: WhatsNewData = {
  version: APP_VERSION,
  highlight: "3.6",
  headline: "LynxDEV 3.6 is here",
  summary:
    "New: profile skill suggestions and a skill-aware AI Mentor. Build your skill profile from a curated catalog or add your own, then ask the mentor what to learn next — it reads your saved skills and goal, recommends from courses and roadmaps that actually exist on LynxDEV, and says so honestly when a stack isn't covered yet.",
  features: [
    {
      title: "Searchable Skill Catalog",
      description:
        "Pick from 74 curated skills across 9 categories — type to filter, add custom skills when yours isn't listed, and let alias matching prevent duplicates. Suggested skills are deterministic, so editing your profile needs no AI key.",
      icon: "Sparkles",
    },
    {
      title: "Skill-Aware AI Mentor",
      description:
        "The mentor reads your saved skills and the latest goal in your message to suggest what to learn next — 2 to 3 catalog skills you don't already have, tailored to where you want to go rather than a generic list.",
      icon: "BrainCircuit",
    },
    {
      title: "Grounded in Real LynxDEV Content",
      description:
        "Suggestions draw from a lightweight manifest of the 9 courses, 5 roadmaps and key routes that actually exist on the platform, so recommendations point to real lessons and paths instead of invented links.",
      icon: "Map",
    },
    {
      title: "Honest Outside Suggestions",
      description:
        "If your target stack isn't covered on LynxDEV yet, the mentor says so plainly and suggests a sensible next step outside the platform — it never makes up a course, module or URL.",
      icon: "ShieldCheck",
    },
  ],
  fixesSummary: [
    "Curated, alias-aware skill suggestions with a 50-skill profile cap and case-insensitive duplicate guard — deterministic, so no AI key is needed to edit your profile",
    "Skills stay in the existing users.skills JSON column, so there is no schema or migration change",
    "Mentor prompt now includes your skill areas, the skill catalog and a lightweight map of the courses, roadmaps and routes available on LynxDEV",
    "Recommendations are grounded in that map: the mentor suggests 2–3 skills you don't have yet and never invents a course, module or URL",
    "Custom skills remain supported alongside catalog suggestions",
  ],
};
