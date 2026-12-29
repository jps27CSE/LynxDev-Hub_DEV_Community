/**
 * @file
 *
 * Gates for the "Ask Lynx" in-context entry points (plan 33, Task 5).
 *
 * The component itself is rendered with `react-dom/server`, so the href is
 * asserted from real markup rather than from the expression that builds it.
 * The three host pages are checked structurally: each must pass the exact
 * typed ref and prompt for its surface, and the button must sit before the
 * neighbouring control named in the plan.
 *
 * What a green tick here does NOT mean: that the button looks right at 375 px
 * or 1440 px in dark mode, or that clicking it actually lands on `/mentor`
 * with the server-resolved chip. Those remain manual browser checks.
 */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { AskMentorButton } from "../components/mentor/AskMentorButton";

function readSource(relativePath: string): string {
  return readFileSync(new URL(relativePath, import.meta.url), "utf8");
}

/** Structural checks target code, not prose: doc comments name the traps. */
function stripComments(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
}

const componentSource = stripComments(
  readSource("../components/mentor/AskMentorButton.tsx"),
);
const learnPage = stripComments(
  readSource("../app/(routes)/learn/[courseId]/[chapterId]/page.tsx"),
);
const problemPane = stripComments(
  readSource("../app/(routes)/problems/[slug]/_components/ProblemPane.tsx"),
);
const dsaLessonView = stripComments(
  readSource("../components/dsa/DsaLessonView.tsx"),
);

describe("AskMentorButton — rendered contract", () => {
  it("renders a link whose query encodes the ref and prompt", () => {
    const html = renderToStaticMarkup(
      createElement(AskMentorButton, {
        contextRef: "problem:db:123",
        prompt: "Help me approach this problem.",
      }),
    );

    assert.match(html, /^<a /);
    assert.match(
      html,
      /href="\/mentor\?context=problem%3Adb%3A123&amp;prompt=Help%20me%20approach%20this%20problem\."/,
    );
    assert.match(html, /aria-label="Ask Lynx"/);
    assert.match(html, /hidden sm:inline">Ask Lynx</);
  });

  it("keeps the default label configurable and the icon always visible", () => {
    const html = renderToStaticMarkup(
      createElement(AskMentorButton, {
        contextRef: "lesson:1:2",
        prompt: "Walk me through this chapter.",
        label: "Ask the mentor",
      }),
    );

    assert.match(html, /aria-label="Ask the mentor"/);
    assert.match(html, /hidden sm:inline">Ask the mentor</);
    assert.match(html, /<svg[\s\S]*lucide-bot/);
  });

  it("stays a server-safe Link with no client boundary", () => {
    assert.equal(
      componentSource.includes('"use client"') ||
        componentSource.includes("'use client'"),
      false,
    );
    assert.match(componentSource, /from "next\/link"/);
  });
});

describe("mentor entry placements", () => {
  it("course chapter header: lesson ref before Previous", () => {
    assert.match(
      learnPage,
      /contextRef=\{`lesson:\$\{course\.id\}:\$\{chapter\.id\}`\}/,
    );
    assert.match(learnPage, /prompt="Walk me through this chapter\."/);
    assert.match(
      learnPage,
      /import \{ AskMentorButton \} from "@\/components\/mentor\/AskMentorButton"/,
    );

    const askAt = learnPage.indexOf("<AskMentorButton");
    const prevAt = learnPage.indexOf("{prevChapter && (");
    assert.ok(askAt >= 0 && prevAt > askAt);
    assert.equal(learnPage.includes("MENTOR_ENABLED"), false);
  });

  it("problem workspace header: problem ref before Mark solved", () => {
    assert.match(problemPane, /contextRef=\{`problem:\$\{problem\.key\}`\}/);
    assert.match(problemPane, /prompt="Help me approach this problem\."/);
    assert.match(
      problemPane,
      /import \{ AskMentorButton \} from "@\/components\/mentor\/AskMentorButton"/,
    );

    const askAt = problemPane.indexOf("<AskMentorButton");
    const solvedAt = problemPane.indexOf('"Mark solved"');
    assert.ok(askAt >= 0 && solvedAt > askAt);
    assert.equal(problemPane.includes("MENTOR_ENABLED"), false);
  });

  it("DSA lesson header: dsa ref beside the lesson meta", () => {
    assert.match(
      dsaLessonView,
      /contextRef=\{`dsa:\$\{moduleSlug\}:\$\{lesson\.slug\}`\}/,
    );
    assert.match(
      dsaLessonView,
      /prompt="Explain this lesson with an example\."/,
    );
    assert.match(
      dsaLessonView,
      /import \{ AskMentorButton \} from "@\/components\/mentor\/AskMentorButton"/,
    );

    const headerAt = dsaLessonView.indexOf('<header className="mt-6">');
    const askAt = dsaLessonView.indexOf("<AskMentorButton", headerAt);
    const headingAt = dsaLessonView.indexOf("<h1", headerAt);
    assert.ok(headerAt >= 0 && askAt > headerAt && headingAt > askAt);
    assert.equal(dsaLessonView.includes("MENTOR_ENABLED"), false);
  });
});
