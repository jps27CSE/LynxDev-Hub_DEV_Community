"use client";

import { useMemo, useRef, useState } from "react";
import { Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  MAX_PROFILE_SKILLS,
  SKILL_CATEGORIES,
  isSameSkill,
  suggestSkills,
} from "@/config/skills";

export type SkillInputProps = {
  skills: string[];
  onChange: (skills: string[]) => void;
};

const CATEGORY_LABELS = new Map(
  SKILL_CATEGORIES.map((category) => [category.id, category.label]),
);

const LISTBOX_ID = "profile-skill-listbox";

function optionId(index: number): string {
  return `profile-skill-option-${index}`;
}

export default function SkillInput({ skills, onChange }: SkillInputProps) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const wrapperRef = useRef<HTMLDivElement>(null);

  const atCapacity = skills.length >= MAX_PROFILE_SKILLS;

  const suggestions = useMemo(
    () => suggestSkills(query, skills, 8),
    [query, skills],
  );

  const closeList = () => {
    setOpen(false);
    setActiveIndex(-1);
  };

  const addSkill = (rawName: string) => {
    const trimmed = rawName.trim();
    if (!trimmed) return;
    if (skills.length >= MAX_PROFILE_SKILLS) return;
    if (skills.some((skill) => isSameSkill(skill, trimmed))) return;
    onChange([...skills, trimmed]);
    setQuery("");
    setActiveIndex(-1);
  };

  const removeSkill = (skillToRemove: string) => {
    onChange(skills.filter((skill) => skill !== skillToRemove));
  };

  const moveActive = (direction: 1 | -1) => {
    if (suggestions.length === 0) return;
    setOpen(true);
    setActiveIndex((current) => {
      if (current < 0) return direction === 1 ? 0 : suggestions.length - 1;
      return (current + direction + suggestions.length) % suggestions.length;
    });
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    switch (event.key) {
      case "ArrowDown":
        event.preventDefault();
        moveActive(1);
        break;
      case "ArrowUp":
        event.preventDefault();
        moveActive(-1);
        break;
      case "Enter": {
        event.preventDefault();
        const active = open ? suggestions[activeIndex] : undefined;
        if (active) {
          addSkill(active.name);
        } else {
          addSkill(query);
        }
        break;
      }
      case "Escape":
        closeList();
        break;
      case "Tab":
        closeList();
        break;
      default:
        break;
    }
  };

  const handleBlur = (event: React.FocusEvent<HTMLDivElement>) => {
    const next = event.relatedTarget as Node | null;
    if (next && wrapperRef.current?.contains(next)) return;
    closeList();
  };

  const trimmedQuery = query.trim();
  const showCustomHint = trimmedQuery.length > 0 && suggestions.length === 0;

  return (
    <div ref={wrapperRef} className="mt-3" onBlur={handleBlur}>
      <div className="relative">
        <div className="flex items-center gap-2">
          <input
            type="text"
            role="combobox"
            aria-autocomplete="list"
            aria-expanded={open}
            aria-controls={LISTBOX_ID}
            aria-activedescendant={
              open && activeIndex >= 0 ? optionId(activeIndex) : undefined
            }
            value={query}
            maxLength={255}
            onChange={(event) => {
              setQuery(event.target.value);
              setOpen(true);
              setActiveIndex(-1);
            }}
            onFocus={() => setOpen(true)}
            onKeyDown={handleKeyDown}
            className="flex-1 px-3 py-2 rounded-lg border border-border/50 bg-background text-sm text-foreground outline-none focus:border-primary/30 transition-colors"
            placeholder="Search or add a skill..."
          />
          <Button
            variant="outline"
            size="sm"
            type="button"
            onClick={() => addSkill(query)}
            disabled={atCapacity || trimmedQuery.length === 0}
            className="gap-1 shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            Add
          </Button>
        </div>

        {open ? (
          <div
            id={LISTBOX_ID}
            role="listbox"
            className="absolute left-0 right-0 top-full mt-1 z-20 max-h-64 overflow-y-auto rounded-xl border border-border bg-popover p-1 shadow-lg"
          >
            {suggestions.map((suggestion, index) => (
              <button
                key={suggestion.name}
                id={optionId(index)}
                type="button"
                role="option"
                aria-selected={index === activeIndex}
                onMouseDown={(event) => event.preventDefault()}
                onMouseEnter={() => setActiveIndex(index)}
                onClick={() => addSkill(suggestion.name)}
                className={`flex w-full items-center justify-between gap-2 rounded-lg px-3 py-1.5 text-left text-sm transition-colors ${
                  index === activeIndex
                    ? "bg-accent text-accent-foreground"
                    : "text-foreground hover:bg-accent/60"
                }`}
              >
                <span>{suggestion.name}</span>
                <span className="text-xs text-muted-foreground">
                  {CATEGORY_LABELS.get(suggestion.category) ??
                    suggestion.category}
                </span>
              </button>
            ))}
            {showCustomHint ? (
              <p className="px-3 py-2 text-xs text-muted-foreground">
                Press Enter to add “{trimmedQuery}” as a custom skill.
              </p>
            ) : null}
          </div>
        ) : null}
      </div>

      {atCapacity ? (
        <p className="mt-2 text-xs text-muted-foreground">
          You can add up to {MAX_PROFILE_SKILLS} skills.
        </p>
      ) : null}

      {skills.length > 0 ? (
        <div className="flex flex-wrap gap-2 mt-3">
          {skills.map((skill) => (
            <span
              key={skill}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-border/50 bg-background text-xs font-medium"
            >
              {skill}
              <button
                type="button"
                aria-label={`Remove ${skill}`}
                onClick={() => removeSkill(skill)}
                className="text-muted-foreground hover:text-foreground transition-colors"
              >
                <X className="w-3 h-3" />
              </button>
            </span>
          ))}
        </div>
      ) : (
        <p className="text-xs text-muted-foreground mt-3">
          No skills added yet. Add your technical skills above.
        </p>
      )}
    </div>
  );
}
