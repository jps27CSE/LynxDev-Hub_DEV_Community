import Link from "next/link";
import { ArrowRight, type LucideIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export type SpotlightPoint = {
  title: string;
  description: string;
  icon: LucideIcon;
  accent: string;
  glow: string;
};

type Props = {
  id: string;
  /** Left-hand label, e.g. `// courses`. */
  kicker: string;
  /** Small chip next to the kicker, e.g. `new in v3.2`. */
  badge?: string;
  /**
   * Heading text and the fragment to gradient-highlight inside it. Split rather
   * than passed as JSX so a typo cannot render an empty highlighted span.
   */
  title: string;
  highlight: string;
  description: string;
  points: SpotlightPoint[];
  /** CV builder keeps two columns (4 points); the rest stack 3. */
  pointsColumns?: 1 | 2;
  cta: { label: string; href: string };
  /** The release's own CTA is the one gradient button on the page. */
  primaryCta?: boolean;
  footnote: React.ReactNode;
  visual: React.ReactNode;
  /** Visual on the left instead of the right. */
  reverse?: boolean;
  /** Darker band + grid, used to separate adjacent rows. */
  tinted?: boolean;
};

/**
 * One feature row: copy on one side, a miniature of the real product on the
 * other. Shared by every homepage feature so the sections cannot drift apart —
 * the CV builder and the six older modules differ in content, not in layout.
 */
function FeatureSpotlight({
  id,
  kicker,
  badge,
  title,
  highlight,
  description,
  points,
  pointsColumns = 1,
  cta,
  primaryCta = false,
  footnote,
  visual,
  reverse = false,
  tinted = false,
}: Props) {
  const [before, after = ""] = title.split(highlight);

  return (
    <section
      id={id}
      className={cn(
        "relative overflow-hidden border-b border-border/40",
        tinted && "bg-[#07090e]",
      )}
    >
      {tinted ? (
        <div className="absolute inset-0 bg-grid-paper opacity-40" />
      ) : null}
      <div className="absolute -top-24 right-0 h-[26rem] w-[26rem] rounded-full bg-cyan-500/[0.06] blur-[110px]" />
      <div className="absolute bottom-0 left-0 h-64 w-[26rem] rounded-full bg-lime-500/[0.04] blur-[100px]" />

      <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 sm:py-20">
        <div
          className={cn(
            "flex flex-col gap-12 lg:items-center lg:gap-16",
            reverse ? "lg:flex-row-reverse" : "lg:flex-row",
          )}
        >
          <div className="min-w-0 lg:flex-1">
            <div className="mb-5 flex flex-wrap items-center gap-2">
              <div className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.03] px-3.5 py-1.5 font-mono text-xs text-muted-foreground">
                <span className="text-cyan-400">//</span> {kicker}
              </div>
              {badge ? (
                <span className="rounded-full border border-emerald-400/25 bg-emerald-400/[0.08] px-3 py-1.5 font-mono text-[11px] text-emerald-300">
                  {badge}
                </span>
              ) : null}
            </div>

            <h2 className="text-3xl sm:text-4xl lg:text-[2.75rem] font-display font-bold tracking-tight leading-[1.08] text-balance">
              {before}
              <span className="neon-text-gradient">{highlight}</span>
              {after}
            </h2>

            <p className="mt-4 text-base sm:text-lg text-muted-foreground max-w-xl leading-relaxed">
              {description}
            </p>

            <ul
              className={cn(
                "mt-7",
                pointsColumns === 2
                  ? "grid sm:grid-cols-2 gap-x-6 gap-y-5"
                  : "space-y-4",
              )}
            >
              {points.map((point) => {
                const Icon = point.icon;
                return (
                  <li key={point.title} className="flex gap-3">
                    <div
                      className={cn(
                        "mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg",
                        point.glow,
                      )}
                    >
                      <Icon className={cn("h-4 w-4", point.accent)} />
                    </div>
                    <div>
                      <h3 className="text-sm font-semibold">{point.title}</h3>
                      <p className="mt-1 text-sm text-muted-foreground leading-relaxed">
                        {point.description}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ul>

            <div className="mt-8 flex flex-col items-start gap-4 sm:flex-row sm:items-center">
              <Link href={cta.href} className="w-full sm:w-auto">
                <Button
                  size="lg"
                  variant={primaryCta ? "default" : "outline"}
                  className={cn(
                    "w-full sm:w-auto h-11 rounded-lg text-[15px] px-6",
                    primaryCta &&
                      "bg-gradient-to-r from-cyan-500 to-fuchsia-500 text-white shadow-[0_0_24px_rgba(34,211,238,0.35)] hover:shadow-[0_0_36px_rgba(232,121,249,0.5)] hover:brightness-110 transition-all",
                  )}
                >
                  {cta.label}
                  <ArrowRight className="w-4 h-4" />
                </Button>
              </Link>
              <p className="font-mono text-[11px] text-muted-foreground">
                {footnote}
              </p>
            </div>
          </div>

          <div className="min-w-0 lg:flex-1">
            <div className="mx-auto w-full max-w-[420px] lg:mx-0 lg:max-w-none">
              {visual}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

export default FeatureSpotlight;
