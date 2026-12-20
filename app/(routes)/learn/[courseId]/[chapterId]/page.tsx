import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import {
  getCourseById,
  getChaptersByCourseId,
  getCourseLanguage,
} from "@/lib/course-data";
import LessonClient from "./LessonClient";
import { PageHeader } from "@/components/PageHeader";
import { AskMentorButton } from "@/components/mentor/AskMentorButton";
import { parsePositiveInt } from "@/lib/parse-id";

type Props = { params: Promise<{ courseId: string; chapterId: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { courseId: rawCourseId, chapterId: rawChapterId } = await params;
  const courseId = parsePositiveInt(rawCourseId);
  const chapterId = parsePositiveInt(rawChapterId);
  if (!courseId || !chapterId) return { title: "Lesson Not Found" };
  const course = await getCourseById(courseId);
  const chapters = await getChaptersByCourseId(courseId);
  const chapter = chapters.find((c) => c.id === chapterId);
  if (!course || !chapter) return { title: "Lesson Not Found" };
  return {
    title: `${chapter.title} — ${course.title}`,
    description: `Learn ${chapter.title} in the ${course.title} course on LynxDEV.`,
  };
}

export default async function LessonPage({
  params,
}: {
  params: Promise<{ courseId: string; chapterId: string }>;
}) {
  const { courseId: rawCourseId, chapterId: rawChapterId } = await params;
  const courseId = parsePositiveInt(rawCourseId);
  const chapterId = parsePositiveInt(rawChapterId);
  if (!courseId || !chapterId) {
    notFound();
  }
  const course = await getCourseById(courseId);
  const chapters = await getChaptersByCourseId(courseId);
  const chapter = chapters.find((c) => c.id === chapterId);

  if (!course || !chapter) {
    notFound();
  }

  const currentIndex = chapters.findIndex((c) => c.id === chapter.id);
  const prevChapter = currentIndex > 0 ? chapters[currentIndex - 1] : null;
  const nextChapter =
    currentIndex < chapters.length - 1 ? chapters[currentIndex + 1] : null;

  return (
    <div className="flex flex-col lg:h-screen lg:overflow-hidden">
      <PageHeader>
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-2 min-w-0">
          <div className="flex items-center gap-2 sm:gap-4 min-w-0 shrink">
            <Link
              href={`/courses/${course.id}`}
              className="text-sm text-muted-foreground hover:text-emerald-500 transition-colors shrink-0"
            >
              &larr;
              <span className="hidden sm:inline ml-1">{course.title}</span>
            </Link>
            <span className="text-muted-foreground hidden sm:inline">/</span>
            <span className="inline-flex items-center gap-2 text-sm font-display font-semibold truncate min-w-0">
              <span className="w-1.5 h-1.5 rounded-full bg-green-500 animate-pulse shrink-0" />
              <span className="truncate">{chapter.title}</span>
            </span>
          </div>
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <AskMentorButton
              contextRef={`lesson:${course.id}:${chapter.id}`}
              prompt="Walk me through this chapter."
            />
            {prevChapter && (
              <Link href={`/learn/${course.id}/${prevChapter.id}`}>
                <Button variant="outline" size="sm" className="px-2 sm:px-3">
                  <span className="hidden sm:inline">Previous</span>
                  <span className="sm:hidden">&larr;</span>
                </Button>
              </Link>
            )}
            {nextChapter && (
              <Link href={`/learn/${course.id}/${nextChapter.id}`}>
                <Button size="sm" className="px-2 sm:px-3">
                  <span className="hidden sm:inline">Next</span>
                  <span className="sm:hidden">&rarr;</span>
                </Button>
              </Link>
            )}
          </div>
        </div>
      </PageHeader>

      <LessonClient
        chapter={chapter}
        courseId={course.id}
        language={getCourseLanguage(course.title, chapter.content.type)}
      />
    </div>
  );
}
