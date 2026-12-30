import Link from "next/link";
import { Bot } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/**
 * The single "Ask Lynx" entry point shared by every in-context surface.
 *
 * Deliberately a Server Component: it is a `Link` with no handlers, so it
 * renders in the server-rendered lesson header and inside client parents
 * (problem pane, DSA lesson view) without dragging a `"use client"`
 * boundary along with it.
 *
 * The ref is opaque to this component — the grammar lives in
 * `lib/mentor-context.ts` and the mentor route validates it again on the way
 * in, so a bad ref here degrades to "no context" rather than a broken prompt.
 */
export type AskMentorButtonProps = {
  /** Typed ref, e.g. `lesson:3:12` or `problem:db:123`. */
  contextRef: string;
  /** Prefilled message for the mentor composer. */
  prompt: string;
  /** Defaults to "Ask Lynx". */
  label?: string;
  className?: string;
};

export function AskMentorButton({
  contextRef,
  prompt,
  label = "Ask Lynx",
  className,
}: AskMentorButtonProps) {
  const href = `/mentor?context=${encodeURIComponent(contextRef)}&prompt=${encodeURIComponent(prompt)}`;

  return (
    <Button
      asChild
      variant="outline"
      size="sm"
      className={cn("h-8 text-xs gap-1.5", className)}
    >
      <Link href={href} aria-label={label}>
        <Bot className="w-3.5 h-3.5" />
        {/* Icon-only below `sm`, matching the Prev/Next pattern: the header
            has no room for a third label at 375 px. */}
        <span className="hidden sm:inline">{label}</span>
      </Link>
    </Button>
  );
}
