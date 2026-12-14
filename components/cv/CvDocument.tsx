/**
 * @file
 *
 * Single, token-driven renderer for CV data.
 *
 * Everything here is real text inside real semantic elements (`h1`–`h3`, `p`,
 * `ul`/`li`, `a`) — there is no `dangerouslySetInnerHTML`, no HTML string
 * building and no canvas/image rendering. That is what makes the browser's
 * print-to-PDF output selectable text an ATS can read, and it is also what
 * makes user- and import-authored content safe to display: React escapes it.
 *
 * Visual layout — font family, type scale, spacing, heading treatment, section
 * order and the single accent rule — comes entirely from `CvTemplate` tokens in
 * `config/cv/templates.ts`. The component is a pure function of
 * `(data, templateId)` so the same markup can be reused by the on-screen
 * preview and, in Task 5, the print portal.
 *
 * The document is always white paper with dark ink, regardless of app theme
 * (plan D11). Dark mode styles the chrome around it, never the CV.
 *
 * Note: the test harness has no DOM renderer (plan `30-cv-builder.md` §6), so
 * this module's markup is not asserted. Its ATS claim rests on structure — one
 * column of text — while `tests/cv-templates.test.ts` asserts the tokens stay
 * inside the safe ranges.
 */

import type { CSSProperties, ReactNode } from "react";
import {
  DEFAULT_TEMPLATE_ID,
  getCvTemplate,
  type CvTemplateTokens,
} from "@/config/cv/templates";
import type {
  CvData,
  CvEducationItem,
  CvExperienceItem,
  CvProjectItem,
} from "@/config/cv/types";
import { formatRange } from "@/lib/cv/dates";
import {
  CV_PAPER_SIZES,
  DEFAULT_PAPER_SIZE,
  getCvPaperSize,
  type CvPaperSize,
} from "@/lib/cv/pages";
import { cn } from "@/lib/utils";

const INK = "#111827";
const MUTED_INK = "#4b5563";
const RULE = "#d1d5db";
const ACCENT_RULE = "#1e3a5f";

const FONT_STACKS: Record<CvTemplateTokens["fontFamily"], string> = {
  serif: 'Georgia, "Times New Roman", Times, serif',
  sans: 'Helvetica, Arial, "Helvetica Neue", system-ui, sans-serif',
};

const TRACKING: Record<CvTemplateTokens["headingTracking"], string> = {
  normal: "0",
  wide: "0.06em",
  wider: "0.12em",
};

const HEADING_TRANSFORMS: Record<
  CvTemplateTokens["headingStyle"],
  CSSProperties
> = {
  "small-caps": { fontVariantCaps: "small-caps" },
  uppercase: { textTransform: "uppercase" },
  plain: {},
};

const LINK_STYLE: CSSProperties = {
  color: "inherit",
  textDecoration: "underline",
  textDecorationThickness: "0.5pt",
  textUnderlineOffset: "1.5pt",
};

function hasText(value: string): boolean {
  return value.trim() !== "";
}

type LinkTarget = { href: string; label: string };

/**
 * Only `http:`/`https:` links reach an `href`. Imported JSON is untrusted
 * (plan D9), and a `javascript:` URL in a website field would otherwise become
 * a clickable script on our origin.
 */
function httpLink(value: string): LinkTarget | null {
  const trimmed = value.trim();
  if (!trimmed) return null;

  const candidate = /^[a-z][a-z0-9+.-]*:/i.test(trimmed)
    ? trimmed
    : `https://${trimmed}`;

  try {
    const url = new URL(candidate);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;

    const label = `${url.host}${url.pathname}${url.search}${url.hash}`.replace(
      /\/$/,
      "",
    );
    return { href: url.toString(), label };
  } catch {
    return null;
  }
}

function mailtoLink(value: string): LinkTarget | null {
  const trimmed = value.trim();
  if (!/^[^\s@]+@[^\s@]+$/.test(trimmed)) return null;
  return { href: `mailto:${trimmed}`, label: trimmed };
}

function telLink(value: string): LinkTarget | null {
  const trimmed = value.trim();
  const dialable = trimmed.replace(/[^\d+]/g, "");
  if (dialable.replace(/\D/g, "").length < 5) return null;
  return { href: `tel:${dialable}`, label: trimmed };
}

/** Renders nodes separated by a middle dot, and nothing when there are none. */
function MetaLine({
  parts,
  style,
}: {
  parts: ReactNode[];
  style: CSSProperties;
}) {
  if (parts.length === 0) return null;

  return (
    <p style={style}>
      {parts.map((part, index) => (
        <span key={index}>
          {index > 0 ? " · " : null}
          {part}
        </span>
      ))}
    </p>
  );
}

/** Title + optional meta line on the left, dates on the right. */
function EntryHeading({
  title,
  meta,
  dateRange,
}: {
  title: string;
  meta: ReactNode[];
  dateRange: string;
}) {
  return (
    <div
      style={{
        display: "flex",
        justifyContent: "space-between",
        alignItems: "baseline",
        gap: "5mm",
      }}
    >
      <div style={{ minWidth: 0 }}>
        <h3 style={{ margin: 0, fontSize: "inherit", fontWeight: 700 }}>
          {title || "\u00A0"}
        </h3>
        {meta.length > 0 && (
          <MetaLine
            parts={meta}
            style={{ margin: "1pt 0 0", color: MUTED_INK }}
          />
        )}
      </div>
      {dateRange && (
        <p
          style={{
            margin: 0,
            whiteSpace: "nowrap",
            color: MUTED_INK,
            fontSize: "0.95em",
          }}
        >
          {dateRange}
        </p>
      )}
    </div>
  );
}

function BulletList({ bullets, gapPt }: { bullets: string[]; gapPt: number }) {
  const visible = bullets.filter(hasText);
  if (visible.length === 0) return null;

  return (
    <ul
      style={{ margin: "2pt 0 0", paddingLeft: "15pt", listStyleType: "disc" }}
    >
      {visible.map((bullet, index) => (
        <li key={index} style={{ marginTop: index === 0 ? 0 : `${gapPt}pt` }}>
          {bullet}
        </li>
      ))}
    </ul>
  );
}

function ExperienceEntry({
  item,
  style,
  bulletGapPt,
}: {
  item: CvExperienceItem;
  style: CSSProperties;
  bulletGapPt: number;
}) {
  const title = hasText(item.role) ? item.role : item.company;
  const meta: ReactNode[] = [];

  if (hasText(item.role) && hasText(item.company)) meta.push(item.company);
  if (hasText(item.location)) meta.push(item.location);

  return (
    <article style={style}>
      <EntryHeading
        title={title}
        meta={meta}
        dateRange={formatRange(item.start, item.end, item.current)}
      />
      <BulletList bullets={item.bullets} gapPt={bulletGapPt} />
    </article>
  );
}

function ProjectEntry({
  item,
  style,
  bulletGapPt,
}: {
  item: CvProjectItem;
  style: CSSProperties;
  bulletGapPt: number;
}) {
  const link = httpLink(item.link);
  const meta: ReactNode[] = [];

  const tech = item.tech.filter(hasText);
  if (tech.length > 0) meta.push(tech.join(", "));
  if (link) {
    meta.push(
      <a key="link" href={link.href} style={LINK_STYLE}>
        {link.label}
      </a>,
    );
  }

  return (
    <article style={style}>
      <EntryHeading
        title={hasText(item.name) ? item.name : "Project"}
        meta={meta}
        dateRange={formatRange(item.start ?? "", item.end, item.current)}
      />
      <BulletList bullets={item.bullets} gapPt={bulletGapPt} />
    </article>
  );
}

function EducationEntry({
  item,
  style,
}: {
  item: CvEducationItem;
  style: CSSProperties;
}) {
  const meta: ReactNode[] = [];

  if (hasText(item.degree)) meta.push(item.degree);
  if (hasText(item.location)) meta.push(item.location);

  return (
    <article style={style}>
      <EntryHeading
        title={hasText(item.institution) ? item.institution : "Education"}
        meta={meta}
        dateRange={formatRange(item.start ?? "", item.end, false)}
      />
      {hasText(item.details) && (
        <p style={{ margin: "2pt 0 0", whiteSpace: "pre-line" }}>
          {item.details}
        </p>
      )}
    </article>
  );
}

export type CvDocumentProps = {
  data: CvData;
  templateId?: string;
  paperSize?: CvPaperSize;
  className?: string;
};

export function CvDocument({
  data,
  templateId,
  paperSize,
  className,
}: CvDocumentProps) {
  // `getCvTemplate` never throws: an unknown id falls back to `standard`.
  const template = getCvTemplate(templateId ?? DEFAULT_TEMPLATE_ID);
  const { tokens } = template;
  const compact = tokens.density === "compact";
  const paper = getCvPaperSize(paperSize ?? DEFAULT_PAPER_SIZE);

  const headingStyle: CSSProperties = {
    margin: 0,
    fontSize: `${tokens.bodySizePt + 1}pt`,
    fontWeight: 700,
    letterSpacing: TRACKING[tokens.headingTracking],
    ...HEADING_TRANSFORMS[tokens.headingStyle],
  };
  const sectionStyle: CSSProperties = {
    marginTop: `${tokens.sectionGapMm}mm`,
  };
  const sectionHeadingStyle: CSSProperties = {
    ...headingStyle,
    marginBottom: compact ? "2pt" : "3pt",
  };
  const entryGap = `${compact ? 2.5 : 3}mm`;
  const bulletGapPt = compact ? 1 : 2;

  const contact = data.contact;

  // Contact line: every present field, skipping empties so no dangling
  // separators appear. Invalid values still render as plain text; only
  // `http:`/`https:` values get an `href`.
  const contactParts: ReactNode[] = [];
  const email = mailtoLink(contact.email);
  if (hasText(contact.email)) {
    contactParts.push(
      email ? (
        <a key="email" href={email.href} style={LINK_STYLE}>
          {email.label}
        </a>
      ) : (
        contact.email.trim()
      ),
    );
  }
  const phone = telLink(contact.phone);
  if (hasText(contact.phone)) {
    contactParts.push(
      phone ? (
        <a key="phone" href={phone.href} style={LINK_STYLE}>
          {phone.label}
        </a>
      ) : (
        contact.phone.trim()
      ),
    );
  }
  if (hasText(contact.location)) contactParts.push(contact.location.trim());

  const websiteFields: Array<{ key: string; value: string }> = [
    { key: "website", value: contact.website },
    { key: "linkedin", value: contact.linkedin },
    { key: "github", value: contact.github },
  ];
  for (const field of websiteFields) {
    if (!hasText(field.value)) continue;
    const link = httpLink(field.value);
    contactParts.push(
      link ? (
        <a key={field.key} href={link.href} style={LINK_STYLE}>
          {link.label}
        </a>
      ) : (
        field.value.trim()
      ),
    );
  }

  const header = (
    <header key="contact">
      <h1
        style={{
          margin: 0,
          fontSize: `${tokens.nameSizePt}pt`,
          lineHeight: 1.15,
          fontWeight: 700,
          letterSpacing: "0",
        }}
      >
        {hasText(contact.fullName) ? contact.fullName : "\u00A0"}
      </h1>

      {hasText(contact.headline) && (
        <p
          style={{
            margin: "2pt 0 0",
            fontSize: `${tokens.bodySizePt + 0.5}pt`,
            color: MUTED_INK,
          }}
        >
          {contact.headline}
        </p>
      )}

      <MetaLine
        parts={contactParts}
        style={{ margin: "3pt 0 0", color: MUTED_INK }}
      />

      <div
        aria-hidden="true"
        style={{
          height: tokens.accentRule ? "2pt" : "1pt",
          backgroundColor: tokens.accentRule ? ACCENT_RULE : RULE,
          marginTop: "5pt",
        }}
      />
    </header>
  );

  const experience = data.experience.filter(
    (item) =>
      hasText(item.role) ||
      hasText(item.company) ||
      hasText(item.location) ||
      item.bullets.some(hasText),
  );

  const projects = data.projects.filter(
    (item) =>
      hasText(item.name) ||
      hasText(item.link) ||
      item.tech.some(hasText) ||
      item.bullets.some(hasText),
  );

  const education = data.education.filter(
    (item) =>
      hasText(item.institution) ||
      hasText(item.degree) ||
      hasText(item.details),
  );

  const skillGroups = data.skills.filter((group) => group.items.some(hasText));

  const extraGroups = data.extras
    .map((group) => ({ ...group, items: group.items.filter(hasText) }))
    .filter((group) => group.items.length > 0);

  return (
    <div
      className={cn("cv-document", className)}
      data-cv-document=""
      style={{
        width: `${paper.widthMm}mm`,
        minHeight: `${paper.heightMm}mm`,
        padding: `${tokens.marginMm}mm`,
        backgroundColor: "#ffffff",
        color: INK,
        fontFamily: FONT_STACKS[tokens.fontFamily],
        fontSize: `${tokens.bodySizePt}pt`,
        lineHeight: tokens.lineHeight,
        boxSizing: "border-box",
        overflowWrap: "break-word",
      }}
    >
      {template.sectionOrder.map((section) => {
        switch (section) {
          case "contact":
            return header;

          case "summary":
            // Lead paragraph rather than a headed section: the header block
            // already establishes the document, and a "Summary" heading
            // immediately under it reads as noise.
            return hasText(data.summary) ? (
              <p
                key="summary"
                style={{
                  margin: `${tokens.sectionGapMm}mm 0 0`,
                  whiteSpace: "pre-line",
                }}
              >
                {data.summary}
              </p>
            ) : null;

          case "experience":
            return experience.length > 0 ? (
              <section key="experience" style={sectionStyle}>
                <h2 style={sectionHeadingStyle}>Experience</h2>
                {experience.map((item, index) => (
                  <ExperienceEntry
                    key={index}
                    item={item}
                    style={{ marginTop: index === 0 ? 0 : entryGap }}
                    bulletGapPt={bulletGapPt}
                  />
                ))}
              </section>
            ) : null;

          case "projects":
            return projects.length > 0 ? (
              <section key="projects" style={sectionStyle}>
                <h2 style={sectionHeadingStyle}>Projects</h2>
                {projects.map((item, index) => (
                  <ProjectEntry
                    key={index}
                    item={item}
                    style={{ marginTop: index === 0 ? 0 : entryGap }}
                    bulletGapPt={bulletGapPt}
                  />
                ))}
              </section>
            ) : null;

          case "skills":
            return skillGroups.length > 0 ? (
              <section key="skills" style={sectionStyle}>
                <h2 style={sectionHeadingStyle}>Skills</h2>
                <ul
                  style={{
                    margin: 0,
                    paddingLeft: 0,
                    listStyleType: "none",
                  }}
                >
                  {skillGroups.map((group, index) => (
                    <li
                      key={index}
                      style={{ marginTop: index === 0 ? 0 : "1.5pt" }}
                    >
                      {hasText(group.group) && (
                        <span style={{ fontWeight: 700 }}>{group.group}: </span>
                      )}
                      <span>{group.items.filter(hasText).join(", ")}</span>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null;

          case "education":
            return education.length > 0 ? (
              <section key="education" style={sectionStyle}>
                <h2 style={sectionHeadingStyle}>Education</h2>
                {education.map((item, index) => (
                  <EducationEntry
                    key={index}
                    item={item}
                    style={{ marginTop: index === 0 ? 0 : entryGap }}
                  />
                ))}
              </section>
            ) : null;

          case "extras":
            // Each extras group gets its own standard heading ("Certifications",
            // "Publications", …) instead of an umbrella "Extras" heading an ATS
            // would not recognise.
            return extraGroups.length > 0
              ? extraGroups.map((group, index) => (
                  <section key={`extras-${index}`} style={sectionStyle}>
                    <h2 style={sectionHeadingStyle}>
                      {hasText(group.label) ? group.label : "Additional"}
                    </h2>
                    <ul
                      style={{
                        margin: 0,
                        paddingLeft: "15pt",
                        listStyleType: "disc",
                      }}
                    >
                      {group.items.map((item, itemIndex) => (
                        <li
                          key={itemIndex}
                          style={{
                            marginTop: itemIndex === 0 ? 0 : "1.5pt",
                          }}
                        >
                          {item}
                        </li>
                      ))}
                    </ul>
                  </section>
                ))
              : null;

          default: {
            const exhaustive: never = section;
            return exhaustive;
          }
        }
      })}
    </div>
  );
}
