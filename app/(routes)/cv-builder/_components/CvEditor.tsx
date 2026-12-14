"use client";

import type { CvData } from "@/config/cv/types";
import ContactSection from "./editor/ContactSection";
import EducationSection from "./editor/EducationSection";
import ExperienceSection from "./editor/ExperienceSection";
import ExtrasSection from "./editor/ExtrasSection";
import ProjectsSection from "./editor/ProjectsSection";
import SkillsSection from "./editor/SkillsSection";

type Props = {
  data: CvData;
  /**
   * Applies a patch to the latest CV. See `CvBuilder`'s `dispatch`: it is a
   * stable callback that reads the current document from a ref, so a memoized
   * row that has not re-rendered still applies its patch to the live value
   * rather than the root it captured on its last render.
   */
  dispatch: (updater: (current: CvData) => CvData) => void;
};

/**
 * The edit surface: seven sections in the same order the document renders
 * them, so scrolling the form and scrolling the preview stay in step.
 *
 * This component holds no state and no handlers of its own — each section
 * receives only its own slice of `CvData` and the single `dispatch`. That is
 * deliberate: one writer (the `CvBuilder` parent) means the autosave snapshot,
 * the live preview and the form can never hold three different CVs, and a later
 * undo stack has one choke point instead of seven.
 *
 * The slices are passed individually (not the whole `CvData`) so each section,
 * and every repeated row inside it, can be memoized: `lib/cv/edit.ts` returns
 * untouched sections and entries with their original identity, so typing in
 * one field re-renders that section only. Handing down the whole object would
 * give every section a new prop on every keystroke and make the memo a no-op.
 *
 * Not done here, on purpose:
 * - Validation. Inputs carry `aria-invalid` hints, but nothing blocks typing.
 *   `lib/cv/serialize.ts` is the authority, and a form that refuses a
 *   half-typed email is the usual way an editor becomes unusable.
 * - Reordering by drag. Real move up/down buttons with accessible names work
 *   from the keyboard and from a phone; a drag handle does neither without a
 *   keyboard equivalent, and that is a task of its own.
 */
export default function CvEditor({ data, dispatch }: Props) {
  return (
    <div className="space-y-4">
      <ContactSection
        contact={data.contact}
        summary={data.summary}
        dispatch={dispatch}
      />
      <SkillsSection skills={data.skills} dispatch={dispatch} />
      <ExperienceSection experience={data.experience} dispatch={dispatch} />
      <ProjectsSection projects={data.projects} dispatch={dispatch} />
      <EducationSection education={data.education} dispatch={dispatch} />
      <ExtrasSection extras={data.extras} dispatch={dispatch} />
    </div>
  );
}
