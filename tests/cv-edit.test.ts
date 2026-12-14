/**
 * @file
 *
 * Guards `lib/cv/edit.ts` — the immutable update layer the CV editor builds
 * every keystroke on.
 *
 * These tests exist because the failure modes of array surgery in a React
 * editor are silent: a helper that mutates its input leaves the preview stale
 * (same reference, no re-render); a helper that throws on a stale index turns a
 * double click into a blank page; a helper that ignores `CV_LIMITS` produces a
 * CV the serializer refuses on the next load. None of those show up as a type
 * error or a build failure.
 *
 * No DOM, no React, no localStorage. The fixtures are the shipped example CV
 * (a schema-valid document) and `createEmptyCv()`, so the shapes asserted here
 * are the shapes the loader will accept.
 */

import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { CV_LIMITS, type CvData } from "../config/cv/types";
import { EXAMPLE_CV } from "../config/cv/example";
import { MAX_PAYLOAD_CHARS, createEmptyCv } from "../lib/cv/serialize";
import {
  addBullet,
  addEducation,
  addExperience,
  addExtraGroup,
  addExtraItem,
  addItem,
  addProject,
  addSkillGroup,
  addSkillItem,
  addTech,
  createEducationItem,
  createExperienceItem,
  createExtraGroup,
  createProjectItem,
  createSkillGroup,
  hasCvContent,
  isCvSavable,
  inspectCvSavability,
  moveBullet,
  moveEducation,
  moveExperience,
  moveExtraGroup,
  moveExtraItem,
  moveItem,
  moveProject,
  moveSkillGroup,
  moveSkillItem,
  moveTech,
  patchItemAt,
  removeBulletAt,
  removeEducation,
  removeExperience,
  removeExtraGroup,
  removeExtraItemAt,
  removeItemAt,
  removeProject,
  removeSkillGroup,
  removeSkillItemAt,
  removeTechAt,
  setBulletAt,
  setExtraItemAt,
  setSkillItemAt,
  setTechAt,
  setTextAt,
  updateContact,
  updateCv,
  updateEducation,
  updateExperience,
  updateExtraGroup,
  updateProject,
  updateSkillGroup,
} from "../lib/cv/edit";

function cloneCv(value: CvData): CvData {
  return structuredClone(value);
}

/** Freezes every object/array reachable from `value`, so a mutation throws. */
function deepFreeze<T>(value: T): T {
  if (value !== null && typeof value === "object") {
    for (const key of Object.keys(value)) {
      deepFreeze((value as Record<string, unknown>)[key]);
    }
    Object.freeze(value);
  }
  return value;
}

/** A CV with `count` blank entries in one list, for limit tests. */
function withSkillGroups(count: number): CvData {
  return {
    ...createEmptyCv(),
    skills: Array.from({ length: count }, () => createSkillGroup()),
  };
}

describe("cv edit — array primitives", () => {
  it("addItem appends without mutating the input", () => {
    const items = ["a", "b"];
    const next = addItem(items, "c");

    assert.deepEqual(next, ["a", "b", "c"]);
    assert.deepEqual(items, ["a", "b"]);
    assert.notEqual(next, items);
  });

  it("addItem at the limit returns the same array, unchanged", () => {
    const items = ["a", "b"];
    const next = addItem(items, "c", 2);

    assert.equal(next, items);
  });

  it("removeItemAt removes the item at the index", () => {
    const items = ["a", "b", "c"];
    assert.deepEqual(removeItemAt(items, 1), ["a", "c"]);
    assert.deepEqual(items, ["a", "b", "c"]);
  });

  it("removeItemAt never throws and is a no-op for invalid indexes", () => {
    const items = ["a", "b"];

    for (const index of [-1, 2, 99, 1.5, Number.NaN]) {
      assert.equal(removeItemAt(items, index), items, `index ${index}`);
    }
  });

  it("moveItem moves an item down and up", () => {
    const items = ["a", "b", "c"];

    assert.deepEqual(moveItem(items, 0, 2), ["b", "c", "a"]);
    assert.deepEqual(moveItem(items, 2, 0), ["c", "a", "b"]);
    assert.deepEqual(items, ["a", "b", "c"]);
  });

  it("moveItem clamps a target beyond either end instead of dropping the item", () => {
    const items = ["a", "b", "c"];

    assert.deepEqual(moveItem(items, 2, 999), ["a", "b", "c"]);
    assert.deepEqual(moveItem(items, 1, 999), ["a", "c", "b"]);
    assert.deepEqual(moveItem(items, 0, -5), ["a", "b", "c"]);
    assert.deepEqual(moveItem(items, 1, -5), ["b", "a", "c"]);
  });

  it("moveItem is a no-op for an invalid source or an unchanged target", () => {
    const items = ["a", "b", "c"];

    assert.equal(moveItem(items, 5, 0), items);
    assert.equal(moveItem(items, -1, 0), items);
    assert.equal(moveItem(items, 1, 1), items);
  });

  it("patchItemAt merges and preserves the other entries", () => {
    const items = [
      { name: "a", n: 1 },
      { name: "b", n: 2 },
    ];
    const next = patchItemAt(items, 0, { n: 9 });

    assert.deepEqual(next, [
      { name: "a", n: 9 },
      { name: "b", n: 2 },
    ]);
    assert.equal(next[1], items[1]);
    assert.deepEqual(items[0], { name: "a", n: 1 });
  });

  it("patchItemAt is a no-op for an invalid index", () => {
    const items = [{ name: "a" }];
    assert.equal(patchItemAt(items, 3, { name: "z" }), items);
  });

  it("setTextAt replaces one string and is a no-op when nothing changes", () => {
    const items = ["a", "b"];

    assert.deepEqual(setTextAt(items, 1, "B"), ["a", "B"]);
    assert.equal(setTextAt(items, 1, "b"), items);
    assert.equal(setTextAt(items, 9, "x"), items);
  });
});

describe("cv edit — top level", () => {
  it("updateCv merges top-level fields and keeps untouched sections by reference", () => {
    const data = cloneCv(EXAMPLE_CV);
    const next = updateCv(data, { summary: "New summary" });

    assert.equal(next.summary, "New summary");
    assert.equal(next.projects, data.projects);
    assert.equal(data.summary, EXAMPLE_CV.summary);
  });

  it("updateContact patches one field and leaves the rest of the contact block", () => {
    const data = cloneCv(EXAMPLE_CV);
    const next = updateContact(data, { fullName: "Sam Okafor" });

    assert.equal(next.contact.fullName, "Sam Okafor");
    assert.equal(next.contact.email, data.contact.email);
    assert.equal(data.contact.fullName, EXAMPLE_CV.contact.fullName);
    assert.equal(next.experience, data.experience);
  });
});

describe("cv edit — blank-item factories", () => {
  it("creates shape-valid empty entries", () => {
    assert.deepEqual(createExperienceItem(), {
      company: "",
      role: "",
      location: "",
      start: "",
      end: null,
      current: false,
      bullets: [],
    });

    assert.deepEqual(createProjectItem(), {
      name: "",
      link: "",
      tech: [],
      start: null,
      end: null,
      current: false,
      bullets: [],
    });

    assert.deepEqual(createEducationItem(), {
      institution: "",
      degree: "",
      location: "",
      start: null,
      end: null,
      details: "",
    });

    assert.deepEqual(createSkillGroup(), { group: "", items: [] });
    assert.deepEqual(createExtraGroup(), { label: "", items: [] });
  });

  it("education has no `current` field — it is not a dated-status section", () => {
    assert.equal(Object.hasOwn(createEducationItem(), "current"), false);
  });

  it("returns a fresh object on every call (two entries cannot share bullets)", () => {
    const first = createExperienceItem();
    const second = createExperienceItem();

    first.bullets.push("only mine");

    assert.deepEqual(second.bullets, []);
  });
});

describe("cv edit — collection limits", () => {
  it("addSkillGroup respects maxSkillGroups", () => {
    const data = withSkillGroups(CV_LIMITS.maxSkillGroups);
    assert.equal(addSkillGroup(data), data);

    const under = withSkillGroups(CV_LIMITS.maxSkillGroups - 1);
    const next = addSkillGroup(under);
    assert.equal(next.skills.length, CV_LIMITS.maxSkillGroups);
    assert.equal(under.skills.length, CV_LIMITS.maxSkillGroups - 1);
  });

  it("addExperience / addProject / addEducation respect maxEntries", () => {
    const experience = {
      ...createEmptyCv(),
      experience: Array.from({ length: CV_LIMITS.maxEntries }, () =>
        createExperienceItem(),
      ),
    };
    assert.equal(addExperience(experience), experience);

    const projects = {
      ...createEmptyCv(),
      projects: Array.from({ length: CV_LIMITS.maxEntries }, () =>
        createProjectItem(),
      ),
    };
    assert.equal(addProject(projects), projects);

    const education = {
      ...createEmptyCv(),
      education: Array.from({ length: CV_LIMITS.maxEntries }, () =>
        createEducationItem(),
      ),
    };
    assert.equal(addEducation(education), education);
  });

  it("addExtraGroup respects maxExtraGroups", () => {
    const data = {
      ...createEmptyCv(),
      extras: Array.from({ length: CV_LIMITS.maxExtraGroups }, () =>
        createExtraGroup(),
      ),
    };
    assert.equal(addExtraGroup(data), data);
  });

  it("addSkillItem respects maxSkillsPerGroup", () => {
    const data = withSkillGroups(1);
    data.skills[0].items = Array.from(
      { length: CV_LIMITS.maxSkillsPerGroup },
      (_, index) => `skill-${index}`,
    );

    assert.equal(addSkillItem(data, 0), data);
  });

  it("addExtraItem respects maxExtraItems", () => {
    const data = cloneCv(EXAMPLE_CV);
    data.extras[0].items = Array.from(
      { length: CV_LIMITS.maxExtraItems },
      (_, index) => `item-${index}`,
    );

    assert.equal(addExtraItem(data, 0), data);
  });

  it("addBullet respects maxBullets for experience and projects", () => {
    const data = cloneCv(EXAMPLE_CV);
    data.experience[0].bullets = Array.from(
      { length: CV_LIMITS.maxBullets },
      (_, index) => `bullet-${index}`,
    );
    assert.equal(addBullet(data, "experience", 0), data);

    data.projects[0].bullets = Array.from(
      { length: CV_LIMITS.maxBullets },
      (_, index) => `bullet-${index}`,
    );
    assert.equal(addBullet(data, "projects", 0), data);
  });

  it("addTech respects maxSkillsPerGroup", () => {
    const data = cloneCv(EXAMPLE_CV);
    data.projects[0].tech = Array.from(
      { length: CV_LIMITS.maxSkillsPerGroup },
      (_, index) => `tech-${index}`,
    );

    assert.equal(addTech(data, 0), data);
  });
});

describe("cv edit — date invariant (experience / projects)", () => {
  it("current: true clears a stale end date", () => {
    const data = cloneCv(EXAMPLE_CV);
    const entry = data.experience[1];
    assert.equal(entry.current, false);
    assert.ok(entry.end);

    const next = updateExperience(data, 1, { current: true });
    assert.equal(next.experience[1].current, true);
    assert.equal(next.experience[1].end, null);
    assert.equal(data.experience[1].end, entry.end, "input untouched");
  });

  it("setting an end date clears current", () => {
    const data = cloneCv(EXAMPLE_CV);
    assert.equal(data.experience[0].current, true);

    const next = updateExperience(data, 0, { end: "2026-01" });
    assert.equal(next.experience[0].end, "2026-01");
    assert.equal(next.experience[0].current, false);
  });

  it("an empty month is stored as null, never as an empty string", () => {
    const data = cloneCv(EXAMPLE_CV);
    const next = updateExperience(data, 1, { end: "" });

    assert.equal(next.experience[1].end, null);
  });

  it("clearing the end date leaves current alone, and vice versa", () => {
    const data = cloneCv(EXAMPLE_CV);

    const withClear = updateExperience(data, 1, { end: null });
    assert.equal(withClear.experience[1].end, null);
    assert.equal(withClear.experience[1].current, false);

    const noCurrent = updateExperience(data, 0, { current: false });
    assert.equal(noCurrent.experience[0].current, false);
    assert.equal(noCurrent.experience[0].end, null);
  });

  it("current: true wins when both are supplied", () => {
    const data = cloneCv(EXAMPLE_CV);
    const next = updateExperience(data, 1, { current: true, end: "2025-01" });

    assert.equal(next.experience[1].current, true);
    assert.equal(next.experience[1].end, null);
  });

  it("patches only the named entry and leaves bullets intact", () => {
    const data = cloneCv(EXAMPLE_CV);
    const next = updateExperience(data, 0, { role: "Senior Engineer" });

    assert.equal(next.experience[0].role, "Senior Engineer");
    assert.deepEqual(next.experience[0].bullets, data.experience[0].bullets);
    assert.equal(next.experience[1], data.experience[1]);
  });

  it("projects follow the same invariant, including the nullable start", () => {
    const data = cloneCv(EXAMPLE_CV);
    const next = updateProject(data, 0, { start: "2022-01" });
    assert.equal(next.projects[0].start, "2022-01");

    assert.equal(updateProject(data, 0, { start: "" }).projects[0].start, null);

    const ongoing = updateProject(data, 0, { current: true });
    assert.equal(ongoing.projects[0].current, true);
    assert.equal(ongoing.projects[0].end, null);

    const ended = updateProject(data, 1, { end: "2025-12" });
    assert.equal(ended.projects[1].end, "2025-12");
    assert.equal(ended.projects[1].current, false);
  });

  it("education normalises empty months to null and never introduces current", () => {
    const data = cloneCv(EXAMPLE_CV);
    const cleared = updateEducation(data, 0, { start: "", end: "" });

    assert.equal(cleared.education[0].start, null);
    assert.equal(cleared.education[0].end, null);
    assert.equal(Object.hasOwn(cleared.education[0], "current"), false);

    const ended = updateEducation(data, 0, { end: "2022-07" });
    assert.equal(ended.education[0].end, "2022-07");
    assert.equal(Object.hasOwn(ended.education[0], "current"), false);
  });

  it("updates to a missing entry are no-ops that return the same CV", () => {
    const data = cloneCv(EXAMPLE_CV);

    assert.equal(updateExperience(data, 99, { role: "x" }), data);
    assert.equal(updateProject(data, -1, { name: "x" }), data);
    assert.equal(updateEducation(data, 99, { degree: "x" }), data);
    assert.equal(updateSkillGroup(data, 99, { group: "x" }), data);
    assert.equal(updateExtraGroup(data, 99, { label: "x" }), data);
  });
});

describe("cv edit — nested list helpers", () => {
  it("adds, sets and removes skill items", () => {
    const data = cloneCv(EXAMPLE_CV);

    const added = addSkillItem(data, 0, "Rust");
    assert.deepEqual(added.skills[0].items.slice(-1), ["Rust"]);
    assert.deepEqual(data.skills[0].items.slice(-1), ["SQL"]);

    const set = setSkillItemAt(data, 0, 0, "TypeScript 5");
    assert.equal(set.skills[0].items[0], "TypeScript 5");
    assert.equal(set.skills[1], data.skills[1]);

    const removed = removeSkillItemAt(data, 0, 0);
    assert.equal(removed.skills[0].items[0], "Go");
  });

  it("skill item helpers are no-ops for a missing group or item", () => {
    const data = cloneCv(EXAMPLE_CV);

    assert.equal(addSkillItem(data, 99, "x"), data);
    assert.equal(setSkillItemAt(data, 0, 99, "x"), data);
    assert.equal(removeSkillItemAt(data, 99, 0), data);
    assert.equal(moveSkillItem(data, 0, 0, 0), data);
  });

  it("moves skill groups and skill items", () => {
    const data = cloneCv(EXAMPLE_CV);
    const groups = moveSkillGroup(data, 0, 2);

    assert.equal(groups.skills[2].group, data.skills[0].group);
    assert.equal(groups.skills[0].group, data.skills[1].group);
    assert.equal(data.skills[0].group, EXAMPLE_CV.skills[0].group);

    const items = moveSkillItem(data, 0, 0, 1);
    assert.deepEqual(items.skills[0].items, [
      data.skills[0].items[1],
      data.skills[0].items[0],
      ...data.skills[0].items.slice(2),
    ]);
  });

  it("adds, sets, removes and moves bullets on experience and projects", () => {
    const data = cloneCv(EXAMPLE_CV);

    const added = addBullet(data, "experience", 0, "New bullet");
    assert.equal(added.experience[0].bullets.at(-1), "New bullet");
    assert.equal(added.experience[1], data.experience[1]);

    const addedToProject = addBullet(data, "projects", 1, "New bullet");
    assert.equal(addedToProject.projects[1].bullets.at(-1), "New bullet");
    assert.equal(addedToProject.experience[0], data.experience[0]);

    const set = setBulletAt(data, "experience", 0, 0, "Rewritten");
    assert.equal(set.experience[0].bullets[0], "Rewritten");
    assert.deepEqual(
      data.experience[0].bullets,
      EXAMPLE_CV.experience[0].bullets,
    );

    const removed = removeBulletAt(data, "projects", 0, 0);
    assert.equal(
      removed.projects[0].bullets.length,
      data.projects[0].bullets.length - 1,
    );

    const moved = moveBullet(data, "experience", 0, 0, 1);
    assert.equal(moved.experience[0].bullets[1], data.experience[0].bullets[0]);
  });

  it("bullet and tech helpers are no-ops for a missing entry", () => {
    const data = cloneCv(EXAMPLE_CV);

    assert.equal(addBullet(data, "experience", 99), data);
    assert.equal(setBulletAt(data, "projects", 99, 0, "x"), data);
    assert.equal(removeBulletAt(data, "experience", -1, 0), data);
    assert.equal(moveBullet(data, "projects", 99, 0, 1), data);
    assert.equal(addTech(data, 99), data);
    assert.equal(setTechAt(data, 99, 0, "x"), data);
    assert.equal(removeTechAt(data, 99, 0), data);
    assert.equal(moveTech(data, 99, 0, 1), data);
  });

  it("adds, sets and removes project tech, and moves it", () => {
    const data = cloneCv(EXAMPLE_CV);

    const added = addTech(data, 0, "Redis");
    assert.equal(added.projects[0].tech.at(-1), "Redis");
    assert.equal(added.projects[1], data.projects[1]);

    const set = setTechAt(data, 0, 0, "TypeScript 5");
    assert.equal(set.projects[0].tech[0], "TypeScript 5");

    const removed = removeTechAt(data, 0, 0);
    assert.equal(removed.projects[0].tech[0], data.projects[0].tech[1]);

    const moved = moveTech(data, 0, 0, 1);
    assert.equal(moved.projects[0].tech[1], data.projects[0].tech[0]);
  });

  it("adds, sets, removes and moves extras items", () => {
    const data = cloneCv(EXAMPLE_CV);

    const added = addExtraItem(data, 0, "New award");
    assert.equal(added.extras[0].items.at(-1), "New award");

    const set = setExtraItemAt(data, 0, 0, "Rewritten");
    assert.equal(set.extras[0].items[0], "Rewritten");

    const removed = removeExtraItemAt(data, 0, 0);
    assert.equal(removed.extras[0].items[0], data.extras[0].items[1]);

    const moved = moveExtraItem(data, 0, 0, 1);
    assert.equal(moved.extras[0].items[1], data.extras[0].items[0]);
  });
});

describe("cv edit — collection surgery on entries", () => {
  it("removes, moves and adds entries", () => {
    const data = cloneCv(EXAMPLE_CV);

    const removed = removeExperience(data, 0);
    assert.equal(removed.experience.length, data.experience.length - 1);
    assert.deepEqual(data.experience, EXAMPLE_CV.experience);

    const moved = moveExperience(data, 0, 1);
    assert.equal(moved.experience[0].company, data.experience[1].company);

    const withNew = addExperience(data);
    assert.equal(withNew.experience.length, data.experience.length + 1);
    assert.deepEqual(withNew.experience.at(-1), createExperienceItem());

    assert.equal(removeExperience(data, 99), data);
    assert.equal(moveExperience(data, 99, 0), data);
  });

  it("does the same for projects, education, skill groups and extras groups", () => {
    const data = cloneCv(EXAMPLE_CV);

    assert.equal(
      removeProject(data, 0).projects.length,
      data.projects.length - 1,
    );
    assert.equal(
      removeEducation(data, 0).education.length,
      data.education.length - 1,
    );
    assert.equal(
      removeSkillGroup(data, 0).skills.length,
      data.skills.length - 1,
    );
    assert.equal(
      removeExtraGroup(data, 0).extras.length,
      data.extras.length - 1,
    );

    assert.equal(
      moveProject(data, 0, 1).projects[0].name,
      data.projects[1].name,
    );
    assert.equal(
      moveEducation(data, 0, 1).education[0].institution,
      data.education[1].institution,
    );
    assert.equal(
      moveSkillGroup(data, 0, 1).skills[0].group,
      data.skills[1].group,
    );
    assert.equal(
      moveExtraGroup(data, 0, 0),
      data,
      "one group cannot move anywhere",
    );

    assert.equal(removeProject(data, 99), data);
    assert.equal(removeEducation(data, -1), data);
    assert.equal(removeExtraGroup(data, 99), data);
  });
});

describe("cv edit — immutability", () => {
  it("every helper leaves a deeply frozen input untouched", () => {
    const data = deepFreeze(cloneCv(EXAMPLE_CV));
    const snapshot = structuredClone(data);

    // A frozen input turns any in-place write into a TypeError.
    updateCv(data, { summary: "x" });
    updateContact(data, { headline: "x" });
    addSkillGroup(data);
    updateSkillGroup(data, 0, { group: "x" });
    addSkillItem(data, 0);
    setSkillItemAt(data, 0, 0, "x");
    removeSkillItemAt(data, 0, 0);
    moveSkillItem(data, 0, 0, 1);
    addExperience(data);
    updateExperience(data, 0, { current: true });
    removeExperience(data, 0);
    moveExperience(data, 0, 1);
    addBullet(data, "experience", 0);
    setBulletAt(data, "experience", 0, 0, "x");
    removeBulletAt(data, "projects", 0, 0);
    moveBullet(data, "projects", 0, 0, 1);
    addTech(data, 0);
    setTechAt(data, 0, 0, "x");
    removeTechAt(data, 0, 0);
    moveTech(data, 0, 0, 1);
    addProject(data);
    updateProject(data, 1, { end: "2020-01" });
    removeProject(data, 0);
    moveProject(data, 0, 1);
    addEducation(data);
    updateEducation(data, 0, { end: "" });
    removeEducation(data, 0);
    moveEducation(data, 0, 1);
    addExtraGroup(data);
    updateExtraGroup(data, 0, { label: "x" });
    addExtraItem(data, 0);
    setExtraItemAt(data, 0, 0, "x");
    removeExtraItemAt(data, 0, 0);
    moveExtraItem(data, 0, 0, 1);
    removeExtraGroup(data, 0);
    moveExtraGroup(data, 0, 1);

    assert.deepEqual(data, snapshot);
  });

  it("changed branches get new references, untouched branches keep identity", () => {
    const data = cloneCv(EXAMPLE_CV);

    const next = updateExperience(data, 0, { role: "Changed" });
    assert.notEqual(next, data);
    assert.notEqual(next.experience, data.experience);
    assert.notEqual(next.experience[0], data.experience[0]);
    assert.equal(next.experience[1], data.experience[1]);
    assert.equal(next.contact, data.contact);
    assert.equal(next.projects, data.projects);

    const bullets = addBullet(data, "experience", 0, "x");
    assert.notEqual(bullets.experience[0].bullets, data.experience[0].bullets);
    assert.equal(bullets.projects, data.projects);
    assert.equal(bullets.skills, data.skills);
  });
});

describe("cv edit — write gate", () => {
  it("accepts the blank CV and the shipped example", () => {
    assert.equal(isCvSavable(createEmptyCv()), true);
    assert.equal(isCvSavable(cloneCv(EXAMPLE_CV)), true);
  });

  it("accepts a new experience entry whose start month is still blank", () => {
    // Changed deliberately after the 2026-12-10 review. Refusing this state
    // looked safe — `loadCv` deletes what it cannot parse — but it had two
    // measured costs: one blank date froze autosave for the *whole* CV, and
    // `exportCvJson` produced a file `importCvJson` then rejected. `""` means
    // "not chosen yet"; review reports `experience.missing-start`.
    const data = addExperience(createEmptyCv());

    assert.equal(isCvSavable(data), true);
    assert.deepEqual(inspectCvSavability(data), { ok: true });
  });

  it("still refuses a start month that is malformed rather than blank", () => {
    // "" is a draft; "2024-13" is a lie. The editor's month input can only
    // produce the former, so this shape arrives from a hand-edited file.
    const data = updateExperience(addExperience(createEmptyCv()), 0, {
      start: "2024-13",
    });

    assert.equal(isCvSavable(data), false);
    const result = inspectCvSavability(data);
    assert.equal(result.ok, false);
    if (!result.ok) {
      assert.equal(result.reason, "invalid");
      assert.match(result.message, /start/);
    }
  });

  it("accepts the same entry once a start month is chosen", () => {
    const data = updateExperience(addExperience(createEmptyCv()), 0, {
      start: "2024-03",
    });

    assert.equal(isCvSavable(data), true);
  });

  it("reports 'too-large' with a size, not a date to go and fix", () => {
    // With the cap above the ~786 KB schema maximum, `too-large` is no longer
    // reachable from editor data — that is the point of raising it (P-4). The
    // branch still guards stored/hand-edited payloads beyond the schema, and
    // the size check runs before field validation, which is what keeps that
    // path cheap. 30 × 20 × 2,500 chars ≈ 1.5 MB.
    const huge: CvData = {
      ...createEmptyCv(),
      experience: Array.from({ length: CV_LIMITS.maxEntries }, () => ({
        company: "Co",
        role: "Role",
        location: "City",
        start: "2024-01",
        end: null,
        current: true,
        bullets: Array.from({ length: CV_LIMITS.maxBullets }, () =>
          "y".repeat(2_500),
        ),
      })),
    };

    const result = inspectCvSavability(huge);

    assert.equal(result.ok, false);
    if (!result.ok) {
      assert.equal(result.reason, "too-large");
      assert.match(result.message, /\d+ KB/);
      assert.ok(
        result.message.includes(`at most ${MAX_PAYLOAD_CHARS / 1024} KB`),
      );
    }
  });
});

describe("cv edit — content check", () => {
  it("an untouched CV has no content", () => {
    assert.equal(hasCvContent(createEmptyCv()), false);
  });

  it("a blank row the user added is structure, not content", () => {
    const data = addEducation(
      addProject(addExperience(addSkillGroup(createEmptyCv()))),
    );
    data.extras = [createExtraGroup()];

    assert.equal(hasCvContent(data), false);
  });

  it("whitespace-only strings count as empty — pinned on purpose", () => {
    // `.trim()` is the rule, not `!== ""`: a stray space typed into a field is
    // not something a user can lose, and prompting to protect it would train
    // people to dismiss the confirm dialog without reading it.
    const data: CvData = {
      ...createEmptyCv(),
      contact: { ...createEmptyCv().contact, fullName: "   " },
      summary: " ",
      skills: [{ group: "", items: ["  "] }],
      experience: [createExperienceItem()],
      projects: [createProjectItem()],
      education: [createEducationItem()],
      extras: [{ label: " ", items: ["\t"] }],
    };
    data.experience[0].bullets = [" "];
    data.projects[0].bullets = ["\n"];
    data.projects[0].tech = [" "];

    assert.equal(hasCvContent(data), false);
  });

  it("one contact field is content", () => {
    const data = updateContact(createEmptyCv(), { fullName: "A" });
    assert.equal(hasCvContent(data), true);

    const headline = updateContact(createEmptyCv(), { headline: "Backend" });
    assert.equal(hasCvContent(headline), true);
  });

  it("one summary character is content", () => {
    assert.equal(
      hasCvContent(updateCv(createEmptyCv(), { summary: "x" })),
      true,
    );
  });

  it("one skill item is content", () => {
    // An empty group is structure; a skill inside it is authorship.
    assert.equal(hasCvContent(addSkillGroup(createEmptyCv())), false);

    const data = addSkillItem(addSkillGroup(createEmptyCv()), 0, "Go");
    assert.equal(data.skills[0].items[0], "Go");
    assert.equal(hasCvContent(data), true);
  });

  it("a skill group label alone is content", () => {
    const data = updateSkillGroup(addSkillGroup(createEmptyCv()), 0, {
      group: "Languages",
    });
    assert.equal(hasCvContent(data), true);
  });

  it("one experience bullet is content", () => {
    const data = addBullet(
      addExperience(createEmptyCv()),
      "experience",
      0,
      "Shipped",
    );
    assert.equal(hasCvContent(data), true);
  });

  it("one extras item is content", () => {
    const data = addExtraItem(addExtraGroup(createEmptyCv()), 0, "AWS");
    assert.equal(hasCvContent(data), true);
  });

  it("one project or education field is content", () => {
    assert.equal(
      hasCvContent(
        updateProject(addProject(createEmptyCv()), 0, { name: "Q" }),
      ),
      true,
    );
    assert.equal(
      hasCvContent(
        updateEducation(addEducation(createEmptyCv()), 0, {
          institution: "NIT",
        }),
      ),
      true,
    );
  });

  it("a chosen month is content even with no text around it", () => {
    // The one field where "content" is a decision rather than characters: the
    // user picked a date, and Load example would discard it.
    const data = updateExperience(addExperience(createEmptyCv()), 0, {
      start: "2024-03",
    });
    assert.equal(hasCvContent(data), true);

    const ended = updateProject(addProject(createEmptyCv()), 0, {
      end: "2020-01",
    });
    assert.equal(hasCvContent(ended), true);
    assert.equal(ended.projects[0].current, false);
  });

  it("the shipped example has content", () => {
    assert.equal(hasCvContent(cloneCv(EXAMPLE_CV)), true);
  });
});
