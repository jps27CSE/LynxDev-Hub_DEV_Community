"use client";

import { memo } from "react";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { CV_LIMITS, type CvData, type CvExtraGroup } from "@/config/cv/types";
import {
  addExtraGroup,
  addExtraItem,
  moveExtraGroup,
  moveExtraItem,
  removeExtraGroup,
  removeExtraItemAt,
  setExtraItemAt,
  updateExtraGroup,
} from "@/lib/cv/edit";
import {
  AddButton,
  EditorSection,
  ItemActions,
  LimitNotice,
  StringListEditor,
} from "./fields";

type Dispatch = (updater: (current: CvData) => CvData) => void;

type Props = {
  extras: CvExtraGroup[];
  dispatch: Dispatch;
};

const GROUPS_LIMIT_ID = "cv-extras-groups-limit";

type RowProps = {
  group: CvExtraGroup;
  index: number;
  count: number;
  dispatch: Dispatch;
};

/**
 * One extras group.
 *
 * Memoized because `patchGroupItems` returns the original `group` for every
 * index it did not change, so editing one group skips the others. Handlers take
 * the updater form so an un-re-rendered row still applies its patch to the
 * current document rather than a stale root.
 *
 * Index key, deliberately (see the note in `StringListEditor`).
 */
const ExtraGroupRow = memo(function ExtraGroupRow({
  group,
  index,
  count,
  dispatch,
}: RowProps) {
  const idPrefix = `cv-extra-group-${index}`;
  const groupLabel = `extras group ${index + 1}`;

  return (
    <article className="space-y-3 rounded-lg border border-border/50 bg-muted/20 p-3">
      <div className="flex items-end gap-2">
        <div className="flex-1 space-y-1.5">
          <Label htmlFor={`${idPrefix}-label`}>Group label</Label>
          <Input
            id={`${idPrefix}-label`}
            value={group.label}
            maxLength={CV_LIMITS.groupLabel}
            placeholder="Certifications"
            onChange={(event) =>
              dispatch((current) =>
                updateExtraGroup(current, index, {
                  label: event.target.value,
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
            dispatch((current) => moveExtraGroup(current, index, index - 1))
          }
          onMoveDown={() =>
            dispatch((current) => moveExtraGroup(current, index, index + 1))
          }
          onRemove={() =>
            dispatch((current) => removeExtraGroup(current, index))
          }
        />
      </div>

      <StringListEditor
        idPrefix={`${idPrefix}-items`}
        label="Items"
        items={group.items}
        max={CV_LIMITS.maxExtraItems}
        maxLength={CV_LIMITS.line}
        addLabel="Add item"
        itemNoun="item"
        ariaContext={`Extras group ${index + 1}`}
        placeholder="AWS Certified Solutions Architect — Associate (2024)"
        onChange={(itemIndex, value) =>
          dispatch((current) =>
            setExtraItemAt(current, index, itemIndex, value),
          )
        }
        onAdd={() => dispatch((current) => addExtraItem(current, index))}
        onRemove={(itemIndex) =>
          dispatch((current) => removeExtraItemAt(current, index, itemIndex))
        }
        onMove={(from, to) =>
          dispatch((current) => moveExtraItem(current, index, from, to))
        }
      />
    </article>
  );
});

/**
 * Free-form labeled lists: Awards, Certifications, Publications, Open Source.
 * Memoized on the `extras` slice + stable `dispatch`.
 */
function ExtrasSection({ extras, dispatch }: Props) {
  const atGroupLimit = extras.length >= CV_LIMITS.maxExtraGroups;

  return (
    <EditorSection
      id="cv-extras"
      title="Extras"
      description="Anything that does not fit above — awards, certifications, talks, open-source work. One line each."
      actions={
        <AddButton
          label="Add group"
          onClick={() => dispatch((current) => addExtraGroup(current))}
          disabled={atGroupLimit}
          describedBy={GROUPS_LIMIT_ID}
        />
      }
    >
      <LimitNotice id={GROUPS_LIMIT_ID} show={atGroupLimit}>
        Maximum of {CV_LIMITS.maxExtraGroups} groups reached.
      </LimitNotice>

      {extras.length === 0 ? (
        <p className="rounded-lg border border-dashed border-border/60 p-3 text-xs text-muted-foreground">
          Nothing here yet. Empty is fine — leave it out rather than padding it.
        </p>
      ) : (
        <div className="space-y-3">
          {extras.map((group, index) => (
            <ExtraGroupRow
              key={index}
              group={group}
              index={index}
              count={extras.length}
              dispatch={dispatch}
            />
          ))}
        </div>
      )}
    </EditorSection>
  );
}

export default memo(ExtrasSection);
