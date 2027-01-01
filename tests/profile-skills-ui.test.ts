/**
 * @file
 *
 * Structural gates for the profile skill combobox (plan 34, Task 2).
 *
 * These assertions pin source-level contracts only: the import boundary,
 * the ARIA wiring names, the cap/length guards, and that ProfileForm hands
 * skills state to SkillInput instead of rendering its old inline input.
 *
 * Rendering and keyboard behaviour — focus, arrow-key wrapping, Enter
 * selection, Escape/Tab closing, blur handling, dropdown layout in dark mode
 * and at 375px — are manual verification, not proven by these checks.
 */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

function readSource(relativePath: string): string {
  return readFileSync(new URL(relativePath, import.meta.url), "utf8");
}

/** Structural checks target code, not prose: doc comments name the traps. */
function stripComments(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
}

const skillInput = stripComments(
  readSource("../app/(routes)/profile/_components/SkillInput.tsx"),
);
const profileForm = stripComments(
  readSource("../app/(routes)/profile/_components/ProfileForm.tsx"),
);

describe("SkillInput — imports and safety boundaries", () => {
  it("imports suggestSkills and MAX_PROFILE_SKILLS from @/config/skills", () => {
    assert.match(
      skillInput,
      /import\s*\{[\s\S]*?\bsuggestSkills\b[\s\S]*?\}\s*from\s*"@\/config\/skills"/,
    );
    assert.match(
      skillInput,
      /import\s*\{[\s\S]*?\bMAX_PROFILE_SKILLS\b[\s\S]*?\}\s*from\s*"@\/config\/skills"/,
    );
  });

  it("does not import config/db or use dangerouslySetInnerHTML", () => {
    assert.equal(skillInput.includes("config/db"), false);
    assert.equal(skillInput.includes("dangerouslySetInnerHTML"), false);
  });
});

describe("SkillInput — combobox contract", () => {
  it("declares the combobox and listbox roles and ARIA attributes", () => {
    assert.match(skillInput, /role="combobox"/);
    assert.match(skillInput, /aria-expanded/);
    assert.match(skillInput, /role="listbox"/);
    assert.match(skillInput, /role="option"/);
    assert.match(skillInput, /aria-activedescendant/);
  });

  it("handles ArrowDown, ArrowUp, Enter and Escape keys", () => {
    assert.match(skillInput, /"ArrowDown"/);
    assert.match(skillInput, /"ArrowUp"/);
    assert.match(skillInput, /"Enter"/);
    assert.match(skillInput, /"Escape"/);
  });
});

describe("SkillInput — guards", () => {
  it("caps input length and blocks adding past MAX_PROFILE_SKILLS", () => {
    assert.match(skillInput, /maxLength=\{255\}/);
    assert.match(skillInput, /skills\.length\s*>=\s*MAX_PROFILE_SKILLS/);
  });
});

describe("ProfileForm — delegates skills to SkillInput", () => {
  it("renders SkillInput with skills and setSkills", () => {
    assert.match(profileForm, /<SkillInput/);
    assert.match(profileForm, /skills=\{skills\}/);
    assert.match(profileForm, /onChange=\{setSkills\}/);
  });

  it("no longer renders the old inline skill input", () => {
    assert.equal(
      profileForm.includes("Type a skill and press Enter..."),
      false,
    );
  });
});
