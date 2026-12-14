"use client";

import { memo } from "react";

import { CV_LIMITS, type CvData, type CvSkillGroup } from "@/config/cv/types";
import {
  addSkillGroup,
  addSkillItem,
  moveSkillGroup,
  moveSkillItem,
  removeSkillGroup,
  removeSkillItemAt,
  setSkillItemAt,
  updateSkillGroup,
} from "@/lib/cv/edit";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  AddButton,
  EditorSection,
  ItemActions,
  LimitNotice,
  StringListEditor,
} from "./fields";

type Dispatch = (updater: (current: CvData) => CvData) => void;

type Props = {
  skills: CvSkillGroup[];
  dispatch: Dispatch;
};

const GROUPS_LIMIT_ID = "cv-skills-groups-limit";

type RowProps = {
  group: CvSkillGroup;
  index: number;
  count: number;
  dispatch: Dispatch;
};

/**
 * One skill group.
 *
 * Memoized because `lib/cv/edit.ts` returns untouched groups with their
 * original identity — `patchGroupItems` maps the array and returns the same
 * `group` for every index it did not change — so editing one group skips a
 * re-render of the others. Every handler takes the *updater* form
 * (`dispatch((current) => …)`) rather than closing over a captured `skills`
 * array: a row that an edit did not re-render would otherwise carry the old
 * root in its closures and clobber a sibling's change.
 *
 * Index key, deliberately (see the note in `StringListEditor`): `CvData` has no
 * ids and every input is controlled, so a reorder updates props on the same DOM
 * node.
 */
const SkillGroupRow = memo(function SkillGroupRow({
  group,
  index,
  count,
  dispatch,
}: RowProps) {
  const idPrefix = `cv-skill-group-${index}`;
  const groupLabel = `skill group ${index + 1}`;

  return (
    <article className="space-y-3 rounded-lg border border-border/50 bg-muted/20 p-3">
      <div className="flex items-end gap-2">
        <div className="flex-1 space-y-1.5">
          <Label htmlFor={`${idPrefix}-name`}>Group name</Label>
          <Input
            id={`${idPrefix}-name`}
            value={group.group}
            maxLength={CV_LIMITS.groupLabel}
            placeholder="Languages"
            onChange={(event) =>
              dispatch((current) =>
                updateSkillGroup(current, index, {
                  group: event.target.value,
                }),
              )
            }
          />
        </div>
        <ItemActions
          itemLabel={groupLabel}
          index={index}
          count={count}
          onMoveUp={() =>
            dispatch((current) => moveSkillGroup(current, index, index - 1))
          }
          onMoveDown={() =>
            dispatch((current) => moveSkillGroup(current, index, index + 1))
          }
          onRemove={() =>
            dispatch((current) => removeSkillGroup(current, index))
          }
        />
      </div>

      <StringListEditor
        idPrefix={`${idPrefix}-items`}
        label="Skills"
        items={group.items}
        max={CV_LIMITS.maxSkillsPerGroup}
        maxLength={CV_LIMITS.skillItem}
        addLabel="Add skill"
        itemNoun="skill"
        ariaContext={`Skill group ${index + 1}`}
        placeholder="TypeScript"
        onChange={(itemIndex, value) =>
          dispatch((current) =>
            setSkillItemAt(current, index, itemIndex, value),
          )
        }
        onAdd={() => dispatch((current) => addSkillItem(current, index))}
        onRemove={(itemIndex) =>
          dispatch((current) => removeSkillItemAt(current, index, itemIndex))
        }
        onMove={(from, to) =>
          dispatch((current) => moveSkillItem(current, index, from, to))
        }
      />
    </article>
  );
});

/**
 * Labeled skill groups ("Languages", "Tools"), each a list of short strings.
 * Memoized on the `skills` slice + stable `dispatch`, so it stays put while the
 * user edits a different section.
 */
function SkillsSection({ skills, dispatch }: Props) {
  const atGroupLimit = skills.length >= CV_LIMITS.maxSkillGroups;

  return (
    <EditorSection
      id="cv-skills"
      title="Skills"
      description="Group by kind — languages, frameworks, tools — so the reader can scan for the keyword they came for."
      actions={
        <AddButton
          label="Add group"
          onClick={() => dispatch((current) => addSkillGroup(current))}
          disabled={atGroupLimit}
          describedBy={GROUPS_LIMIT_ID}
        />
      }
    >
      <LimitNotice id={GROUPS_LIMIT_ID} show={atGroupLimit}>
        Maximum of {CV_LIMITS.maxSkillGroups} groups reached.
      </LimitNotice>

      {skills.length === 0 ? (
        <p className="rounded-lg border border-dashed border-border/60 p-3 text-xs text-muted-foreground">
          No skills yet. List the ones you would be comfortable being
          interviewed on.
        </p>
      ) : (
        <div className="space-y-3">
          {skills.map((group, index) => (
            <SkillGroupRow
              key={index}
              group={group}
              index={index}
              count={skills.length}
              dispatch={dispatch}
            />
          ))}
        </div>
      )}
    </EditorSection>
  );
}

export default memo(SkillsSection);
