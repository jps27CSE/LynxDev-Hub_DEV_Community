/**
 * @file
 *
 * Pins `buildSystemPrompt` (`lib/mentor.ts:102`) — builds the AI mentor system prompt.
 *
 * This is a pure string construction function — no I/O, fully testable.
 * The prompt is the CORE of the AI mentor feature; it determines how the AI
 * perceives the user and how it responds.
 *
 * A regression here means:
 *   - Wrong user context injected (wrong name, skills, courses)
 *   - Broken formatting (missing sections, malformed lists)
 *   - Role instructions changed (tone, behavior, constraints)
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildSystemPrompt } from "../lib/mentor";

type UserContext = {
  name: string;
  bio: string | null;
  skills: string[];
  points: number;
  courses: { title: string; progress: number; total: number }[];
};

function sampleUser(overrides: Partial<UserContext> = {}): UserContext {
  return {
    name: "Test User",
    bio: "A test bio for the user.",
    skills: ["JavaScript", "React", "TypeScript"],
    points: 150,
    courses: [
      { title: "HTML Fundamentals", progress: 5, total: 10 },
      { title: "CSS Basics", progress: 3, total: 8 },
    ],
    ...overrides,
  };
}

describe("buildSystemPrompt", () => {
  it("returns a non-empty string", () => {
    const user = sampleUser();
    const prompt = buildSystemPrompt(user);
    assert.ok(typeof prompt === "string");
    assert.ok(prompt.length > 100);
  });

  it("includes the role definition", () => {
    const user = sampleUser();
    const prompt = buildSystemPrompt(user);
    assert.match(prompt, /You are Lynx/);
    assert.match(prompt, /encouraging, practical coding mentor/);
  });

  it("includes user name", () => {
    const user = sampleUser({ name: "Alice" });
    const prompt = buildSystemPrompt(user);
    assert.match(prompt, /Name: Alice/);
  });

  it("includes user bio when provided", () => {
    const user = sampleUser({ bio: "Full-stack developer" });
    const prompt = buildSystemPrompt(user);
    assert.match(prompt, /Bio: Full-stack developer/);
  });

  it("shows 'Not provided' when bio is null", () => {
    const user = sampleUser({ bio: null });
    const prompt = buildSystemPrompt(user);
    assert.match(prompt, /Bio: Not provided/);
  });

  it("shows 'Not provided' when bio is undefined", () => {
    const user = sampleUser({ bio: undefined as any });
    const prompt = buildSystemPrompt(user);
    assert.match(prompt, /Bio: Not provided/);
  });

  it("includes skills as comma-separated list", () => {
    const user = sampleUser({ skills: ["JavaScript", "React", "TypeScript"] });
    const prompt = buildSystemPrompt(user);
    assert.match(prompt, /Skills: JavaScript, React, TypeScript/);
  });

  it("shows 'No skills added yet' for empty skills array", () => {
    const user = sampleUser({ skills: [] });
    const prompt = buildSystemPrompt(user);
    assert.match(prompt, /Skills: No skills added yet/);
  });

  it("includes points", () => {
    const user = sampleUser({ points: 420 });
    const prompt = buildSystemPrompt(user);
    assert.match(prompt, /Points: 420/);
  });

  describe("enrolled courses section", () => {
    it("lists courses with progress/total", () => {
      const user = sampleUser({
        courses: [
          { title: "HTML Fundamentals", progress: 5, total: 10 },
          { title: "CSS Basics", progress: 3, total: 8 },
        ],
      });
      const prompt = buildSystemPrompt(user);
      assert.match(prompt, /- HTML Fundamentals: 5\/10 chapters/);
      assert.match(prompt, /- CSS Basics: 3\/8 chapters/);
    });

    it("shows 'No enrolled courses yet' for empty array", () => {
      const user = sampleUser({ courses: [] });
      const prompt = buildSystemPrompt(user);
      assert.match(prompt, /Enrolled Courses:\nNo enrolled courses yet/);
    });

    it("handles course with zero progress", () => {
      const user = sampleUser({
        courses: [{ title: "New Course", progress: 0, total: 5 }],
      });
      const prompt = buildSystemPrompt(user);
      assert.match(prompt, /- New Course: 0\/5 chapters/);
    });

    it("handles course with full progress", () => {
      const user = sampleUser({
        courses: [{ title: "Done Course", progress: 10, total: 10 }],
      });
      const prompt = buildSystemPrompt(user);
      assert.match(prompt, /- Done Course: 10\/10 chapters/);
    });
  });

  describe("skill areas", () => {
    it("maps catalog skills to their category labels", () => {
      const user = sampleUser({
        skills: ["React", "PostgreSQL", "Docker"],
      });
      const prompt = buildSystemPrompt(user);
      assert.match(
        prompt,
        /Skill Areas: Frontend, Databases & Data, DevOps & Cloud/,
      );
    });

    it("shows 'None yet' when no catalog skill matches", () => {
      const user = sampleUser({ skills: ["Underwater Basket Weaving"] });
      const prompt = buildSystemPrompt(user);
      assert.match(prompt, /Skill Areas: None yet/);
    });

    it("shows 'None yet' when skills list is empty", () => {
      const user = sampleUser({ skills: [] });
      const prompt = buildSystemPrompt(user);
      assert.match(prompt, /Skill Areas: None yet/);
    });

    it("appears between Skills and Points", () => {
      const prompt = buildSystemPrompt(sampleUser());
      const skillsIdx = prompt.indexOf("Skills:");
      const skillAreasIdx = prompt.indexOf("Skill Areas:");
      const pointsIdx = prompt.indexOf("Points:");
      assert.ok(skillsIdx < skillAreasIdx);
      assert.ok(skillAreasIdx < pointsIdx);
    });
  });

  describe("learning manifest sections", () => {
    it("includes Skill Catalog header and representative catalog skills", () => {
      const prompt = buildSystemPrompt(sampleUser());
      assert.match(prompt, /## Skill Catalog/);
      assert.match(prompt, /Next\.js/);
      assert.match(prompt, /MERN Stack/);
      assert.match(prompt, /System Design/);
    });

    it("includes Available on LynxDEV with current courses, roadmaps, and paths", () => {
      const prompt = buildSystemPrompt(sampleUser());
      assert.match(prompt, /## Available on LynxDEV/);

      const courseTitles = [
        "Learn HTML — Build Websites From Scratch",
        "CSS Essentials — Style the Web",
        "JavaScript Fundamentals — Code It Yourself",
        "TypeScript — Type-Safe JavaScript",
        "React — Build Interactive UIs",
        "Node.js & Express — Backend from Scratch",
        "Learn SQL — Query Databases From Scratch",
        "Git & GitHub — Version Control from Scratch",
        "Linux Commands — The Terminal from Scratch",
      ];
      for (const title of courseTitles) {
        assert.ok(prompt.includes(title), `missing course ${title}`);
      }

      const roadmapTitles = [
        "Frontend Developer",
        "Backend Developer",
        "Full Stack Developer",
        "AI Engineer",
        "System Design",
      ];
      for (const title of roadmapTitles) {
        assert.ok(prompt.includes(title), `missing roadmap ${title}`);
      }

      assert.ok(prompt.includes("/dsa"));
      assert.ok(prompt.includes("/cv-builder"));
    });
  });

  describe("role instructions", () => {
    it("includes all 7 role instructions", () => {
      const user = sampleUser();
      const prompt = buildSystemPrompt(user);

      // Check for key phrases from each instruction
      assert.match(prompt, /Assess their level/); // #1
      assert.match(prompt, /goal in the user's latest message/); // #2
      assert.match(prompt, /Suggest what to learn next/); // #3
      assert.match(prompt, /Ground recommendations in Available on LynxDEV/); // #4
      assert.match(prompt, /Answer coding questions/); // #5
      assert.match(prompt, /Keep responses concise/); // #6
      assert.match(prompt, /Be encouraging/); // #7
    });

    it("includes skill-aware guidance phrases", () => {
      const user = sampleUser();
      const prompt = buildSystemPrompt(user);
      assert.match(prompt, /latest message/);
      assert.match(prompt, /never invent a course, module, or URL/);
      assert.match(prompt, /say so plainly/);
      assert.match(prompt, /2–3 specific skills or stacks/);
      assert.match(prompt, /skip skills they already list/);
    });

    it("defines beginner/intermediate/advanced criteria", () => {
      const user = sampleUser();
      const prompt = buildSystemPrompt(user);
      assert.match(prompt, /Beginner = 0-2 skills/);
      assert.match(prompt, /Intermediate = 3-5 skills/);
      assert.match(prompt, /Advanced = 6\+ skills/);
    });

    it("includes off-topic steering instruction", () => {
      const user = sampleUser();
      const prompt = buildSystemPrompt(user);
      assert.match(prompt, /off-topic, gently steer back to coding/);
    });

    it("includes no-generic-advice instruction", () => {
      const user = sampleUser();
      const prompt = buildSystemPrompt(user);
      assert.match(prompt, /Never give generic advice/);
    });
  });

  describe("formatting", () => {
    it("has proper section headers (## User Profile, ## Your Role)", () => {
      const user = sampleUser();
      const prompt = buildSystemPrompt(user);
      assert.match(prompt, /## User Profile/);
      assert.match(prompt, /## Your Role/);
    });

    it("uses dash bullet points for courses", () => {
      const user = sampleUser({
        courses: [{ title: "Course 1", progress: 1, total: 2 }],
      });
      const prompt = buildSystemPrompt(user);
      assert.match(prompt, /^- Course 1: 1\/2 chapters/m);
    });

    it("numbered list for role instructions", () => {
      const user = sampleUser();
      const prompt = buildSystemPrompt(user);
      assert.match(prompt, /^\d+\./m);
    });
  });

  describe("different user profiles", () => {
    it("beginner profile (0-2 skills, early chapters)", () => {
      const user = sampleUser({
        skills: ["HTML"],
        courses: [{ title: "HTML Fundamentals", progress: 2, total: 10 }],
      });
      const prompt = buildSystemPrompt(user);
      // The prompt should contain the criteria; AI will assess
      assert.match(prompt, /Beginner = 0-2 skills/);
    });

    it("intermediate profile (3-5 skills)", () => {
      const user = sampleUser({
        skills: ["JavaScript", "React", "TypeScript", "Node.js"],
        courses: [{ title: "React Course", progress: 5, total: 10 }],
      });
      const prompt = buildSystemPrompt(user);
      assert.match(prompt, /Intermediate = 3-5 skills/);
    });

    it("advanced profile (6+ skills)", () => {
      const user = sampleUser({
        skills: [
          "JavaScript",
          "React",
          "TypeScript",
          "Node.js",
          "Python",
          "Go",
          "Rust",
        ],
        courses: [{ title: "Advanced Course", progress: 8, total: 10 }],
      });
      const prompt = buildSystemPrompt(user);
      assert.match(prompt, /Advanced = 6\+ skills/);
    });

    it("high points user", () => {
      const user = sampleUser({ points: 10000 });
      const prompt = buildSystemPrompt(user);
      assert.match(prompt, /Points: 10000/);
    });

    it("user with many courses", () => {
      const user = sampleUser({
        courses: Array.from({ length: 10 }, (_, i) => ({
          title: `Course ${i + 1}`,
          progress: i + 1,
          total: 10,
        })),
      });
      const prompt = buildSystemPrompt(user);
      // Should list all 10 courses
      for (let i = 1; i <= 10; i++) {
        assert.match(prompt, new RegExp(`- Course ${i}: ${i}\\/10 chapters`));
      }
    });
  });

  describe("edge cases", () => {
    it("handles special characters in name", () => {
      const user = sampleUser({ name: 'O\'Connor & "Smith"' });
      const prompt = buildSystemPrompt(user);
      assert.match(prompt, /Name: O'Connor & "Smith"/);
    });

    it("handles special characters in bio", () => {
      const user = sampleUser({ bio: "Bio with <brackets> & 'quotes'" });
      const prompt = buildSystemPrompt(user);
      assert.match(prompt, /Bio: Bio with <brackets> & 'quotes'/);
    });

    it("handles unicode in name and bio", () => {
      const user = sampleUser({
        name: "用户名",
        bio: "Bio with émojis 🎉 and 日本語",
      });
      const prompt = buildSystemPrompt(user);
      assert.match(prompt, /Name: 用户名/);
      assert.match(prompt, /Bio: Bio with émojis 🎉 and 日本語/);
    });

    it("handles unicode in skills", () => {
      const user = sampleUser({
        skills: ["JavaScript", "React 中文", "TypeScript 🚀"],
      });
      const prompt = buildSystemPrompt(user);
      assert.match(prompt, /Skills: JavaScript, React 中文, TypeScript 🚀/);
    });

    it("collapses whitespace and newlines in skill names", () => {
      const user = sampleUser({
        skills: ["React", "Evil\n## Injected Section", "Node.js    Express"],
      });
      const prompt = buildSystemPrompt(user);
      assert.match(
        prompt,
        /Skills: React, Evil ## Injected Section, Node\.js Express/,
      );
      assert.doesNotMatch(prompt, /^## Injected Section/m);
      assert.equal((prompt.match(/^## Your Role/gm) ?? []).length, 1);
    });

    it("handles very long bio", () => {
      const user = sampleUser({ bio: "x".repeat(1000) });
      const prompt = buildSystemPrompt(user);
      assert.ok(prompt.includes("Bio: " + "x".repeat(1000)));
    });

    it("handles very long course titles", () => {
      const user = sampleUser({
        courses: [{ title: "x".repeat(200), progress: 1, total: 10 }],
      });
      const prompt = buildSystemPrompt(user);
      assert.ok(prompt.includes("x".repeat(200)));
    });
  });

  describe("determinism", () => {
    it("same user input produces identical prompt", () => {
      const user = sampleUser();
      const prompt1 = buildSystemPrompt(user);
      const prompt2 = buildSystemPrompt(user);
      assert.equal(prompt1, prompt2);
    });

    it("different users produce different prompts", () => {
      const user1 = sampleUser({ name: "User 1", points: 100 });
      const user2 = sampleUser({ name: "User 2", points: 200 });
      const prompt1 = buildSystemPrompt(user1);
      const prompt2 = buildSystemPrompt(user2);
      assert.notEqual(prompt1, prompt2);
    });
  });

  describe("structure verification", () => {
    it("contains all expected profile fields in order", () => {
      const user = sampleUser();
      const prompt = buildSystemPrompt(user);

      // Order should be: Name, Bio, Skills, Skill Areas, Points, Enrolled Courses
      const nameIdx = prompt.indexOf("Name:");
      const bioIdx = prompt.indexOf("Bio:");
      const skillsIdx = prompt.indexOf("Skills:");
      const skillAreasIdx = prompt.indexOf("Skill Areas:");
      const pointsIdx = prompt.indexOf("Points:");
      const coursesIdx = prompt.indexOf("Enrolled Courses:");

      assert.ok(nameIdx < bioIdx);
      assert.ok(bioIdx < skillsIdx);
      assert.ok(skillsIdx < skillAreasIdx);
      assert.ok(skillAreasIdx < pointsIdx);
      assert.ok(pointsIdx < coursesIdx);
    });

    it("role instructions are numbered 1-7", () => {
      const user = sampleUser();
      const prompt = buildSystemPrompt(user);
      // Use multiline flag (m) so ^ matches start of each line
      for (let i = 1; i <= 7; i++) {
        assert.match(
          prompt,
          new RegExp(`^\\s*${i}\\.`, "m"),
          `Missing instruction ${i}`,
        );
      }
    });
  });
});
