"use client";

/**
 * Shared form primitives for the CV editor.
 *
 * These exist so the seven section files do not each reinvent a label/input
 * pair, a month control, or a row of reorder buttons — and so the
 * accessibility rules (a real `<label htmlFor>`, `aria-label` on icon-only
 * buttons, a visible reason when a control is disabled) are written once.
 *
 * Every field is controlled from `CvData`: no component here keeps its own
 * draft state. That is what makes the 500 ms autosave snapshot and the live
 * preview the same value, instead of a copy that can drift.
 */

import type { ReactNode } from "react";
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { isValidMonth } from "@/lib/cv/dates";
import { cn } from "@/lib/utils";

// ---------------------------------------------------------------------------
// Section shell
// ---------------------------------------------------------------------------

type EditorSectionProps = {
  /** Used for the heading id; must be unique on the page. */
  id: string;
  title: string;
  description?: string;
  actions?: ReactNode;
  children: ReactNode;
};

/** One `<section aria-labelledby>` card: heading, lede, actions, fields. */
export function EditorSection({
  id,
  title,
  description,
  actions,
  children,
}: EditorSectionProps) {
  return (
    <section
      id={id}
      // Programmatically focusable so a section-level review finding
      // ("no projects yet", "too few skills") can move focus here, not just
      // scroll. `-1` keeps it out of the tab order.
      tabIndex={-1}
      aria-labelledby={`${id}-heading`}
      className="space-y-4 rounded-xl border border-border/60 bg-card p-4 sm:p-5 outline-none"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <h2 id={`${id}-heading`} className="text-sm font-semibold">
            {title}
          </h2>
          {description ? (
            <p className="max-w-prose text-xs text-muted-foreground">
              {description}
            </p>
          ) : null}
        </div>
        {actions}
      </div>
      {children}
    </section>
  );
}

// ---------------------------------------------------------------------------
// Fields
// ---------------------------------------------------------------------------

type TextFieldProps = {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  maxLength: number;
  placeholder?: string;
  /**
   * `email`/`url`/`tel` are hints for the on-screen keyboard, not a gate: the
   * form has no submit step and `lib/cv/serialize.ts` is the authority. The
   * renderer also accepts a domain without a scheme.
   */
  type?: "text" | "email" | "tel" | "url";
  hint?: string;
  className?: string;
};

export function TextField({
  id,
  label,
  value,
  onChange,
  maxLength,
  placeholder,
  type = "text",
  hint,
  className,
}: TextFieldProps) {
  const hintId = hint ? `${id}-hint` : undefined;

  return (
    <div className={cn("space-y-1.5", className)}>
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        type={type}
        value={value}
        maxLength={maxLength}
        placeholder={placeholder}
        aria-describedby={hintId}
        onChange={(event) => onChange(event.target.value)}
      />
      {hint ? (
        <p id={hintId} className="text-xs text-muted-foreground">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

type MonthFieldProps = {
  id: string;
  label: string;
  /** `""` means "no month chosen"; the stored value is `YYYY-MM` or `null`. */
  value: string;
  onChange: (value: string) => void;
  optional?: boolean;
  disabled?: boolean;
  className?: string;
};

/**
 * A month control backed by a native `<input type="month">`.
 *
 * The native control's value is already `YYYY-MM` or `""` — the two states the
 * data model stores — so no `Date` is ever constructed from it and the
 * UTC-month-shift bug in `config/cv/types.ts` cannot occur. Browsers without
 * `month` support (Firefox desktop) fall back to a text input, where the user
 * types `YYYY-MM` directly; `isValidMonth` gives that case advisory feedback.
 * Nothing blocks typing, and nothing here throws away an intermediate value.
 */
export function MonthField({
  id,
  label,
  value,
  onChange,
  optional = false,
  disabled = false,
  className,
}: MonthFieldProps) {
  const invalid = value !== "" && !isValidMonth(value);
  // A required month that is blank is the one state that makes the whole CV
  // unsaveable (see `isCvSavable`). Saying so next to the field is the only
  // way the "not saved" indicator has something to point at.
  const missing = !optional && value === "";
  const hint = invalid
    ? "Use the month picker format, YYYY-MM (e.g. 2024-03)."
    : missing
      ? "Required — this role needs a start month."
      : null;
  const hintId = `${id}-hint`;

  return (
    <div className={cn("space-y-1.5", className)}>
      <Label htmlFor={id}>
        {label}
        {optional ? (
          <span className="font-normal text-muted-foreground">(optional)</span>
        ) : null}
      </Label>
      <Input
        id={id}
        type="month"
        value={value}
        disabled={disabled}
        aria-invalid={invalid || missing || undefined}
        aria-describedby={hint ? hintId : undefined}
        onChange={(event) => onChange(event.target.value)}
      />
      {hint ? (
        <p
          id={hintId}
          className={cn(
            "text-xs",
            invalid || missing
              ? "text-amber-600 dark:text-amber-400"
              : "text-muted-foreground",
          )}
        >
          {hint}
        </p>
      ) : null}
    </div>
  );
}

type AddButtonProps = {
  label: string;
  onClick: () => void;
  disabled: boolean;
  /** Id of the visible "limit reached" note, so the reason is announced. */
  describedBy?: string;
};

export function AddButton({
  label,
  onClick,
  disabled,
  describedBy,
}: AddButtonProps) {
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      onClick={onClick}
      disabled={disabled}
      aria-describedby={disabled ? describedBy : undefined}
    >
      <Plus />
      {label}
    </Button>
  );
}

/** The visible counterpart of a disabled Add button. */
export function LimitNotice({
  id,
  show,
  children,
}: {
  id: string;
  show: boolean;
  children: ReactNode;
}) {
  if (!show) return null;

  return (
    <p id={id} className="text-xs text-muted-foreground">
      {children}
    </p>
  );
}

// ---------------------------------------------------------------------------
// Row actions
// ---------------------------------------------------------------------------

type ItemActionsProps = {
  /** e.g. "experience entry 2" — used verbatim in the aria-labels. */
  itemLabel: string;
  index: number;
  count: number;
  onMoveUp: () => void;
  onMoveDown: () => void;
  onRemove: () => void;
};

/**
 * Reorder/remove controls for one row. Real buttons, real labels: an icon-only
 * button with no accessible name is invisible to a screen reader and to the
 * keyboard user tabbing across a form this long.
 */
export function ItemActions({
  itemLabel,
  index,
  count,
  onMoveUp,
  onMoveDown,
  onRemove,
}: ItemActionsProps) {
  return (
    <div className="flex items-center gap-1">
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        aria-label={`Move ${itemLabel} up`}
        disabled={index === 0}
        onClick={onMoveUp}
      >
        <ArrowUp />
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        aria-label={`Move ${itemLabel} down`}
        disabled={index >= count - 1}
        onClick={onMoveDown}
      >
        <ArrowDown />
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        className="text-muted-foreground hover:text-destructive"
        aria-label={`Remove ${itemLabel}`}
        onClick={onRemove}
      >
        <Trash2 />
      </Button>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Repeating string list (skills, bullets, tech, extras items)
// ---------------------------------------------------------------------------

type StringListEditorProps = {
  idPrefix: string;
  /** Visible group label, e.g. "Bullets". */
  label: string;
  items: string[];
  max: number;
  maxLength: number;
  addLabel: string;
  /** Used in "Maximum of N bullets reached" and per-row aria-labels. */
  itemNoun: string;
  /**
   * Spoken prefix that ties a row to its parent entry — "Experience 2", "Skill
   * group 1". Without it every entry's fields are all named "Bullets 1", and a
   * screen-reader user cannot tell which job they are editing.
   */
  ariaContext?: string;
  placeholder: string;
  hint?: string;
  onChange: (index: number, value: string) => void;
  onAdd: () => void;
  onRemove: (index: number) => void;
  onMove: (from: number, to: number) => void;
};

/**
 * One text input per list item — one bullet, one skill, one technology — never
 * a newline-blobbed textarea. The array *is* the storage shape, so splitting
 * text on save would have to guess, and a bullet containing a colon or an
 * em dash would survive while a pasted multi-line bullet would silently
 * become two.
 */
export function StringListEditor({
  idPrefix,
  label,
  items,
  max,
  maxLength,
  addLabel,
  itemNoun,
  ariaContext,
  placeholder,
  hint,
  onChange,
  onAdd,
  onRemove,
  onMove,
}: StringListEditorProps) {
  const labelId = `${idPrefix}-label`;
  const limitId = `${idPrefix}-limit`;
  const atLimit = items.length >= max;

  return (
    <div role="group" aria-labelledby={labelId} className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p id={labelId} className="text-sm font-medium">
          {label}
        </p>
        <AddButton
          label={addLabel}
          onClick={onAdd}
          disabled={atLimit}
          describedBy={limitId}
        />
      </div>

      <LimitNotice id={limitId} show={atLimit}>
        Maximum of {max} {itemNoun} reached. Remove one to add another.
      </LimitNotice>

      {items.length === 0 ? (
        <p className="text-xs text-muted-foreground">
          None yet — use {addLabel.toLowerCase()} to start.
        </p>
      ) : (
        <ul className="space-y-2">
          {items.map((item, index) => {
            // Index keys: `CvData` has no item ids, and every input is fully
            // controlled from `data`. React keeps the same DOM node for a slot
            // across a reorder, so a move updates props instead of unmounting
            // the focused field; the value follows the item because it lives
            // in the array, not in the component.
            const rowLabel = `${ariaContext ? `${ariaContext} ` : ""}${itemNoun} ${index + 1}`;
            return (
              <li key={index} className="flex items-start gap-2">
                <Input
                  id={`${idPrefix}-item-${index}`}
                  className="flex-1"
                  value={item}
                  maxLength={maxLength}
                  placeholder={placeholder}
                  aria-label={rowLabel}
                  onChange={(event) => onChange(index, event.target.value)}
                />
                <ItemActions
                  itemLabel={rowLabel}
                  index={index}
                  count={items.length}
                  onMoveUp={() => onMove(index, index - 1)}
                  onMoveDown={() => onMove(index, index + 1)}
                  onRemove={() => onRemove(index)}
                />
              </li>
            );
          })}
        </ul>
      )}

      {hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  );
}
