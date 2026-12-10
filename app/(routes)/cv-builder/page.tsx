import type { Metadata } from "next";
import CvBuilder from "./_components/CvBuilder";

const DESCRIPTION =
  "Build a single-column, ATS-safe CV as real text — standard headings, no tables or icons. Your CV stays in your browser.";

export const metadata: Metadata = {
  title: "CV Builder",
  description: DESCRIPTION,
  // The root layout's openGraph/twitter objects do not deep-merge into page
  // metadata, so this route declares its own block (Known Debt).
  openGraph: {
    type: "website",
    title: "CV Builder | LynxDEV",
    description: DESCRIPTION,
  },
  twitter: {
    card: "summary",
    title: "CV Builder | LynxDEV",
    description: DESCRIPTION,
  },
  // Members-only tool; it is deliberately absent from the sitemap.
  robots: { index: false, follow: false },
};

export default function CvBuilderPage() {
  return (
    <div className="mx-auto w-full max-w-7xl space-y-6 px-3 py-4 sm:px-4 sm:py-6 lg:px-8 lg:py-8">
      <header className="space-y-2">
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
          CV Builder
        </h1>
        <p className="max-w-2xl text-sm text-muted-foreground sm:text-base">
          Build a CV resume parsers can read: one column, real text, standard
          headings, no icons or layout tables. Edit on the left, fix what the
          review panel flags, then print or save as PDF. Everything stays in
          this browser. You can also download a JSON backup and load it back
          later, here or on another device.
        </p>
      </header>

      <CvBuilder />
    </div>
  );
}
