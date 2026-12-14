/**
 * @file
 *
 * Immutable updates for the CV editor (plan `30-cv-builder.md` §4 Task 4).
 *
 * The editor is a form over one {@link CvData} object. Every keystroke has to
 * produce a new value without touching the old one, because the same object is
 * the autosave snapshot and the live preview's props. Doing that inline —
 * `setData({ ...data, experience: data.experience.map(...) })` — is what turns
 * a form file into an unreadable pile of array surgery, and the one bug it
 * always produces is a mutation that skips React's re-render.
 *
 * So all of it lives here: pure functions, no React, no DOM, no storage, no
 * logging, no `Date`. Every function returns either a new object or — for a
 * no-op (out-of-range index, collection already at its limit, unchanged value)
 * — the exact reference it was given. Inputs are never mutated.
 *
 * Two invariants are encoded here rather than at call sites, because a form
 * with two date controls ("Still here" and "End month") will otherwise let them
 * disagree:
 *
 * - `current: true` forces `end: null`.
 * - Setting a non-null `end` forces `current: false`.
 *
 * `""` is never a stored *nullable* date: `CV_LIMITS`/the Zod schema require
 * `YYYY-MM` or `null`, so an empty month from a native month input is
 * normalised to `null` for `end`, project dates and education dates. The one
 * exception is `experience.start`, which has no `null` state — a blank start is
 * kept as `""` and stored as-is. That is a draft, not corruption: the review
 * engine reports it as `experience.missing-start`, so refusing to save it (the
 * first design) only froze autosave for the whole CV.
 *
 * The one non-array function is {@link inspectCvSavability}, explained at its
 * source.
 */

import {
  CV_LIMITS,
  type CvContact,
  type CvData,
  type CvEducationItem,
  type CvExperienceItem,
  type CvExtraGroup,
  type CvProjectItem,
  type CvSkillGroup,
} from "@/config/cv/types";
import { MAX_PAYLOAD_CHARS, parseCvPayload, serializeCv } from "./serialize";

/** Sections whose entries can hold a `bullets` list. */
export type BulletSection = "experience" | "projects";

/** Patch accepted by {@link updateExperience}; bullets have their own helpers. */
export type ExperiencePatch = Partial<Omit<CvExperienceItem, "bullets">>;

/** Patch accepted by {@link updateProject}; bullets/tech have their own helpers. */
export type ProjectPatch = Partial<Omit<CvProjectItem, "bullets" | "tech">>;

// ---------------------------------------------------------------------------
// Array primitives
// ---------------------------------------------------------------------------

function isValidIndex(index: number, length: number): boolean {
  return Number.isInteger(index) && index >= 0 && index < length;
}

/** Moves an out-of-range target onto the nearest end of the list. */
function clampIndex(index: number, length: number): number {
  if (length <= 0) return 0;
  if (index < 0) return 0;
  if (index > length - 1) return length - 1;
  return index;
}

/** Appends `item`, unless the list already holds `max` entries. */
export function addItem<T>(
  items: T[],
  item: T,
  max: number = Number.MAX_SAFE_INTEGER,
): T[] {
  if (items.length >= max) return items;
  return [...items, item];
}

/**
 * Removes the item at `index`. An out-of-range index is a no-op, not an error:
 * the index can come from a row that was removed in the same render pass.
 */
export function removeItemAt<T>(items: T[], index: number): T[] {
  if (!isValidIndex(index, items.length)) return items;
  return items.filter((_, itemIndex) => itemIndex !== index);
}

/**
 * Moves the item at `from` to `to`. `to` is clamped to the list, so "move up"
 * on the first row and "move down" on the last row are no-ops rather than
 * off-by-one bugs. An out-of-range `from` is a no-op as well.
 */
export function moveItem<T>(items: T[], from: number, to: number): T[] {
  if (!isValidIndex(from, items.length)) return items;
  const target = clampIndex(to, items.length);
  if (target === from) return items;

  const next = [...items];
  const [moved] = next.splice(from, 1);
  next.splice(target, 0, moved);
  return next;
}

/** Merges `patch` into the item at `index`; no-op when the index is invalid. */
export function patchItemAt<T extends object>(
  items: T[],
  index: number,
  patch: Partial<T>,
): T[] {
  if (!isValidIndex(index, items.length)) return items;
  return items.map((item, itemIndex) =>
    itemIndex === index ? { ...item, ...patch } : item,
  );
}

/** Replaces one string in a list; no-op when the index or value is unchanged. */
export function setTextAt(
  items: string[],
  index: number,
  value: string,
): string[] {
  if (!isValidIndex(index, items.length) || items[index] === value)
    return items;
  return items.map((item, itemIndex) => (itemIndex === index ? value : item));
}

// ---------------------------------------------------------------------------
// Top level
// ---------------------------------------------------------------------------

/** Merges a top-level patch (`summary`, whole sections) into the CV. */
export function updateCv(data: CvData, patch: Partial<CvData>): CvData {
  return { ...data, ...patch };
}

/** Merges a contact patch. The eight contact fields are edited in place. */
export function updateContact(data: CvData, patch: Partial<CvContact>): CvData {
  return { ...data, contact: { ...data.contact, ...patch } };
}

// ---------------------------------------------------------------------------
// Blank-item factories
// ---------------------------------------------------------------------------

/**
 * A blank experience entry. `start` is `""` — the user has not chosen a month
 * yet. That is a storable draft, not corruption: the parser accepts `""` and
 * the review engine reports `experience.missing-start`. (An earlier design
 * refused to save it, which froze autosave for the whole CV.)
 */
export function createExperienceItem(): CvExperienceItem {
  return {
    company: "",
    role: "",
    location: "",
    start: "",
    end: null,
    current: false,
    bullets: [],
  };
}

/** A blank project. Both dates are optional, so both start as `null`. */
export function createProjectItem(): CvProjectItem {
  return {
    name: "",
    link: "",
    tech: [],
    start: null,
    end: null,
    current: false,
    bullets: [],
  };
}

/** A blank education entry. Education has no `current`: `null` means "no end". */
export function createEducationItem(): CvEducationItem {
  return {
    institution: "",
    degree: "",
    location: "",
    start: null,
    end: null,
    details: "",
  };
}

/** A blank skill group with no items yet. */
export function createSkillGroup(): CvSkillGroup {
  return { group: "", items: [] };
}

/** A blank extras group ("Certifications", "Awards", …) with no items yet. */
export function createExtraGroup(): CvExtraGroup {
  return { label: "", items: [] };
}

// ---------------------------------------------------------------------------
// Date invariant
// ---------------------------------------------------------------------------

/**
 * The `current`/`end` invariant, in one place so the two form controls cannot
 * disagree:
 *
 * - `current: true` clears `end` — a stale end must not print beside "Present".
 * - Setting a non-null `end` clears `current`.
 * - An empty month (`""`) is "absent", stored as `null`; it is never a value the
 *   Zod schema accepts.
 *
 * A patch that only clears `end` (`end: null`) leaves `current` alone, and a
 * patch that only flips `current: false` leaves `end` alone.
 */
function normaliseCurrent(
  patch: { end?: string | null; current?: boolean },
  end: string | null,
  current: boolean,
): { end: string | null; current: boolean } {
  if (patch.current === true) return { end: null, current: true };
  if (typeof patch.end === "string" && patch.end !== "") {
    return { end: patch.end, current: false };
  }
  return { end: end === "" ? null : end, current };
}

/** Applies a date patch to a concrete experience entry. See {@link normaliseCurrent}. */
function applyExperiencePatch(
  item: CvExperienceItem,
  patch: ExperiencePatch,
): CvExperienceItem {
  const next = { ...item, ...patch };
  return { ...next, ...normaliseCurrent(patch, next.end, next.current) };
}

/** Applies a date patch to a concrete project, including its optional start. */
function applyProjectPatch(
  item: CvProjectItem,
  patch: ProjectPatch,
): CvProjectItem {
  const next = { ...item, ...patch };
  return {
    ...next,
    start: next.start === "" ? null : next.start,
    ...normaliseCurrent(patch, next.end, next.current),
  };
}

/** Applies a date patch to education, which has no `current` flag at all. */
function applyEducationPatch(
  item: CvEducationItem,
  patch: Partial<CvEducationItem>,
): CvEducationItem {
  const next = { ...item, ...patch };
  return {
    ...next,
    start: next.start === "" ? null : next.start,
    end: next.end === "" ? null : next.end,
  };
}

// ---------------------------------------------------------------------------
// Grouped item lists (skills / extras)
// ---------------------------------------------------------------------------

/**
 * Applies `fn` to the `items` of one group, preserving identity when nothing
 * changes. Returns the same array when the group index is out of range.
 */
function patchGroupItems<G extends { items: string[] }>(
  groups: G[],
  groupIndex: number,
  fn: (items: string[]) => string[],
): G[] {
  if (!isValidIndex(groupIndex, groups.length)) return groups;

  let changed = false;
  const next = groups.map((group, index) => {
    if (index !== groupIndex) return group;
    const items = fn(group.items);
    if (items === group.items) return group;
    changed = true;
    return { ...group, items };
  });

  return changed ? next : groups;
}

// --- Skills ---------------------------------------------------------------

export function addSkillGroup(
  data: CvData,
  group: CvSkillGroup = createSkillGroup(),
): CvData {
  if (data.skills.length >= CV_LIMITS.maxSkillGroups) return data;
  return { ...data, skills: [...data.skills, group] };
}

export function removeSkillGroup(data: CvData, index: number): CvData {
  const skills = removeItemAt(data.skills, index);
  return skills === data.skills ? data : { ...data, skills };
}

export function moveSkillGroup(data: CvData, from: number, to: number): CvData {
  const skills = moveItem(data.skills, from, to);
  return skills === data.skills ? data : { ...data, skills };
}

export function updateSkillGroup(
  data: CvData,
  index: number,
  patch: Partial<Pick<CvSkillGroup, "group">>,
): CvData {
  const skills = patchItemAt<CvSkillGroup>(data.skills, index, patch);
  return skills === data.skills ? data : { ...data, skills };
}

export function addSkillItem(
  data: CvData,
  groupIndex: number,
  value = "",
): CvData {
  const skills = patchGroupItems(data.skills, groupIndex, (items) =>
    addItem(items, value, CV_LIMITS.maxSkillsPerGroup),
  );
  return skills === data.skills ? data : { ...data, skills };
}

export function setSkillItemAt(
  data: CvData,
  groupIndex: number,
  itemIndex: number,
  value: string,
): CvData {
  const skills = patchGroupItems(data.skills, groupIndex, (items) =>
    setTextAt(items, itemIndex, value),
  );
  return skills === data.skills ? data : { ...data, skills };
}

export function removeSkillItemAt(
  data: CvData,
  groupIndex: number,
  itemIndex: number,
): CvData {
  const skills = patchGroupItems(data.skills, groupIndex, (items) =>
    removeItemAt(items, itemIndex),
  );
  return skills === data.skills ? data : { ...data, skills };
}

export function moveSkillItem(
  data: CvData,
  groupIndex: number,
  from: number,
  to: number,
): CvData {
  const skills = patchGroupItems(data.skills, groupIndex, (items) =>
    moveItem(items, from, to),
  );
  return skills === data.skills ? data : { ...data, skills };
}

// --- Extras ---------------------------------------------------------------

export function addExtraGroup(
  data: CvData,
  group: CvExtraGroup = createExtraGroup(),
): CvData {
  if (data.extras.length >= CV_LIMITS.maxExtraGroups) return data;
  return { ...data, extras: [...data.extras, group] };
}

export function removeExtraGroup(data: CvData, index: number): CvData {
  const extras = removeItemAt(data.extras, index);
  return extras === data.extras ? data : { ...data, extras };
}

export function moveExtraGroup(data: CvData, from: number, to: number): CvData {
  const extras = moveItem(data.extras, from, to);
  return extras === data.extras ? data : { ...data, extras };
}

export function updateExtraGroup(
  data: CvData,
  index: number,
  patch: Partial<Pick<CvExtraGroup, "label">>,
): CvData {
  const extras = patchItemAt<CvExtraGroup>(data.extras, index, patch);
  return extras === data.extras ? data : { ...data, extras };
}

export function addExtraItem(
  data: CvData,
  groupIndex: number,
  value = "",
): CvData {
  const extras = patchGroupItems(data.extras, groupIndex, (items) =>
    addItem(items, value, CV_LIMITS.maxExtraItems),
  );
  return extras === data.extras ? data : { ...data, extras };
}

export function setExtraItemAt(
  data: CvData,
  groupIndex: number,
  itemIndex: number,
  value: string,
): CvData {
  const extras = patchGroupItems(data.extras, groupIndex, (items) =>
    setTextAt(items, itemIndex, value),
  );
  return extras === data.extras ? data : { ...data, extras };
}

export function removeExtraItemAt(
  data: CvData,
  groupIndex: number,
  itemIndex: number,
): CvData {
  const extras = patchGroupItems(data.extras, groupIndex, (items) =>
    removeItemAt(items, itemIndex),
  );
  return extras === data.extras ? data : { ...data, extras };
}

export function moveExtraItem(
  data: CvData,
  groupIndex: number,
  from: number,
  to: number,
): CvData {
  const extras = patchGroupItems(data.extras, groupIndex, (items) =>
    moveItem(items, from, to),
  );
  return extras === data.extras ? data : { ...data, extras };
}

// ---------------------------------------------------------------------------
// Experience / projects
// ---------------------------------------------------------------------------

export function addExperience(
  data: CvData,
  item: CvExperienceItem = createExperienceItem(),
): CvData {
  if (data.experience.length >= CV_LIMITS.maxEntries) return data;
  return { ...data, experience: [...data.experience, item] };
}

export function removeExperience(data: CvData, index: number): CvData {
  const experience = removeItemAt(data.experience, index);
  return experience === data.experience ? data : { ...data, experience };
}

export function moveExperience(data: CvData, from: number, to: number): CvData {
  const experience = moveItem(data.experience, from, to);
  return experience === data.experience ? data : { ...data, experience };
}

export function updateExperience(
  data: CvData,
  index: number,
  patch: ExperiencePatch,
): CvData {
  if (!isValidIndex(index, data.experience.length)) return data;

  return {
    ...data,
    experience: data.experience.map((item, itemIndex) =>
      itemIndex === index ? applyExperiencePatch(item, patch) : item,
    ),
  };
}

export function addProject(
  data: CvData,
  item: CvProjectItem = createProjectItem(),
): CvData {
  if (data.projects.length >= CV_LIMITS.maxEntries) return data;
  return { ...data, projects: [...data.projects, item] };
}

export function removeProject(data: CvData, index: number): CvData {
  const projects = removeItemAt(data.projects, index);
  return projects === data.projects ? data : { ...data, projects };
}

export function moveProject(data: CvData, from: number, to: number): CvData {
  const projects = moveItem(data.projects, from, to);
  return projects === data.projects ? data : { ...data, projects };
}

export function updateProject(
  data: CvData,
  index: number,
  patch: ProjectPatch,
): CvData {
  if (!isValidIndex(index, data.projects.length)) return data;

  return {
    ...data,
    projects: data.projects.map((item, itemIndex) =>
      itemIndex === index ? applyProjectPatch(item, patch) : item,
    ),
  };
}

// ---------------------------------------------------------------------------
// Bullets (experience + projects) and project tech
// ---------------------------------------------------------------------------

/** Applies `fn` to one entry's bullets; preserves identity when unchanged. */
function patchEntryBullets<T extends { bullets: string[] }>(
  entries: T[],
  entryIndex: number,
  fn: (bullets: string[]) => string[],
): T[] {
  if (!isValidIndex(entryIndex, entries.length)) return entries;

  let changed = false;
  const next = entries.map((entry, index) => {
    if (index !== entryIndex) return entry;
    const bullets = fn(entry.bullets);
    if (bullets === entry.bullets) return entry;
    changed = true;
    return { ...entry, bullets };
  });

  return changed ? next : entries;
}

function patchBullets(
  data: CvData,
  section: BulletSection,
  entryIndex: number,
  fn: (bullets: string[]) => string[],
): CvData {
  if (section === "experience") {
    const experience = patchEntryBullets(data.experience, entryIndex, fn);
    return experience === data.experience ? data : { ...data, experience };
  }

  const projects = patchEntryBullets(data.projects, entryIndex, fn);
  return projects === data.projects ? data : { ...data, projects };
}

export function addBullet(
  data: CvData,
  section: BulletSection,
  entryIndex: number,
  value = "",
): CvData {
  return patchBullets(data, section, entryIndex, (bullets) =>
    addItem(bullets, value, CV_LIMITS.maxBullets),
  );
}

export function setBulletAt(
  data: CvData,
  section: BulletSection,
  entryIndex: number,
  bulletIndex: number,
  value: string,
): CvData {
  return patchBullets(data, section, entryIndex, (bullets) =>
    setTextAt(bullets, bulletIndex, value),
  );
}

export function removeBulletAt(
  data: CvData,
  section: BulletSection,
  entryIndex: number,
  bulletIndex: number,
): CvData {
  return patchBullets(data, section, entryIndex, (bullets) =>
    removeItemAt(bullets, bulletIndex),
  );
}

export function moveBullet(
  data: CvData,
  section: BulletSection,
  entryIndex: number,
  from: number,
  to: number,
): CvData {
  return patchBullets(data, section, entryIndex, (bullets) =>
    moveItem(bullets, from, to),
  );
}

function patchTech(
  data: CvData,
  entryIndex: number,
  fn: (tech: string[]) => string[],
): CvData {
  if (!isValidIndex(entryIndex, data.projects.length)) return data;

  let changed = false;
  const projects = data.projects.map((project, index) => {
    if (index !== entryIndex) return project;
    const tech = fn(project.tech);
    if (tech === project.tech) return project;
    changed = true;
    return { ...project, tech };
  });

  return changed ? { ...data, projects } : data;
}

export function addTech(data: CvData, entryIndex: number, value = ""): CvData {
  return patchTech(data, entryIndex, (tech) =>
    addItem(tech, value, CV_LIMITS.maxSkillsPerGroup),
  );
}

export function setTechAt(
  data: CvData,
  entryIndex: number,
  techIndex: number,
  value: string,
): CvData {
  return patchTech(data, entryIndex, (tech) =>
    setTextAt(tech, techIndex, value),
  );
}

export function removeTechAt(
  data: CvData,
  entryIndex: number,
  techIndex: number,
): CvData {
  return patchTech(data, entryIndex, (tech) => removeItemAt(tech, techIndex));
}

export function moveTech(
  data: CvData,
  entryIndex: number,
  from: number,
  to: number,
): CvData {
  return patchTech(data, entryIndex, (tech) => moveItem(tech, from, to));
}

// ---------------------------------------------------------------------------
// Education
// ---------------------------------------------------------------------------

export function addEducation(
  data: CvData,
  item: CvEducationItem = createEducationItem(),
): CvData {
  if (data.education.length >= CV_LIMITS.maxEntries) return data;
  return { ...data, education: [...data.education, item] };
}

export function removeEducation(data: CvData, index: number): CvData {
  const education = removeItemAt(data.education, index);
  return education === data.education ? data : { ...data, education };
}

export function moveEducation(data: CvData, from: number, to: number): CvData {
  const education = moveItem(data.education, from, to);
  return education === data.education ? data : { ...data, education };
}

export function updateEducation(
  data: CvData,
  index: number,
  patch: Partial<CvEducationItem>,
): CvData {
  if (!isValidIndex(index, data.education.length)) return data;

  return {
    ...data,
    education: data.education.map((item, itemIndex) =>
      itemIndex === index ? applyEducationPatch(item, patch) : item,
    ),
  };
}

// ---------------------------------------------------------------------------
// Write gate
// ---------------------------------------------------------------------------

/**
 * The write gate: what the editor must know before autosaving.
 *
 * This looks out of place next to the array helpers, but it is the reason the
 * editor can autosave safely: `saveCv` never validates — it stringifies
 * whatever it is handed — while `loadCv` treats an unparseable stored value as
 * corrupt, deletes the key and reports `recovered`. The gate is `serialize`'s
 * own parser, so there is no second, drifting definition of "valid".
 *
 * A draft (an experience entry whose start month is blank) is *valid* now: the
 * parser accepts `""` and review reports the gap. What remains here is genuine
 * malformation and the size cap, and the two are reported separately because
 * only one of them has a field to fix.
 */
export type CvSavability =
  | { ok: true }
  | { ok: false; reason: "invalid" | "too-large"; message: string };

/**
 * Why a CV cannot be written, or `{ ok: true }`.
 *
 * `isCvSavable` used to be a boolean, which made two very different failures
 * indistinguishable: a malformed value and a CV larger than the write cap both
 * rendered as "fix the highlighted dates" — and the size case has no date
 * finding to fix. The caller now gets the reason and a message it can show.
 */
export function inspectCvSavability(data: CvData): CvSavability {
  const raw = serializeCv(data);
  const parsed = parseCvPayload(raw);

  if (parsed.ok) return { ok: true };

  if (parsed.reason === "too-large") {
    const sizeKb = Math.ceil(raw.length / 1024);
    return {
      ok: false,
      reason: "too-large",
      message: `This CV is ${sizeKb} KB, and a CV in this browser can be at most ${MAX_PAYLOAD_CHARS / 1024} KB. Shorten some bullets or remove an entry.`,
    };
  }

  return { ok: false, reason: "invalid", message: parsed.message };
}

export function isCvSavable(data: CvData): boolean {
  return inspectCvSavability(data).ok;
}

// ---------------------------------------------------------------------------
// Content check
// ---------------------------------------------------------------------------

/** A field counts as content only when it holds something a human typed. */
function hasText(value: string): boolean {
  return value.trim() !== "";
}

/**
 * True when the CV holds anything the user authored — text they typed, or a
 * month they picked — anywhere in the document.
 *
 * This exists because two toolbar actions are destructive and autosave makes
 * them permanent within 500 ms: replacing the CV with the example, and clearing
 * it. Prompting before every click trains people to dismiss prompts; prompting
 * before none of them loses work. So the rule is "is there anything to lose",
 * answered by the data rather than by "has the user touched this page".
 *
 * What does **not** count:
 * - Empty or whitespace-only strings (`"   "` is an empty field, not content).
 * - An entry the user added but never filled in. `createEmptyCv()` is `false`,
 *   and so is a CV consisting only of blank rows — a blank row is structure,
 *   not authorship.
 * - The template id: it is not stored in `CvData` and choosing a preset loses
 *   nothing.
 *
 * What **does** count: any contact text, the summary, any skill group label or
 * item, any experience company/role/location/bullet, any project name/link/
 * tech/bullet, any education institution/degree/location/details, any extras
 * label or item — and any start/end month in experience, projects or education,
 * because a chosen month is a decision even when the text around it is blank.
 */
export function hasCvContent(data: CvData): boolean {
  if (Object.values(data.contact).some(hasText)) return true;
  if (hasText(data.summary)) return true;

  if (
    data.skills.some(
      (group) => hasText(group.group) || group.items.some(hasText),
    )
  ) {
    return true;
  }

  if (
    data.experience.some(
      (item) =>
        hasText(item.company) ||
        hasText(item.role) ||
        hasText(item.location) ||
        item.start !== "" ||
        item.end !== null ||
        item.bullets.some(hasText),
    )
  ) {
    return true;
  }

  if (
    data.projects.some(
      (item) =>
        hasText(item.name) ||
        hasText(item.link) ||
        item.start !== null ||
        item.end !== null ||
        item.tech.some(hasText) ||
        item.bullets.some(hasText),
    )
  ) {
    return true;
  }

  if (
    data.education.some(
      (item) =>
        hasText(item.institution) ||
        hasText(item.degree) ||
        hasText(item.location) ||
        item.start !== null ||
        item.end !== null ||
        hasText(item.details),
    )
  ) {
    return true;
  }

  return data.extras.some(
    (group) => hasText(group.label) || group.items.some(hasText),
  );
}
