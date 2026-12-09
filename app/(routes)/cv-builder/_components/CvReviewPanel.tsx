"use client";

/**
 * Review findings panel (plan `30-cv-builder.md` §4 Task 6).
 *
 * Presentational: it receives findings derived by the parent (`reviewCv` is a
 * pure function and stays out of here) and emits a focus request on click. No
 * finding is stored as state and no user-authored CV text is ever rendered —
 * messages come from `lib/cv/review.ts`, which deliberately names locations by
 * index/section, never by company name or bullet content (a CV is PII).
 */

import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Info,
  Lightbulb,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import type { CvFinding, CvReviewSummary } from "@/lib/cv/review";

type Props = {
  findings: CvFinding[];
  summary: CvReviewSummary;
  onFocus: (finding: CvFinding) => void;
};

function severityMeta(severity: CvFinding["severity"]): {
  label: string;
  icon: typeof AlertCircle;
  className: string;
} {
  switch (severity) {
    case "error":
      return {
        label: "Error",
        icon: AlertCircle,
        className: "text-destructive",
      };
    case "warning":
      return {
        label: "Warning",
        icon: AlertTriangle,
        className: "text-amber-600 dark:text-amber-400",
      };
    case "tip":
      return {
        label: "Tip",
        icon: Lightbulb,
        className: "text-muted-foreground",
      };
  }
}

function isAdvisory(finding: CvFinding): boolean {
  // Heuristic / measured-elsewhere findings: a tip the user should not treat as
  // a hard rule. `pages.too-many` is the canonical case (D10) — it's based on a
  // DOM height estimate, not the print engine.
  return finding.id === "pages.too-many" || finding.field === "layout";
}

export default function CvReviewPanel({ findings, summary, onFocus }: Props) {
  const hasFindings = findings.length > 0;

  return (
    <section
      aria-labelledby="cv-review-heading"
      className="space-y-3 rounded-xl border border-border/60 bg-card p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <h2 id="cv-review-heading" className="text-sm font-semibold">
            Review
          </h2>
          <p className="max-w-prose text-xs text-muted-foreground">
            Checks for missing contact details, date order, bullet quality, and
            length. Click a finding to jump to it.
          </p>
        </div>
        <p
          className="text-xs text-muted-foreground"
          aria-live="polite"
          aria-atomic="true"
        >
          <span className="font-medium text-foreground/80">
            {summary.total}
          </span>{" "}
          {summary.total === 1 ? "finding" : "findings"}
          {hasFindings ? (
            <span>
              {" "}
              (<span className="text-destructive">{summary.errors} errors</span>
              ,{" "}
              <span className="text-amber-600 dark:text-amber-400">
                {summary.warnings} warnings
              </span>
              , {summary.tips} tips)
            </span>
          ) : null}
        </p>
      </div>

      {hasFindings ? (
        <ul className="max-h-80 space-y-1 overflow-y-auto pr-1">
          {findings.map((finding, index) => {
            const meta = severityMeta(finding.severity);
            const Icon = meta.icon;
            const advisory = isAdvisory(finding);
            return (
              <li
                key={`${finding.id}-${finding.section}-${finding.entryIndex ?? "s"}-${finding.lineIndex ?? "l"}-${index}`}
              >
                <button
                  type="button"
                  onClick={() => onFocus(finding)}
                  className="flex w-full items-start gap-2 rounded-md px-2 py-2 text-left text-sm transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <Icon
                    className={cn("mt-0.5 size-4 shrink-0", meta.className)}
                    aria-hidden
                  />
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-2">
                      <span
                        className={cn("text-xs font-medium", meta.className)}
                      >
                        {meta.label}
                      </span>
                      {advisory ? (
                        <Badge
                          variant="outline"
                          className="px-1.5 py-0 text-[10px] font-normal text-muted-foreground"
                        >
                          estimate
                        </Badge>
                      ) : null}
                    </span>
                    <span className="mt-0.5 block text-foreground/90">
                      {finding.message}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      ) : (
        <div className="flex items-start gap-3 rounded-lg border border-emerald-500/20 bg-emerald-500/5 px-3 py-3">
          <CheckCircle2
            className="mt-0.5 size-4 shrink-0 text-emerald-600 dark:text-emerald-400"
            aria-hidden
          />
          <div className="space-y-0.5">
            <p className="text-sm font-medium text-foreground">
              No issues found in this CV.
            </p>
            <p className="text-xs text-muted-foreground">
              Checked contact details, date order, bullet length and impact, and
              section coverage. It can’t judge truth or tone — read it once
              yourself before you send it.
            </p>
          </div>
        </div>
      )}

      <p className="flex items-start gap-1.5 text-[11px] text-muted-foreground">
        <Info className="mt-0.5 size-3 shrink-0" aria-hidden />
        <span>
          Automated checks catch structure and common ATS issues. They don’t
          verify your claims.
        </span>
      </p>
    </section>
  );
}
