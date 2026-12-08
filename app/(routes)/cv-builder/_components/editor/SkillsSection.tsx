"use client";

import { CV_LIMITS, type CvData } from "@/config/cv/types";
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

type Props = {
  data: CvData;
  onChange: (next: CvData) => void;
};

const GROUPS_LIMIT_ID = "cv-skills-groups-limit";

/** Labeled skill groups ("Languages", "Tools"), each a list of short strings. */
export default function SkillsSection({ data, onChange }: Props) {
  const atGroupLimit = data.skills.length >= CV_LIMITS.maxSkillGroups;

  return (
    <EditorSection
      id="cv-skills"
      title="Skills"
      description="Group by kind — languages, frameworks, tools — so the reader can scan for the keyword they came for."
      actions={
        <AddButton
          label="Add group"
          onClick={() => onChange(addSkillGroup(data))}
          disabled={atGroupLimit}
          describedBy={GROUPS_LIMIT_ID}
        />
      }
    >
      <LimitNotice id={GROUPS_LIMIT_ID} show={atGroupLimit}>
        Maximum of {CV_LIMITS.maxSkillGroups} groups reached.
      </LimitNotice>

      {data.skills.length === 0 ? (
        <p className="rounded-lg border border-dashed border-border/60 p-3 text-xs text-muted-foreground">
          No skills yet. List the ones you would be comfortable being
          interviewed on.
        </p>
      ) : (
        <div className="space-y-3">
          {data.skills.map((group, index) => {
            const idPrefix = `cv-skill-group-${index}`;
            const groupLabel = `skill group ${index + 1}`;

            return (
              // Index key, deliberately — see the note in `StringListEditor`.
              // `CvData` has no ids; every input is controlled from `data`, so
              // a reorder updates props on the same DOM node.
              <article
                key={index}
                className="space-y-3 rounded-lg border border-border/50 bg-muted/20 p-3"
              >
                <div className="flex items-end gap-2">
                  <div className="flex-1 space-y-1.5">
                    <Label htmlFor={`${idPrefix}-name`}>Group name</Label>
                    <Input
                      id={`${idPrefix}-name`}
                      value={group.group}
                      maxLength={CV_LIMITS.groupLabel}
                      placeholder="Languages"
                      onChange={(event) =>
                        onChange(
                          updateSkillGroup(data, index, {
                            group: event.target.value,
                          }),
                        )
                      }
                    />
                  </div>
                  <ItemActions
                    itemLabel={groupLabel}
                    index={index}
                    count={data.skills.length}
                    onMoveUp={() =>
                      onChange(moveSkillGroup(data, index, index - 1))
                    }
                    onMoveDown={() =>
                      onChange(moveSkillGroup(data, index, index + 1))
                    }
                    onRemove={() => onChange(removeSkillGroup(data, index))}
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
                    onChange(setSkillItemAt(data, index, itemIndex, value))
                  }
                  onAdd={() => onChange(addSkillItem(data, index))}
                  onRemove={(itemIndex) =>
                    onChange(removeSkillItemAt(data, index, itemIndex))
                  }
                  onMove={(from, to) =>
                    onChange(moveSkillItem(data, index, from, to))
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
