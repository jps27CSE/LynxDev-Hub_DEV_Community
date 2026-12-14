import { FileCheck2, FileText, Layers, Lock, Printer } from "lucide-react";

import FeatureSpotlight, {
  type SpotlightPoint,
} from "@/app/_components/FeatureSpotlight";
import { EXAMPLE_CV } from "@/config/cv/example";
import { formatRange } from "@/lib/cv/dates";

const points: SpotlightPoint[] = [
  {
    title: "Four ATS-safe templates",
    description:
      "Standard, Modern, Compact and Academic — one column, real text, standard headings. No tables, no icons, no canvas.",
    icon: Layers,
    accent: "text-cyan-400",
    glow: "bg-cyan-400/10",
  },
  {
    title: "A review that runs as you type",
    description:
      "Deterministic checks flag weak openers, bullets with no number, over-long lines, reversed dates and missing contact fields.",
    icon: FileCheck2,
    accent: "text-amber-400",
    glow: "bg-amber-400/10",
  },
  {
    title: "Exact paper, real PDF",
    description:
      "A4 or US Letter, measured at true millimetres. Print renders the document at full size and the output is selectable text.",
    icon: Printer,
    accent: "text-violet-400",
    glow: "bg-violet-400/10",
  },
  {
    title: "Your CV never leaves the browser",
    description:
      "Saved to local storage on your device, not to our database. Download a JSON backup and load it anywhere.",
    icon: Lock,
    accent: "text-lime-400",
    glow: "bg-lime-400/10",
  },
];

/**
 * A miniature of the printed document.
 *
 * The content is `EXAMPLE_CV` — the same fictional CV the builder loads behind
 * "Load example" — rather than a second invented person. That file documents
 * every name, company and address as invented and keeps contact details on
 * `example.com`, so the homepage cannot end up showing a real person's details
 * or a real profile URL when someone edits the example.
 *
 * Decorative: the mock is hidden from assistive tech, and the small label above
 * it marks the document as an example.
 */
function DocumentMock() {
  const { contact, experience, skills } = EXAMPLE_CV;
  const roles = experience.slice(0, 2);
  const chips = skills.flatMap((group) => group.items).slice(0, 5);
  const contactLine = [
    contact.email,
    contact.location,
    contact.github.replace(/^https?:\/\//, ""),
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <div className="relative">
      <p className="mb-7 text-left font-mono text-[10px] text-muted-foreground">
        {"//"} example document
      </p>

      <div aria-hidden className="relative select-none">
        <div className="neon-border rounded-xl shadow-[0_0_60px_rgba(34,211,238,0.12)]">
          <div className="rounded-[calc(0.75rem-1px)] bg-white px-6 py-7 text-[#1a1a1a]">
            <p className="font-display text-lg font-bold leading-tight">
              {contact.fullName}
            </p>
            <p className="mt-0.5 font-mono text-[10px] tracking-wide text-[#555]">
              {contactLine}
            </p>
            <div className="mt-4 h-px bg-[#d8d8d8]" />

            <p className="mt-4 text-[9px] font-bold uppercase tracking-[0.14em] text-[#333]">
              Experience
            </p>
            <div className="mt-2 space-y-3">
              {roles.map((role) => (
                <div key={`${role.company}-${role.start}`}>
                  <div className="flex items-baseline justify-between gap-3">
                    <p className="text-[10.5px] font-semibold">
                      {role.role} — {role.company}
                    </p>
                    <p className="shrink-0 font-mono text-[8.5px] text-[#666]">
                      {formatRange(role.start, role.end, role.current)}
                    </p>
                  </div>
                  <div className="mt-1.5 space-y-1">
                    <p className="h-1.5 w-[92%] rounded-full bg-[#e4e4e4]" />
                    <p className="h-1.5 w-[78%] rounded-full bg-[#e4e4e4]" />
                  </div>
                </div>
              ))}
            </div>

            <p className="mt-4 text-[9px] font-bold uppercase tracking-[0.14em] text-[#333]">
              Skills
            </p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {chips.map((skill) => (
                <span
                  key={skill}
                  className="rounded border border-[#e0e0e0] px-1.5 py-0.5 font-mono text-[8.5px] text-[#444]"
                >
                  {skill}
                </span>
              ))}
            </div>
          </div>
        </div>

        <div className="neon-float absolute -top-5 -right-4 rounded-lg border border-amber-400/30 bg-[#0a0c14]/95 px-3 py-2 shadow-[0_0_30px_rgba(251,191,36,0.15)]">
          <p className="font-mono text-[10px] text-amber-200">
            <span className="text-amber-400">!</span> bullet.no-metric
          </p>
        </div>

        <div
          className="neon-float absolute -bottom-5 -left-4 rounded-lg border border-lime-400/30 bg-[#0a0c14]/95 px-3 py-2 shadow-[0_0_30px_rgba(163,230,53,0.15)]"
          style={{ animationDelay: "1.2s" }}
        >
          <p className="font-mono text-[10px] text-lime-200">
            <span className="text-lime-400">✔</span> 1 page · A4
          </p>
        </div>
      </div>
    </div>
  );
}

function CvBuilderSpotlight() {
  return (
    <FeatureSpotlight
      id="cv-builder"
      kicker="cv-builder"
      badge="new in v3.2"
      title="A CV that passes the parser and reads well to the recruiter."
      highlight="passes the parser"
      description="Resume parsers reject the layout tricks that designers love. The CV Builder writes the opposite: one column of real text with standard headings, checked as you type, printed at true paper size."
      points={points}
      pointsColumns={2}
      cta={{ label: "Open the CV Builder", href: "/cv-builder" }}
      primaryCta
      footnote={
        <>
          <FileText className="mb-0.5 mr-1 inline h-3.5 w-3.5 text-cyan-400" />4
          templates · 7 sections · JSON backup
        </>
      }
      visual={<DocumentMock />}
      tinted
    />
  );
}

export default CvBuilderSpotlight;
