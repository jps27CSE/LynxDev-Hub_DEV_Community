import type { Metadata } from "next";
import { auth } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import { MENTOR_ENABLED } from "@/config/mentor";
import {
  formatMentorContextRef,
  parseMentorContextRef,
  sanitizeMentorPrompt,
} from "@/lib/mentor-context";
import { resolveMentorContextLabel } from "@/lib/mentor-context-data";
import MentorChat from "./_components/MentorChat";

type MentorPageProps = {
  searchParams: Promise<{ context?: string; prompt?: string }>;
};

export const metadata: Metadata = {
  title: "AI Mentor",
  description:
    "Get personalized coding help and career guidance from an AI mentor powered by your own AI provider key.",
};

export default async function MentorPage({ searchParams }: MentorPageProps) {
  const { userId } = await auth();
  if (!userId) redirect("/sign-in");

  if (!MENTOR_ENABLED) {
    return (
      <div className="mx-auto max-w-2xl px-4 sm:px-6 lg:px-8 py-16 text-center space-y-4">
        <h1 className="text-2xl font-bold">Mentor</h1>
        <p className="text-muted-foreground">AI mentorship is coming soon.</p>
      </div>
    );
  }

  const params = await searchParams;
  const initialPrompt = sanitizeMentorPrompt(params.prompt);
  const ref = parseMentorContextRef(params.context);
  const entry = ref ? await resolveMentorContextLabel(ref) : null;

  return (
    <MentorChat
      initialPrompt={initialPrompt || undefined}
      entryContext={
        ref && entry
          ? {
              ref: formatMentorContextRef(ref),
              label: entry.label,
              href: entry.href,
            }
          : null
      }
    />
  );
}
