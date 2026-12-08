"use client";

import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { CV_LIMITS, type CvData } from "@/config/cv/types";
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

type Props = {
  data: CvData;
  onChange: (next: CvData) => void;
};

const LIMIT_ID = "cv-experience-limit";

export default function ExperienceSection({ data, onChange }: Props) {
  const atLimit = data.experience.length >= CV_LIMITS.maxEntries;

  return (
    <EditorSection
      id="cv-experience"
      title="Experience"
      description="Most recent first. Lead each bullet with a verb and put a number in it."
      actions={
        <AddButton
          label="Add experience"
          onClick={() => onChange(addExperience(data))}
          disabled={atLimit}
          describedBy={LIMIT_ID}
        />
      }
    >
      <LimitNotice id={LIMIT_ID} show={atLimit}>
        Maximum of {CV_LIMITS.maxEntries} entries reached.
      </LimitNotice>

      {data.experience.length === 0 ? (
        <p className="rounded-lg border border-dashed border-border/60 p-3 text-xs text-muted-foreground">
          No experience yet. If this is your first role, projects carry more
          weight than an empty section.
        </p>
      ) : (
        <div className="space-y-3">
          {data.experience.map((item, index) => {
            const idPrefix = `cv-experience-${index}`;
            const entryLabel = `experience entry ${index + 1}`;

            return (
              // Index keys, deliberately (see `StringListEditor`): `CvData`
              // entries have no ids, and every control below is fully
              // controlled from `data`, so a reorder changes props on the same
              // DOM node instead of unmounting a focused input.
              <article
                key={index}
                className="space-y-3 rounded-lg border border-border/50 bg-muted/20 p-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                    Experience {index + 1}
                  </h3>
                  <ItemActions
                    itemLabel={entryLabel}
                    index={index}
                    count={data.experience.length}
                    onMoveUp={() =>
                      onChange(moveExperience(data, index, index - 1))
                    }
                    onMoveDown={() =>
                      onChange(moveExperience(data, index, index + 1))
                    }
                    onRemove={() => onChange(removeExperience(data, index))}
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
                      onChange(
                        updateExperience(data, index, { company: value }),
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
                      onChange(updateExperience(data, index, { role: value }))
                    }
                  />
                  <TextField
                    id={`${idPrefix}-location`}
                    label="Location"
                    value={item.location}
                    maxLength={CV_LIMITS.line}
                    placeholder="Bengaluru, India"
                    onChange={(value) =>
                      onChange(
                        updateExperience(data, index, { location: value }),
                      )
                    }
                  />
                  <div className="grid grid-cols-2 gap-3">
                    <MonthField
                      id={`${idPrefix}-start`}
                      label="Start"
                      value={item.start}
                      onChange={(value) =>
                        onChange(
                          updateExperience(data, index, { start: value }),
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
                        onChange(
                          updateExperience(data, index, {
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
                      onChange(
                        updateExperience(data, index, {
                          current: checked === true,
                        }),
                      )
                    }
                  />
                  <Label htmlFor={`${idPrefix}-current`}>
                    I currently work here
                  </Label>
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
                    onChange(
                      setBulletAt(
                        data,
                        "experience",
                        index,
                        bulletIndex,
                        value,
                      ),
                    )
                  }
                  onAdd={() => onChange(addBullet(data, "experience", index))}
                  onRemove={(bulletIndex) =>
                    onChange(
                      removeBulletAt(data, "experience", index, bulletIndex),
                    )
                  }
                  onMove={(from, to) =>
                    onChange(moveBullet(data, "experience", index, from, to))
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
