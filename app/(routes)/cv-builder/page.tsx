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

/**
 * At `lg` this page is its own scroll container, which is what makes the
 * preview column stick.
 *
 * The preview carried `lg:sticky` and never stuck. `position: sticky` is bounded
 * by its nearest scrollport, and every ancestor the app shell puts above this
 * page is `overflow: hidden` (`AppShell` root `overflow-x-hidden` → wrapper
 * `overflow-hidden` → `main` `overflow-hidden`) — real scroll containers that
 * never scroll, so the panel simply travelled with the document and typing into
 * the form pushed the CV out of view.
 *
 * Measured in isolation before shipping: with this div as the scroller
 * (`100dvh`, `overflow-y: auto`, 24px padding), the sticky panel's viewport
 * position held at 24px for scrollTop 0 → 600 → 1500 while the document scrolled
 * underneath it. The window itself no longer scrolls (body height equals the
 * viewport), which is why the offset is 24px and not the page's own height.
 *
 * Below `lg` nothing changes: one column, ordinary page scroll, preview under
 * the form, because a phone has no room for a second pane.
 */
export default function CvBuilderPage() {
  return (
    <div className="mx-auto w-full max-w-7xl space-y-6 px-3 py-4 sm:px-4 sm:py-6 lg:h-dvh lg:overflow-y-auto lg:overscroll-contain lg:px-8 lg:py-6 scrollbar-thin">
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
