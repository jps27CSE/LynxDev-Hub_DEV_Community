import {
  BookOpen,
  BrainCircuit,
  Braces,
  Code2,
  Compass,
  Database,
  FileDown,
  Gauge,
  KeyRound,
  ListChecks,
  Map as MapIcon,
  MessageSquareText,
  Network,
  Play,
  Route,
  ShieldCheck,
  Star,
  Tags,
  Target,
  type LucideIcon,
} from "lucide-react";

import FeatureSpotlight, {
  type SpotlightPoint,
} from "@/app/_components/FeatureSpotlight";

/* -------------------------------------------------------------------------- */
/* Shared chrome                                                               */
/* -------------------------------------------------------------------------- */

type MockFrameProps = {
  label: string;
  right: string;
  rightClass: string;
  children: React.ReactNode;
};

/** The window every feature mock sits in — same surface, different contents. */
function MockFrame({ label, right, rightClass, children }: MockFrameProps) {
  return (
    <div aria-hidden className="select-none">
      <div className="neon-border rounded-xl shadow-[0_0_60px_rgba(34,211,238,0.10)]">
        <div className="rounded-[calc(0.75rem-1px)] bg-[#0a0c12] p-4">
          <div className="mb-3 flex items-center justify-between gap-3 font-mono text-[10px]">
            <span className="truncate text-muted-foreground">{label}</span>
            <span className={`shrink-0 ${rightClass}`}>{right}</span>
          </div>
          {children}
        </div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* AI Mentor                                                                   */
/* -------------------------------------------------------------------------- */

function MentorMock() {
  return (
    <MockFrame
      label="~/mentor — ask lynx"
      right="streaming"
      rightClass="text-fuchsia-400"
    >
      <div className="rounded-lg border border-white/[0.06] bg-white/[0.02] p-3">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 rounded border border-cyan-400/25 bg-cyan-400/[0.06] px-1.5 py-0.5 font-mono text-[9.5px] text-cyan-300">
            <BookOpen className="h-3 w-3" />
            Chapter 5 · React Patterns
          </span>
          <span className="font-mono text-[9px] text-slate-600">context</span>
        </div>
        <p className="mt-2.5 text-[12px] leading-snug text-slate-200">
          Walk me through this chapter.
        </p>
      </div>
      <div className="mt-2 rounded-lg border border-white/[0.06] bg-black/30 p-3">
        <p className="font-mono text-[9.5px] text-fuchsia-300">lynx</p>
        <p className="mt-1.5 font-mono text-[10px] leading-relaxed text-slate-400">
          This chapter is about composition. Start with the props boundary, then
          compare it with inheritance...
        </p>
        <p className="mt-2 font-mono text-[9px] text-slate-600">
          streaming · your key · server-resolved context
        </p>
      </div>
      <p className="mt-3 font-mono text-[10px] text-slate-500">
        <span className="text-lime-400">✔</span> 6 providers · 1 click from any
        lesson
      </p>
    </MockFrame>
  );
}

/* -------------------------------------------------------------------------- */
/* Courses                                                                     */
/* -------------------------------------------------------------------------- */

const COURSE_ROWS = [
  {
    name: "React Patterns",
    meta: "5 / 14 chapters",
    progress: 36,
    icon: Braces,
    accent: "text-cyan-400",
    glow: "bg-cyan-400/10",
  },
  {
    name: "TypeScript in Depth",
    meta: "8 / 10 chapters",
    progress: 80,
    icon: Code2,
    accent: "text-blue-400",
    glow: "bg-blue-400/10",
  },
  {
    name: "SQL & Databases",
    meta: "11 / 12 chapters",
    progress: 92,
    icon: Database,
    accent: "text-amber-400",
    glow: "bg-amber-400/10",
  },
] as const;

function CoursesMock() {
  return (
    <MockFrame label="~/courses" right="9 tracks" rightClass="text-cyan-400">
      <ul className="space-y-2">
        {COURSE_ROWS.map((course) => {
          const Icon = course.icon;
          return (
            <li
              key={course.name}
              className="rounded-lg border border-white/[0.06] bg-white/[0.02] px-3 py-2.5"
            >
              <div className="flex items-center justify-between gap-3">
                <div className="flex min-w-0 items-center gap-2.5">
                  <span
                    className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md ${course.glow}`}
                  >
                    <Icon className={`h-3.5 w-3.5 ${course.accent}`} />
                  </span>
                  <span className="truncate text-xs font-medium text-slate-200">
                    {course.name}
                  </span>
                </div>
                <span className="shrink-0 font-mono text-[10px] text-slate-500">
                  {course.meta}
                </span>
              </div>
              <div className="mt-2 h-1 w-full overflow-hidden rounded-full bg-white/[0.06]">
                <div
                  className="h-full rounded-full bg-cyan-400/70"
                  style={{ width: `${course.progress}%` }}
                />
              </div>
            </li>
          );
        })}
      </ul>
      <p className="mt-3 font-mono text-[10px] text-slate-500">
        <span className="text-lime-400">✔</span> chapter 5 passes → 40 pts
      </p>
    </MockFrame>
  );
}

/* -------------------------------------------------------------------------- */
/* Code editor                                                                 */
/* -------------------------------------------------------------------------- */

function EditorMock() {
  return (
    <MockFrame
      label="~/editor — pipeline.js"
      right="javascript"
      rightClass="text-blue-400"
    >
      <pre className="overflow-x-auto font-mono text-[11.5px] leading-relaxed text-slate-300">
        <code>
          <span className="text-fuchsia-400">const</span> rates = [{" "}
          <span className="text-amber-300">120</span>,{" "}
          <span className="text-amber-300">80</span>,{" "}
          <span className="text-amber-300">210</span> ];{"\n"}
          <span className="text-fuchsia-400">const</span> total = rates.
          <span className="text-cyan-300">reduce</span>((a, b) =&gt; a + b, 0);
          {"\n"}
          <span className="text-slate-500">{"// total → 410"}</span>
        </code>
      </pre>
      <div className="mt-3 rounded-md border border-white/[0.06] bg-black/40 px-3 py-2">
        <p className="font-mono text-[10px] text-lime-400">▶ output</p>
        <p className="mt-0.5 font-mono text-[11px] text-slate-300">410</p>
        <p className="mt-1 font-mono text-[9.5px] text-slate-600">
          blob worker · 2 ms · no DOM, no cookies
        </p>
      </div>
    </MockFrame>
  );
}

/* -------------------------------------------------------------------------- */
/* DSA                                                                         */
/* -------------------------------------------------------------------------- */

const SEARCH_VALUES = [3, 8, 12, 17, 23, 31];

function DsaMock() {
  return (
    <MockFrame
      label="binary search — target 17"
      right="frame 3 / 7"
      rightClass="text-amber-400"
    >
      <div className="flex items-end justify-between gap-1">
        {SEARCH_VALUES.map((value, index) => {
          const found = value === 17;
          const inRange = index >= 3 && index <= 4;
          return (
            <div
              key={value}
              className={`flex h-9 flex-1 items-center justify-center rounded border font-mono text-[11px] ${
                found
                  ? "border-lime-400/60 bg-lime-400/15 text-lime-200"
                  : inRange
                    ? "border-amber-400/40 bg-amber-400/[0.07] text-amber-200"
                    : "border-white/[0.08] bg-white/[0.02] text-slate-500"
              }`}
            >
              {value}
            </div>
          );
        })}
      </div>
      <div className="mt-2 flex items-center justify-between font-mono text-[9.5px] text-slate-600">
        <span>index 0 → 5</span>
        <span className="text-lime-300">found at 3</span>
      </div>
      <p className="mt-3 font-mono text-[10px] text-slate-500">
        <span className="text-amber-300">3</span> comparisons of 6 · O(log n)
      </p>
    </MockFrame>
  );
}

/* -------------------------------------------------------------------------- */
/* Interview                                                                   */
/* -------------------------------------------------------------------------- */

function InterviewMock() {
  return (
    <MockFrame
      label="frontend-engineer"
      right="38 chapters"
      rightClass="text-lime-400"
    >
      <div className="rounded-lg border border-white/[0.06] bg-white/[0.02] p-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {["react", "next.js", "performance"].map((tag) => (
            <span
              key={tag}
              className="rounded border border-lime-400/25 bg-lime-400/[0.06] px-1.5 py-0.5 font-mono text-[9.5px] text-lime-300"
            >
              {tag}
            </span>
          ))}
          <span className="ml-auto rounded bg-cyan-400/10 px-1.5 py-0.5 font-mono text-[9px] text-cyan-300">
            top 50
          </span>
        </div>
        <p className="mt-2.5 text-[12.5px] font-medium leading-snug text-slate-200">
          What happens between typing a URL and the first paint?
        </p>
        <p className="mt-1.5 font-mono text-[10px] leading-relaxed text-slate-600">
          DNS → TCP → TLS → request → render → parse → layout
        </p>
      </div>
      <ul className="mt-3 space-y-1.5 font-mono text-[10px] text-slate-500">
        <li>
          <span className="text-lime-400">✔</span> answered · starred
        </li>
        <li>
          <span className="text-cyan-400">↻</span> custom set · 24 questions
        </li>
      </ul>
    </MockFrame>
  );
}

/* -------------------------------------------------------------------------- */
/* System design                                                               */
/* -------------------------------------------------------------------------- */

function SdNode({ children }: { children: React.ReactNode }) {
  return (
    <div className="rounded-md border border-white/[0.08] bg-white/[0.03] px-2 py-1.5 text-center font-mono text-[10px] text-slate-300">
      {children}
    </div>
  );
}

function SdArrow() {
  return (
    <div className="flex justify-center font-mono text-[9px] leading-none text-slate-700">
      ↓
    </div>
  );
}

function SystemDesignMock() {
  return (
    <MockFrame
      label="graph — playback api"
      right="4,000 r/s"
      rightClass="text-violet-400"
    >
      <div className="space-y-1">
        <SdNode>client</SdNode>
        <SdArrow />
        <SdNode>load balancer</SdNode>
        <SdArrow />
        <div className="grid grid-cols-4 gap-1">
          {[1, 2, 3, 4].map((n) => (
            <SdNode key={n}>app-{n}</SdNode>
          ))}
        </div>
        <SdArrow />
        <SdNode>cache</SdNode>
        <SdArrow />
        <SdNode>database</SdNode>
      </div>
      <p className="mt-3 font-mono text-[10px] text-slate-500">
        <span className="text-lime-400">0%</span> errors · p95{" "}
        <span className="text-cyan-300">4.0 ms</span> · app 50%
      </p>
    </MockFrame>
  );
}

/* -------------------------------------------------------------------------- */
/* Roadmaps                                                                    */
/* -------------------------------------------------------------------------- */

const ROADMAP_NODES = [
  { label: "HTML", state: "done" },
  { label: "CSS", state: "done" },
  { label: "JS", state: "done" },
  { label: "React", state: "active" },
  { label: "Next.js", state: "todo" },
] as const;

function RoadmapsMock() {
  return (
    <MockFrame
      label="roadmap — frontend"
      right="12 / 96 topics"
      rightClass="text-sky-400"
    >
      <ol className="flex flex-wrap items-center gap-1.5">
        {ROADMAP_NODES.map((node, index) => (
          <li key={node.label} className="flex items-center gap-1.5">
            <span
              className={`rounded border px-1.5 py-0.5 font-mono text-[10px] ${
                node.state === "done"
                  ? "border-lime-400/30 bg-lime-400/[0.08] text-lime-300"
                  : node.state === "active"
                    ? "border-sky-400/50 bg-sky-400/[0.10] text-sky-200"
                    : "border-white/[0.08] bg-white/[0.02] text-slate-500"
              }`}
            >
              {node.state === "done"
                ? "✔ "
                : node.state === "active"
                  ? "▶ "
                  : ""}
              {node.label}
            </span>
            {index < ROADMAP_NODES.length - 1 ? (
              <span className="font-mono text-[9px] text-slate-700">→</span>
            ) : null}
          </li>
        ))}
      </ol>
      <div className="mt-3 h-1 w-full overflow-hidden rounded-full bg-white/[0.06]">
        <div className="h-full w-[38%] rounded-full bg-sky-400/70" />
      </div>
      <p className="mt-2 font-mono text-[10px] text-slate-500">
        479 curated resources · links into our own lessons
      </p>
    </MockFrame>
  );
}

/* -------------------------------------------------------------------------- */
/* Rows                                                                        */
/* -------------------------------------------------------------------------- */

type Row = {
  id: string;
  kicker: string;
  badge?: string;
  title: string;
  highlight: string;
  description: string;
  points: SpotlightPoint[];
  cta: { label: string; href: string };
  primaryCta?: boolean;
  footnote: React.ReactNode;
  visual: React.ReactNode;
  reverse?: boolean;
  tinted?: boolean;
};

const rows: Row[] = [
  {
    id: "mentor",
    kicker: "ai-mentor",
    badge: "new in v3.5",
    title: "A mentor that knows the page you're reading.",
    highlight: "knows the page",
    description:
      "Bring your own AI provider key and ask Lynx for help without leaving the lesson. One click from a chapter, a DSA problem or a DSA lesson opens the mentor with a question already typed and the context attached.",
    points: [
      {
        title: "Bring your own key",
        description:
          "Connect Mistral, OpenAI, Groq, DeepSeek, OpenRouter or Together AI. Keys are encrypted at rest and never shown back to the browser.",
        icon: KeyRound,
        accent: "text-amber-400",
        glow: "bg-amber-400/10",
      },
      {
        title: "Ask Lynx in context",
        description:
          "A button on chapters, problems and DSA lessons pre-fills the question and attaches a context chip that follows every follow-up turn.",
        icon: MessageSquareText,
        accent: "text-fuchsia-400",
        glow: "bg-fuchsia-400/10",
      },
      {
        title: "Server-resolved context",
        description:
          "The browser sends only a short content ref. The server resolves the label and context text, so a tampered query string cannot alter the attached context. A prompt query only pre-fills the question and is never auto-sent.",
        icon: ShieldCheck,
        accent: "text-emerald-400",
        glow: "bg-emerald-400/10",
      },
    ],
    cta: { label: "Open AI Mentor", href: "/mentor" },
    primaryCta: true,
    footnote: "6 providers · in-context entry · streaming chat",
    visual: <MentorMock />,
  },
  {
    id: "courses",
    kicker: "courses",
    title: "Learn by shipping, not by watching.",
    highlight: "by shipping",
    description:
      "Nine tracks and 115 chapters, each one ending in an exercise you run in the browser rather than a video you forget.",
    points: [
      {
        title: "Chapter-level exercises",
        description:
          "Every chapter ships starter code, a solution and a points reward — the work is the lesson.",
        icon: Code2,
        accent: "text-cyan-400",
        glow: "bg-cyan-400/10",
      },
      {
        title: "Progress you can see",
        description:
          "Stars, points and badges per course. The dashboard shows what you finished and what is next.",
        icon: Star,
        accent: "text-amber-400",
        glow: "bg-amber-400/10",
      },
      {
        title: "Built for reading and doing",
        description:
          "Prose you can select, code you can copy, and a preview frame sandboxed away from the page.",
        icon: BookOpen,
        accent: "text-sky-400",
        glow: "bg-sky-400/10",
      },
    ],
    cta: { label: "Browse courses", href: "/courses" },
    footnote: "9 tracks · 115 chapters · points & badges",
    visual: <CoursesMock />,
    reverse: true,
  },
  {
    id: "editor",
    kicker: "editor",
    title: "A real workspace, not a scratchpad.",
    highlight: "real workspace",
    description:
      "Write and run JavaScript or TypeScript in the browser, keep the file, and load it back later on any machine.",
    points: [
      {
        title: "Sandboxed by design",
        description:
          "Code runs in a blob worker with no DOM and no cookies — a bug in your snippet cannot reach your session.",
        icon: ShieldCheck,
        accent: "text-blue-400",
        glow: "bg-blue-400/10",
      },
      {
        title: "Import and export",
        description:
          "Save your work as a file and bring it back into the editor whenever you need it.",
        icon: FileDown,
        accent: "text-cyan-400",
        glow: "bg-cyan-400/10",
      },
      {
        title: "One engine everywhere",
        description:
          "The Run button inside blog posts, interview answers and DSA lessons is this same editor.",
        icon: Code2,
        accent: "text-fuchsia-400",
        glow: "bg-fuchsia-400/10",
      },
    ],
    cta: { label: "Open the editor", href: "/editor" },
    footnote: "JavaScript + TypeScript · sandboxed worker · file export",
    visual: <EditorMock />,
    tinted: true,
  },
  {
    id: "dsa",
    kicker: "dsa",
    title: "Eighteen modules, algorithms you can see.",
    highlight: "you can see",
    description:
      "From arrays to dynamic programming: deep-dive lessons with worked traces, step-through frames and build tasks that run your own code.",
    points: [
      {
        title: "59 deep-dive lessons",
        description:
          "Scenario, mechanism, worked trace, invariant, derived cost and failure modes — then the code.",
        icon: BrainCircuit,
        accent: "text-amber-400",
        glow: "bg-amber-400/10",
      },
      {
        title: "Step-through visuals",
        description:
          "Play the data structure's state frame by frame, next to the algorithm that changes it.",
        icon: Play,
        accent: "text-cyan-400",
        glow: "bg-cyan-400/10",
      },
      {
        title: "Judged build tasks",
        description:
          "Your own solution is graded by hidden tests instead of being compared to a reference answer.",
        icon: ListChecks,
        accent: "text-lime-400",
        glow: "bg-lime-400/10",
      },
    ],
    cta: { label: "Start the DSA path", href: "/dsa" },
    footnote: "18 modules · 59 lessons · 6 build tasks",
    visual: <DsaMock />,
    reverse: true,
  },
  {
    id: "interview",
    kicker: "interview",
    title: "1,000+ questions, arranged like an interview.",
    highlight: "arranged like an interview",
    description:
      "Category → chapter → question, with tags that build a custom set when you have an hour rather than a week.",
    points: [
      {
        title: "38 chapters",
        description:
          "Topic pages with real-world scenarios and deep dives, not a flat dump of question-and-answer pairs.",
        icon: Target,
        accent: "text-lime-400",
        glow: "bg-lime-400/10",
      },
      {
        title: "Tag-based practice",
        description:
          "Filter by React, Angular, Spring Boot or system design, and practise only the topics you need.",
        icon: Tags,
        accent: "text-cyan-400",
        glow: "bg-cyan-400/10",
      },
      {
        title: "Top 50 per category",
        description:
          "A curated shortlist for the night before, next to the full bank when you have more time.",
        icon: ListChecks,
        accent: "text-amber-400",
        glow: "bg-amber-400/10",
      },
    ],
    cta: { label: "Browse interview prep", href: "/interview" },
    footnote: "1,000+ questions · 38 chapters · tag filters",
    visual: <InterviewMock />,
    tinted: true,
  },
  {
    id: "system-design",
    kicker: "system-design",
    title: "Design the system, then run traffic through it.",
    highlight: "run traffic",
    description:
      "Fifteen modules, each built on a published incident, with a canvas that simulates what your graph actually does.",
    points: [
      {
        title: "A canvas, not slides",
        description:
          "Wire clients, load balancers, caches and queues together, then simulate the load you expect.",
        icon: Network,
        accent: "text-violet-400",
        glow: "bg-violet-400/10",
      },
      {
        title: "Criteria that catch a fake",
        description:
          "Latency and error budgets are measured, so a design that sheds most of its traffic fails instead of passing.",
        icon: Gauge,
        accent: "text-cyan-400",
        glow: "bg-cyan-400/10",
      },
      {
        title: "Grounded in real postmortems",
        description:
          "Netflix's migration, chaos engineering and concurrency limits — with sources you can check yourself.",
        icon: BookOpen,
        accent: "text-amber-400",
        glow: "bg-amber-400/10",
      },
    ],
    cta: { label: "Explore system design", href: "/system-design" },
    footnote: "15 modules · interactive canvas · traffic simulation",
    visual: <SystemDesignMock />,
    reverse: true,
  },
  {
    id: "roadmaps",
    kicker: "roadmaps",
    title: "A path from zero to job-ready.",
    highlight: "job-ready",
    description:
      "Five role-based roadmaps with curated free resources, and links straight into our own lessons wherever we teach the topic.",
    points: [
      {
        title: "96 topics, 479 resources",
        description:
          "Every node points at a free resource — and at the lesson itself when it lives here.",
        icon: MapIcon,
        accent: "text-sky-400",
        glow: "bg-sky-400/10",
      },
      {
        title: "Progress tracking",
        description:
          "Mark a topic done and watch the path fill in instead of losing your place.",
        icon: Route,
        accent: "text-lime-400",
        glow: "bg-lime-400/10",
      },
      {
        title: "Five roles",
        description:
          "Frontend, Backend, Full Stack, AI Engineer and System Design, each with its own ordered path.",
        icon: Compass,
        accent: "text-cyan-400",
        glow: "bg-cyan-400/10",
      },
    ],
    cta: { label: "Open roadmaps", href: "/roadmaps" },
    footnote: "5 roadmaps · 96 topics · 479 resources",
    visual: <RoadmapsMock />,
    tinted: true,
  },
];

function FeatureSpotlights() {
  return (
    <>
      <section className="border-b border-border/40 bg-[#05060a]">
        <div className="mx-auto max-w-7xl px-4 py-14 text-center sm:px-6 sm:py-16 lg:px-8">
          <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.03] px-4 py-1.5 font-mono text-xs text-muted-foreground">
            <span className="text-cyan-400">//</span> the rest of the platform
          </div>
          <h2 className="text-2xl font-display font-bold tracking-tight text-balance sm:text-3xl">
            Seven modules,{" "}
            <span className="neon-text-gradient">one account</span>
          </h2>
          <p className="mx-auto mt-3 max-w-xl text-sm text-muted-foreground sm:text-base">
            No paywall, no upsell — pick a path, bring your own AI key, and
            start shipping.
          </p>
        </div>
      </section>

      {rows.map(({ id, visual, ...row }) => (
        <FeatureSpotlight key={id} id={id} visual={visual} {...row} />
      ))}
    </>
  );
}

export default FeatureSpotlights;
