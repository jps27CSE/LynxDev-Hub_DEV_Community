"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

import { CvDocument } from "@/components/cv/CvDocument";
import type { CvData } from "@/config/cv/types";
import { buildPrintPageRule, type CvPaperSize } from "@/lib/cv/pages";

type Props = {
  data: CvData;
  templateId: string;
  paperSize: CvPaperSize;
};

const PRINT_ROOT_ID = "cv-print-root";
const PRINT_STYLE_ID = "cv-print-page";
const PRINT_CLASS = "cv-printing";

/**
 * A real-text copy of the CV rendered into `document.body` for printing (D5).
 *
 * The on-screen preview lives inside the app shell; hiding the shell's ancestors
 * would hide the preview too. Instead this portal renders a second CvDocument in
 * a body-level root that is hidden on screen and shown in `@media print`, while
 * the print CSS hides every other body child only when `html.cv-printing` is
 * present. That class is added/removed here so printing any other route is not
 * affected.
 *
 * The `@page` rule is injected per paper choice because `@page size` cannot be
 * switched by a class. Ctrl+P prints this copy (it's always mounted) — intended.
 */
export default function PrintPortal({ data, templateId, paperSize }: Props) {
  const [mounted, setMounted] = useState(false);
  const [root, setRoot] = useState<HTMLDivElement | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!mounted) return;

    let printRoot = document.getElementById(
      PRINT_ROOT_ID,
    ) as HTMLDivElement | null;
    if (!printRoot) {
      printRoot = document.createElement("div");
      printRoot.id = PRINT_ROOT_ID;
      printRoot.setAttribute("aria-hidden", "true");
      document.body.appendChild(printRoot);
    }
    setRoot(printRoot);

    let styleEl = document.getElementById(
      PRINT_STYLE_ID,
    ) as HTMLStyleElement | null;
    if (!styleEl) {
      styleEl = document.createElement("style");
      styleEl.id = PRINT_STYLE_ID;
      document.head.appendChild(styleEl);
    }

    document.documentElement.classList.add(PRINT_CLASS);

    return () => {
      document.documentElement.classList.remove(PRINT_CLASS);
      // Only remove the nodes this effect owns if they are still the ones we
      // created (defensive against double-mount in dev strict mode).
      const currentStyle = document.getElementById(PRINT_STYLE_ID);
      if (currentStyle === styleEl) currentStyle.remove();
      const currentRoot = document.getElementById(PRINT_ROOT_ID);
      if (currentRoot === printRoot) currentRoot.remove();
      setRoot(null);
    };
  }, [mounted]);

  // Owns the @page rule. Deliberately separate from the mount effect: the node
  // is created once per mount, and a paper change only rewrites its text — the
  // root and the style element must not be torn down and rebuilt mid-session.
  useEffect(() => {
    if (!mounted) return;
    const styleEl = document.getElementById(PRINT_STYLE_ID);
    if (styleEl) styleEl.textContent = buildPrintPageRule(paperSize);
  }, [mounted, paperSize]);

  if (!mounted || !root) return null;

  return createPortal(
    <CvDocument data={data} templateId={templateId} paperSize={paperSize} />,
    root,
  );
}
