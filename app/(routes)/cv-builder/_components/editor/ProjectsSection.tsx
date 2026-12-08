"use client";

import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { CV_LIMITS, type CvData } from "@/config/cv/types";
import {
  addBullet,
  addProject,
  addTech,
  moveBullet,
  moveProject,
  moveTech,
  removeBulletAt,
  removeProject,
  removeTechAt,
  setBulletAt,
  setTechAt,
  updateProject,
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

const LIMIT_ID = "cv-projects-limit";

/**
 * Projects. Both months are optional here (unlike experience, where a start is
 * required), because a side project often has no recorded dates — the schema
 * models that as `null`, not as a blank month.
 */
export default function ProjectsSection({ data, onChange }: Props) {
  const atLimit = data.projects.length >= CV_LIMITS.maxEntries;

  return (
    <EditorSection
      id="cv-projects"
      title="Projects"
      description="Two or three that you can talk about in depth. Say what it does, what you built, and the result."
      actions={
        <AddButton
          label="Add project"
          onClick={() => onChange(addProject(data))}
          disabled={atLimit}
          describedBy={LIMIT_ID}
        />
      }
    >
      <LimitNotice id={LIMIT_ID} show={atLimit}>
        Maximum of {CV_LIMITS.maxEntries} entries reached.
      </LimitNotice>

      {data.projects.length === 0 ? (
        <p className="rounded-lg border border-dashed border-border/60 p-3 text-xs text-muted-foreground">
          No projects yet. A project with real numbers can beat a weak
          internship, so this section is worth filling.
        </p>
      ) : (
        <div className="space-y-3">
          {data.projects.map((item, index) => {
            const idPrefix = `cv-project-${index}`;
            const entryLabel = `project ${index + 1}`;
            const hasTech = item.tech.length > 0;

            return (
              // Index key, deliberately — see the note in `StringListEditor`.
              <article
                key={index}
                className="space-y-3 rounded-lg border border-border/50 bg-muted/20 p-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                    Project {index + 1}
                  </h3>
                  <ItemActions
                    itemLabel={entryLabel}
                    index={index}
                    count={data.projects.length}
                    onMoveUp={() =>
                      onChange(moveProject(data, index, index - 1))
                    }
                    onMoveDown={() =>
                      onChange(moveProject(data, index, index + 1))
                    }
                    onRemove={() => onChange(removeProject(data, index))}
                  />
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <TextField
                    id={`${idPrefix}-name`}
                    label="Name"
                    value={item.name}
                    maxLength={CV_LIMITS.line}
                    placeholder="Queuehound"
                    onChange={(value) =>
                      onChange(updateProject(data, index, { name: value }))
                    }
                  />
                  <TextField
                    id={`${idPrefix}-link`}
                    label="Link"
                    type="url"
                    value={item.link}
                    maxLength={CV_LIMITS.url}
                    placeholder="github.com/you/queuehound"
                    onChange={(value) =>
                      onChange(updateProject(data, index, { link: value }))
                    }
                  />
                  <div className="grid grid-cols-2 gap-3">
                    <MonthField
                      id={`${idPrefix}-start`}
                      label="Start"
                      optional
                      value={item.start ?? ""}
                      onChange={(value) =>
                        onChange(updateProject(data, index, { start: value }))
                      }
                    />
                    <MonthField
                      id={`${idPrefix}-end`}
                      label="End"
                      optional
                      value={item.end ?? ""}
                      disabled={item.current}
                      onChange={(value) =>
                        onChange(updateProject(data, index, { end: value }))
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
                        updateProject(data, index, {
                          current: checked === true,
                        }),
                      )
                    }
                  />
                  <Label htmlFor={`${idPrefix}-current`}>
                    I still work on this
                  </Label>
                </div>

                <StringListEditor
                  idPrefix={`${idPrefix}-tech`}
                  label="Tech"
                  items={item.tech}
                  max={CV_LIMITS.maxSkillsPerGroup}
                  maxLength={CV_LIMITS.skillItem}
                  addLabel="Add tech"
                  itemNoun="technology"
                  ariaContext={`Project ${index + 1}`}
                  placeholder="TypeScript"
                  onChange={(techIndex, value) =>
                    onChange(setTechAt(data, index, techIndex, value))
                  }
                  onAdd={() => onChange(addTech(data, index))}
                  onRemove={(techIndex) =>
                    onChange(removeTechAt(data, index, techIndex))
                  }
                  onMove={(from, to) =>
                    onChange(moveTech(data, index, from, to))
                  }
                />

                <StringListEditor
                  idPrefix={`${idPrefix}-bullets`}
                  label="Bullets"
                  items={item.bullets}
                  max={CV_LIMITS.maxBullets}
                  maxLength={CV_LIMITS.bullet}
                  addLabel="Add bullet"
                  itemNoun="bullet"
                  ariaContext={`Project ${index + 1}`}
                  placeholder="Built a retry queue that cut duplicate webhook deliveries to 0.1%"
                  hint={
                    hasTech
                      ? undefined
                      : "One achievement per bullet. Lead with a verb and include a number."
                  }
                  onChange={(bulletIndex, value) =>
                    onChange(
                      setBulletAt(data, "projects", index, bulletIndex, value),
                    )
                  }
                  onAdd={() => onChange(addBullet(data, "projects", index))}
                  onRemove={(bulletIndex) =>
                    onChange(
                      removeBulletAt(data, "projects", index, bulletIndex),
                    )
                  }
                  onMove={(from, to) =>
                    onChange(moveBullet(data, "projects", index, from, to))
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
