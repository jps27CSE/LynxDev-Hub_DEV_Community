"use client";

import { memo } from "react";

import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import {
  CV_LIMITS,
  type CvData,
  type CvExperienceItem,
} from "@/config/cv/types";
import {
  addBullet,
  addExperience,
  moveBullet,
  moveExperience,
  removeBulletAt,
  removeExperience,
  setBulletAt,
  updateExperience,
} from "@/lib/cv/edit";
import {
  AddButton,
  EditorSection,
  ItemActions,
  LimitNotice,
  MonthField,
  StringListEditor,
  TextField,
} from "./fields";

type Dispatch = (updater: (current: CvData) => CvData) => void;

type Props = {
  experience: CvExperienceItem[];
  dispatch: Dispatch;
};

const LIMIT_ID = "cv-experience-limit";

type RowProps = {
  item: CvExperienceItem;
  index: number;
  count: number;
  dispatch: Dispatch;
};

/**
 * One experience entry.
 *
 * Memoized because `updateExperience` maps the array and returns the original
 * `item` for every index it did not touch (pinned by
 * `tests/cv-edit.test.ts` → "unchanged branches keep identity"), so typing in
 * one job leaves the others with an unchanged prop and skips their render. The
 * cost the review measured was exactly this: every keystroke re-rendered every
 * entry, and at 24 entries that was ~466 ms.
 *
 * Handlers use the updater form on purpose. A row that did not re-render still
 * runs its callbacks, and if those closed over the old root `data`, editing
 * section B after typing in section A would apply B's patch to a stale
 * document and silently discard A's edit. `dispatch` reads the current value
 * from a ref instead.
 *
 * Index key, deliberately (see `StringListEditor`): `CvData` entries have no
 * ids, and every control here is fully controlled, so a reorder changes props
 * on the same DOM node instead of unmounting a focused input.
 */
const ExperienceRow = memo(function ExperienceRow({
  item,
  index,
  count,
  dispatch,
}: RowProps) {
  const idPrefix = `cv-experience-${index}`;
  const entryLabel = `experience entry ${index + 1}`;

  return (
    <article className="space-y-3 rounded-lg border border-border/50 bg-muted/20 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
          Experience {index + 1}
        </h3>
        <ItemActions
          itemLabel={entryLabel}
          index={index}
          count={count}
          onMoveUp={() =>
            dispatch((current) => moveExperience(current, index, index - 1))
          }
          onMoveDown={() =>
            dispatch((current) => moveExperience(current, index, index + 1))
          }
          onRemove={() =>
            dispatch((current) => removeExperience(current, index))
          }
        />
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <TextField
          id={`${idPrefix}-company`}
          label="Company"
          value={item.company}
          maxLength={CV_LIMITS.line}
          placeholder="Fintrail Payments"
          onChange={(value) =>
            dispatch((current) =>
              updateExperience(current, index, { company: value }),
            )
          }
        />
        <TextField
          id={`${idPrefix}-role`}
          label="Role"
          value={item.role}
          maxLength={CV_LIMITS.line}
          placeholder="Backend Engineer"
          onChange={(value) =>
            dispatch((current) =>
              updateExperience(current, index, { role: value }),
            )
          }
        />
        <TextField
          id={`${idPrefix}-location`}
          label="Location"
          value={item.location}
          maxLength={CV_LIMITS.line}
          placeholder="Bengaluru, India"
          onChange={(value) =>
            dispatch((current) =>
              updateExperience(current, index, { location: value }),
            )
          }
        />
        <div className="grid grid-cols-2 gap-3">
          <MonthField
            id={`${idPrefix}-start`}
            label="Start"
            value={item.start}
            onChange={(value) =>
              dispatch((current) =>
                updateExperience(current, index, { start: value }),
              )
            }
          />
          <MonthField
            id={`${idPrefix}-end`}
            label="End"
            optional
            value={item.end ?? ""}
            disabled={item.current}
            onChange={(value) =>
              dispatch((current) =>
                updateExperience(current, index, {
                  end: value === "" ? null : value,
                }),
              )
            }
          />
        </div>
      </div>

      <div className="flex items-center gap-2">
        <Checkbox
          id={`${idPrefix}-current`}
          checked={item.current}
          onCheckedChange={(checked) =>
            dispatch((current) =>
              updateExperience(current, index, {
                current: checked === true,
              }),
            )
          }
        />
        <Label htmlFor={`${idPrefix}-current`}>I currently work here</Label>
      </div>

      <StringListEditor
        idPrefix={`${idPrefix}-bullets`}
        label="Bullets"
        items={item.bullets}
        max={CV_LIMITS.maxBullets}
        maxLength={CV_LIMITS.bullet}
        addLabel="Add bullet"
        itemNoun="bullet"
        ariaContext={`Experience ${index + 1}`}
        placeholder="Cut p95 checkout latency from 480 ms to 120 ms by …"
        hint="One achievement per bullet. Lead with a verb and include a number."
        onChange={(bulletIndex, value) =>
          dispatch((current) =>
            setBulletAt(current, "experience", index, bulletIndex, value),
          )
        }
        onAdd={() =>
          dispatch((current) => addBullet(current, "experience", index))
        }
        onRemove={(bulletIndex) =>
          dispatch((current) =>
            removeBulletAt(current, "experience", index, bulletIndex),
          )
        }
        onMove={(from, to) =>
          dispatch((current) =>
            moveBullet(current, "experience", index, from, to),
          )
        }
      />
    </article>
  );
});

/**
 * Experience. Memoized on the `experience` slice + stable `dispatch`, so it
 * stays put while the user edits a different section.
 */
function ExperienceSection({ experience, dispatch }: Props) {
  const atLimit = experience.length >= CV_LIMITS.maxEntries;

  return (
    <EditorSection
      id="cv-experience"
      title="Experience"
      description="Most recent first. Lead each bullet with a verb and put a number in it."
      actions={
        <AddButton
          label="Add experience"
          onClick={() => dispatch((current) => addExperience(current))}
          disabled={atLimit}
          describedBy={LIMIT_ID}
        />
      }
    >
      <LimitNotice id={LIMIT_ID} show={atLimit}>
        Maximum of {CV_LIMITS.maxEntries} entries reached.
      </LimitNotice>

      {experience.length === 0 ? (
        <p className="rounded-lg border border-dashed border-border/60 p-3 text-xs text-muted-foreground">
          No experience yet. If this is your first role, projects carry more
          weight than an empty section.
        </p>
      ) : (
        <div className="space-y-3">
          {experience.map((item, index) => (
            <ExperienceRow
              key={index}
              item={item}
              index={index}
              count={experience.length}
              dispatch={dispatch}
            />
          ))}
        </div>
      )}
    </EditorSection>
  );
}

export default memo(ExperienceSection);
