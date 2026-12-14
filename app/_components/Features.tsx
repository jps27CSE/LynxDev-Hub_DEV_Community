import {
  BookOpen,
  BrainCircuit,
  Code2,
  FileUser,
  Map,
  Network,
  Target,
  type LucideIcon,
} from "lucide-react";

type Feature = {
  title: string;
  description: string;
  icon: LucideIcon;
  accent: string;
  glow: string;
  chip: string;
};

/**
 * The whole platform on one screen: one card per feature, sitting at the very
 * bottom of the homepage as a closing index rather than an introduction.
 *
 * Every card is the same size — no spanning, no featured tile. Seven features
 * cannot divide evenly into two, three or four columns, so the last row is
 * short by design; `auto-rows-fr` keeps every row the height of the tallest
 * card, and the seventh card is centred at `lg` so the short row reads as
 * deliberate instead of as two missing cards. Adding an eighth feature fills
 * that row and is the only change needed.
 */
const features: Feature[] = [
  {
    title: "CV Builder",
    description:
      "Four ATS-safe templates, a review that runs as you type, and print at true A4 or Letter size — saved in your browser, never in our database.",
    icon: FileUser,
    accent: "text-emerald-400",
    glow: "bg-emerald-400/10 shadow-[0_0_20px_rgba(52,211,153,0.2)]",
    chip: "text-emerald-400/80",
  },
  {
    title: "Interactive Courses",
    description:
      "Hands-on courses with real exercises and an embedded editor per chapter — structured learning, not just videos.",
    icon: BookOpen,
    accent: "text-cyan-400",
    glow: "bg-cyan-400/10 shadow-[0_0_20px_rgba(34,211,238,0.2)]",
    chip: "text-cyan-400/80",
  },
  {
    title: "Code Editor",
    description:
      "A dedicated browser workspace — write and run JavaScript instantly, save your code as a file, and import it back.",
    icon: Code2,
    accent: "text-blue-400",
    glow: "bg-blue-400/10 shadow-[0_0_20px_rgba(59,130,246,0.2)]",
    chip: "text-blue-400/80",
  },
  {
    title: "DSA Problems",
    description:
      "18 modules from arrays to dynamic programming — 59 deep-dive lessons with worked traces and step-through animations. 219 problems with the statement and editor side by side.",
    icon: BrainCircuit,
    accent: "text-amber-400",
    glow: "bg-amber-400/10 shadow-[0_0_20px_rgba(251,191,36,0.2)]",
    chip: "text-amber-400/80",
  },
  {
    title: "Interview Prep",
    description:
      "Practice with 1,000+ categorized questions across 38 chapters, with tag-based customization built around real-world interview chapters.",
    icon: Target,
    accent: "text-lime-400",
    glow: "bg-lime-400/10 shadow-[0_0_20px_rgba(163,230,53,0.2)]",
    chip: "text-lime-400/80",
  },
  {
    title: "System Design",
    description:
      "Learn to design scalable systems — load balancing, caching, sharding, rate limiting — through interactive canvas exercises with real traffic simulation.",
    icon: Network,
    accent: "text-violet-400",
    glow: "bg-violet-400/10 shadow-[0_0_20px_rgba(139,92,246,0.2)]",
    chip: "text-violet-400/80",
  },
  {
    title: "Roadmaps",
    description:
      "Five step-by-step paths — Frontend, Backend, Full Stack, AI Engineer and System Design — with 96 topics, 479 curated free resources, direct links to our own lessons, and progress tracking.",
    icon: Map,
    accent: "text-sky-400",
    glow: "bg-sky-400/10 shadow-[0_0_20px_rgba(56,189,248,0.2)]",
    chip: "text-sky-400/80",
  },
];

function SectionKicker() {
  return (
    <div className="text-center mb-14">
      <div className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.03] px-4 py-1.5 font-mono text-xs text-muted-foreground mb-5">
        <span className="text-cyan-400">//</span> everything at a glance
      </div>
      <h2 className="text-3xl sm:text-4xl font-display font-bold tracking-tight text-balance">
        Everything you need to{" "}
        <span className="neon-text-gradient">level up</span>
      </h2>
      <p className="mt-4 text-base sm:text-lg text-muted-foreground max-w-2xl mx-auto">
        Seven features, one free account — from your first exercise to a CV that
        survives the parser.
      </p>
    </div>
  );
}

function Features() {
  return (
    <section className="py-20 sm:py-28 border-b border-border/40 bg-[#07090e]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <SectionKicker />
        <div className="grid gap-6 sm:auto-rows-fr sm:grid-cols-2 lg:grid-cols-3">
          {features.map((feature, index) => {
            const Icon = feature.icon;
            return (
              <div
                key={feature.title}
                className={`neon-border h-full ${
                  index === features.length - 1
                    ? "sm:col-span-2 sm:w-[calc(50%-0.75rem)] sm:justify-self-center lg:col-span-1 lg:col-start-2 lg:w-full"
                    : ""
                }`}
              >
                <div className="rounded-[calc(1rem-1px)] bg-card p-6 h-full flex flex-col">
                  <div
                    className={`w-12 h-12 shrink-0 rounded-xl flex items-center justify-center mb-5 ${feature.glow}`}
                  >
                    <Icon className={`w-6 h-6 ${feature.accent}`} />
                  </div>
                  <h3 className="font-display font-bold text-lg">
                    {feature.title}
                  </h3>
                  <p className="text-sm text-muted-foreground mt-2 leading-relaxed flex-1">
                    {feature.description}
                  </p>
                  <div className={`mt-5 font-mono text-[11px] ${feature.chip}`}>
                    <span className="opacity-60">{"//"}</span>{" "}
                    {feature.title.toLowerCase().replace(/[^a-z]+/g, "-")}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

export default Features;
