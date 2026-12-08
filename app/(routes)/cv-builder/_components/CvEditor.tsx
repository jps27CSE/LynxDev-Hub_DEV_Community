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
  onChange: (next: CvData) => void;
};

/**
 * The edit surface: seven sections in the same order the document renders
 * them, so scrolling the form and scrolling the preview stay in step.
 *
 * This component holds no state and no handlers of its own — each section
 * receives the whole `CvData` and the single `onChange`. That is deliberate:
 * one writer (the `CvBuilder` parent) means the autosave snapshot, the live
 * preview and the form can never hold three different CVs, and a later undo
 * stack has one choke point instead of seven.
 *
 * Not done here, on purpose:
 * - Validation. Inputs carry `aria-invalid` hints, but nothing blocks typing.
 *   `lib/cv/serialize.ts` is the authority, and a form that refuses a
 *   half-typed email is the usual way an editor becomes unusable.
 * - Reordering by drag. Real move up/down buttons with accessible names work
 *   from the keyboard and from a phone; a drag handle does neither without a
 *   keyboard equivalent, and that is a task of its own.
 */
export default function CvEditor({ data, onChange }: Props) {
  return (
    <div className="space-y-4">
      <ContactSection data={data} onChange={onChange} />
      <SkillsSection data={data} onChange={onChange} />
      <ExperienceSection data={data} onChange={onChange} />
      <ProjectsSection data={data} onChange={onChange} />
      <EducationSection data={data} onChange={onChange} />
      <ExtrasSection data={data} onChange={onChange} />
    </div>
  );
}
