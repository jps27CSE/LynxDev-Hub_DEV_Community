"use client";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { CV_LIMITS, type CvData } from "@/config/cv/types";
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

type Props = {
  data: CvData;
  onChange: (next: CvData) => void;
};

const GROUPS_LIMIT_ID = "cv-extras-groups-limit";

/** Free-form labeled lists: Awards, Certifications, Publications, Open Source. */
export default function ExtrasSection({ data, onChange }: Props) {
  const atGroupLimit = data.extras.length >= CV_LIMITS.maxExtraGroups;

  return (
    <EditorSection
      id="cv-extras"
      title="Extras"
      description="Anything that does not fit above — awards, certifications, talks, open-source work. One line each."
      actions={
        <AddButton
          label="Add group"
          onClick={() => onChange(addExtraGroup(data))}
          disabled={atGroupLimit}
          describedBy={GROUPS_LIMIT_ID}
        />
      }
    >
      <LimitNotice id={GROUPS_LIMIT_ID} show={atGroupLimit}>
        Maximum of {CV_LIMITS.maxExtraGroups} groups reached.
      </LimitNotice>

      {data.extras.length === 0 ? (
        <p className="rounded-lg border border-dashed border-border/60 p-3 text-xs text-muted-foreground">
          Nothing here yet. Empty is fine — leave it out rather than padding it.
        </p>
      ) : (
        <div className="space-y-3">
          {data.extras.map((group, index) => {
            const idPrefix = `cv-extra-group-${index}`;
            const groupLabel = `extras group ${index + 1}`;

            return (
              // Index key, deliberately — see the note in `StringListEditor`.
              <article
                key={index}
                className="space-y-3 rounded-lg border border-border/50 bg-muted/20 p-3"
              >
                <div className="flex items-end gap-2">
                  <div className="flex-1 space-y-1.5">
                    <Label htmlFor={`${idPrefix}-label`}>Group label</Label>
                    <Input
                      id={`${idPrefix}-label`}
                      value={group.label}
                      maxLength={CV_LIMITS.groupLabel}
                      placeholder="Certifications"
                      onChange={(event) =>
                        onChange(
                          updateExtraGroup(data, index, {
                            label: event.target.value,
                          }),
                        )
                      }
                    />
                  </div>
                  <ItemActions
                    itemLabel={groupLabel}
                    index={index}
                    count={data.extras.length}
                    onMoveUp={() =>
                      onChange(moveExtraGroup(data, index, index - 1))
                    }
                    onMoveDown={() =>
                      onChange(moveExtraGroup(data, index, index + 1))
                    }
                    onRemove={() => onChange(removeExtraGroup(data, index))}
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
                    onChange(setExtraItemAt(data, index, itemIndex, value))
                  }
                  onAdd={() => onChange(addExtraItem(data, index))}
                  onRemove={(itemIndex) =>
                    onChange(removeExtraItemAt(data, index, itemIndex))
                  }
                  onMove={(from, to) =>
                    onChange(moveExtraItem(data, index, from, to))
                  }
                />
              </article>
            );
          })}
        </div>
      )}
    </EditorSection>
  );
}
