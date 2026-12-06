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
  highlight: "3.0",
  headline: "LynxDEV 3.0 is here",
  summary:
    "New: the complete DSA learning path — eighteen modules and fifty-nine deep-dive lessons with real theory, worked traces, invariants and verified sources, step-through animations, runnable code and build tasks. Plus everything from 2.5 — Developer Roadmaps, the SQL course, the system design path and the full course catalog. Everything stays free.",
  features: [
    {
      title: "Deep-Dive Lessons",
      description:
        "59 lessons written the hard way — scenario, mechanism and worked trace, invariant and termination, derived cost, failure modes, code, retrieval and a four-point recap. Every lesson clears a 650-word depth floor and cites verified sources.",
      icon: "BrainCircuit",
    },
    {
      title: "Step-Through Visuals",
      description:
        "Animated frames for arrays, trees, graphs, linked lists, stacks and queues, heaps, dynamic programming, tries and advanced topics — play the algorithm's state frame by frame alongside the code.",
      icon: "Workflow",
    },
    {
      title: "Build Tasks",
      description:
        "Six hands-on tasks judged by a hidden test runner — the learner's own code is what gets verified, not a reference answer.",
      icon: "Target",
    },
  ],
  fixesSummary: [
    "New: Deep-Dive Lessons — 59 DSA lessons with real theory, worked traces and verified sources",
    "New: Step-Through Visuals — animated frames across arrays, trees, graphs, linked lists, stacks/queues, heaps, DP, tries, advanced topics",
    "New: DSA Build Tasks — 6 hands-on tasks with a hidden test runner judging the learner's code",
  ],
};
