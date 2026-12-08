"use client";

import { useState } from "react";
import { CvDocument } from "@/components/cv/CvDocument";
import { EXAMPLE_CV } from "@/config/cv/example";
import {
  CV_TEMPLATES,
  DEFAULT_TEMPLATE_ID,
  getCvTemplate,
} from "@/config/cv/templates";
import { cn } from "@/lib/utils";

export default function CvBuilder() {
  // Kept as a `string` (not `CvTemplateId`) so the renderer's fallback for an
  // unknown id is exercised by the same path the picker uses. The picker only
  // ever offers valid ids.
  const [templateId, setTemplateId] = useState<string>(DEFAULT_TEMPLATE_ID);
  const activeTemplate = getCvTemplate(templateId);

  return (
    <div className="space-y-4 sm:space-y-6">
      <section
        aria-labelledby="cv-template-heading"
        className="space-y-4 rounded-xl border border-border/60 bg-card p-4 sm:p-5"
      >
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 id="cv-template-heading" className="text-sm font-semibold">
              Template
            </h2>
            <span className="rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-0.5 text-xs font-medium text-amber-700 dark:text-amber-200">
              Example CV
            </span>
          </div>
          <p
            className="text-xs text-muted-foreground sm:text-sm"
            aria-live="polite"
          >
            {activeTemplate.description}
          </p>
        </div>

        <div
          role="group"
          aria-label="CV template"
          className="grid grid-cols-2 gap-2 sm:grid-cols-4"
        >
          {CV_TEMPLATES.map((template) => {
            const active = template.id === activeTemplate.id;
            return (
              <button
                key={template.id}
                type="button"
                aria-pressed={active}
                onClick={() => setTemplateId(template.id)}
                className={cn(
                  "rounded-lg border px-3 py-2 text-left text-sm font-medium transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                  active
                    ? "border-primary bg-primary/10 text-foreground"
                    : "border-border/60 text-muted-foreground hover:border-border hover:bg-accent hover:text-foreground",
                )}
              >
                {template.label}
              </button>
            );
          })}
        </div>

        <p className="text-xs text-muted-foreground">
          Same example data in every preset. Editing, saving, and PDF export
          come in later steps.
        </p>
      </section>

      <section
        aria-label="CV preview"
        className="overflow-x-auto rounded-xl border border-border/60 bg-muted/20 p-3 sm:p-6"
      >
        <div className="mx-auto w-max">
          <CvDocument
            data={EXAMPLE_CV}
            templateId={templateId}
            className="shadow-xl shadow-black/30"
          />
        </div>
      </section>
    </div>
  );
}
