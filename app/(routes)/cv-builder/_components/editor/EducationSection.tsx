"use client";

import { memo } from "react";

import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  CV_LIMITS,
  type CvData,
  type CvEducationItem,
} from "@/config/cv/types";
import {
  addEducation,
  moveEducation,
  removeEducation,
  updateEducation,
} from "@/lib/cv/edit";
import {
  AddButton,
  EditorSection,
  ItemActions,
  LimitNotice,
  MonthField,
  TextField,
} from "./fields";

type Dispatch = (updater: (current: CvData) => CvData) => void;

type Props = {
  education: CvEducationItem[];
  dispatch: Dispatch;
};

const LIMIT_ID = "cv-education-limit";

type RowProps = {
  item: CvEducationItem;
  index: number;
  count: number;
  dispatch: Dispatch;
};

/**
 * One education entry.
 *
 * Memoized because `updateEducation` returns the original `item` for every
 * index it did not change, so an untouched entry keeps its identity and skips
 * re-rendering. Handlers take the updater form so a row that has not
 * re-rendered applies its patch to the current document, not a stale root.
 *
 * Index key, deliberately (see the note in `StringListEditor`).
 */
const EducationRow = memo(function EducationRow({
  item,
  index,
  count,
  dispatch,
}: RowProps) {
  const idPrefix = `cv-education-${index}`;
  const entryLabel = `education entry ${index + 1}`;

  return (
    <article className="space-y-3 rounded-lg border border-border/50 bg-muted/20 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
          Education {index + 1}
        </h3>
        <ItemActions
          itemLabel={entryLabel}
          index={index}
          count={count}
          onMoveUp={() =>
            dispatch((current) => moveEducation(current, index, index - 1))
          }
          onMoveDown={() =>
            dispatch((current) => moveEducation(current, index, index + 1))
          }
          onRemove={() =>
            dispatch((current) => removeEducation(current, index))
          }
        />
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <TextField
          id={`${idPrefix}-institution`}
          label="Institution"
          value={item.institution}
          maxLength={CV_LIMITS.line}
          placeholder="National Institute of Technology"
          onChange={(value) =>
            dispatch((current) =>
              updateEducation(current, index, { institution: value }),
            )
          }
        />
        <TextField
          id={`${idPrefix}-degree`}
          label="Degree"
          value={item.degree}
          maxLength={CV_LIMITS.line}
          placeholder="B.Tech, Computer Science"
          onChange={(value) =>
            dispatch((current) =>
              updateEducation(current, index, { degree: value }),
            )
          }
        />
        <TextField
          id={`${idPrefix}-location`}
          label="Location"
          value={item.location}
          maxLength={CV_LIMITS.line}
          placeholder="Surathkal, India"
          onChange={(value) =>
            dispatch((current) =>
              updateEducation(current, index, { location: value }),
            )
          }
        />
        <div className="grid grid-cols-2 gap-3">
          <MonthField
            id={`${idPrefix}-start`}
            label="Start"
            optional
            value={item.start ?? ""}
            onChange={(value) =>
              dispatch((current) =>
                updateEducation(current, index, { start: value }),
              )
            }
          />
          <MonthField
            id={`${idPrefix}-end`}
            label="End"
            optional
            value={item.end ?? ""}
            onChange={(value) =>
              dispatch((current) =>
                updateEducation(current, index, { end: value }),
              )
            }
          />
        </div>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor={`${idPrefix}-details`}>Details</Label>
        <Textarea
          id={`${idPrefix}-details`}
          value={item.details}
          maxLength={CV_LIMITS.details}
          rows={3}
          placeholder="Relevant coursework, GPA, thesis — only if it helps."
          onChange={(event) =>
            dispatch((current) =>
              updateEducation(current, index, {
                details: event.target.value,
              }),
            )
          }
        />
      </div>
    </article>
  );
});

/**
 * Education. No "currently studying" checkbox here: unlike a job, a degree with
 * no end month is unambiguous, so `end: null` already means "still there" and a
 * second flag would just create a state that can disagree with the dates.
 *
 * Memoized on the `education` slice + stable `dispatch`.
 */
function EducationSection({ education, dispatch }: Props) {
  const atLimit = education.length >= CV_LIMITS.maxEntries;

  return (
    <EditorSection
      id="cv-education"
      title="Education"
      description="One entry per degree. Keep the coursework line only when it is directly relevant."
      actions={
        <AddButton
          label="Add education"
          onClick={() => dispatch((current) => addEducation(current))}
          disabled={atLimit}
          describedBy={LIMIT_ID}
        />
      }
    >
      <LimitNotice id={LIMIT_ID} show={atLimit}>
        Maximum of {CV_LIMITS.maxEntries} entries reached.
      </LimitNotice>

      {education.length === 0 ? (
        <p className="rounded-lg border border-dashed border-border/60 p-3 text-xs text-muted-foreground">
          No education yet. Include your degree if you have one; skip it cleanly
          if you do not.
        </p>
      ) : (
        <div className="space-y-3">
          {education.map((item, index) => (
            <EducationRow
              key={index}
              item={item}
              index={index}
              count={education.length}
              dispatch={dispatch}
            />
          ))}
        </div>
      )}
    </EditorSection>
  );
}

export default memo(EducationSection);
