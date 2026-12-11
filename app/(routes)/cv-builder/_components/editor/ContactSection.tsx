"use client";

import { memo } from "react";

import { CV_LIMITS, type CvContact, type CvData } from "@/config/cv/types";
import { updateContact, updateCv } from "@/lib/cv/edit";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { EditorSection, TextField } from "./fields";

type Dispatch = (updater: (current: CvData) => CvData) => void;

type Props = {
  contact: CvContact;
  summary: string;
  dispatch: Dispatch;
};

/**
 * Contact block plus the summary. They share one card because they are the
 * only two parts of the CV that are not collections, and they are what a
 * recruiter reads first.
 *
 * Memoized on `contact` and `summary` (not the whole `CvData`): `updateContact`
 * and `updateCv` leave both slices' identity untouched when another section is
 * edited, so this card does not re-render while the user is typing in
 * experience. Handlers use the updater form so the patch always lands on the
 * current document even if this component has not re-rendered.
 *
 * `type="email"`/`type="url"` here are keyboard hints only — the form has no
 * submit step and `lib/cv/serialize.ts` decides what is acceptable. Blocking
 * input mid-typing would make a half-typed domain impossible to finish.
 */
function ContactSection({ contact, summary, dispatch }: Props) {
  return (
    <EditorSection
      id="cv-contact"
      title="Contact and summary"
      description="Your name, how to reach you, and three lines on what you do. This is the top of the page."
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <TextField
          id="cv-contact-full-name"
          label="Full name"
          value={contact.fullName}
          maxLength={CV_LIMITS.fullName}
          placeholder="Amara Osei"
          onChange={(value) =>
            dispatch((current) => updateContact(current, { fullName: value }))
          }
        />
        <TextField
          id="cv-contact-headline"
          label="Headline"
          value={contact.headline}
          maxLength={CV_LIMITS.headline}
          placeholder="Backend Engineer — distributed systems"
          onChange={(value) =>
            dispatch((current) => updateContact(current, { headline: value }))
          }
        />
        <TextField
          id="cv-contact-email"
          label="Email"
          type="email"
          value={contact.email}
          maxLength={CV_LIMITS.email}
          placeholder="you@example.com"
          onChange={(value) =>
            dispatch((current) => updateContact(current, { email: value }))
          }
        />
        <TextField
          id="cv-contact-phone"
          label="Phone"
          type="tel"
          value={contact.phone}
          maxLength={CV_LIMITS.line}
          placeholder="+91 90000 00000"
          onChange={(value) =>
            dispatch((current) => updateContact(current, { phone: value }))
          }
        />
        <TextField
          id="cv-contact-location"
          label="Location"
          value={contact.location}
          maxLength={CV_LIMITS.line}
          placeholder="Bengaluru, India"
          hint="City and country. No street address."
          onChange={(value) =>
            dispatch((current) => updateContact(current, { location: value }))
          }
        />
        <TextField
          id="cv-contact-website"
          label="Website"
          type="url"
          value={contact.website}
          maxLength={CV_LIMITS.url}
          placeholder="yourname.dev"
          onChange={(value) =>
            dispatch((current) => updateContact(current, { website: value }))
          }
        />
        <TextField
          id="cv-contact-linkedin"
          label="LinkedIn"
          type="url"
          value={contact.linkedin}
          maxLength={CV_LIMITS.url}
          placeholder="linkedin.com/in/yourname"
          onChange={(value) =>
            dispatch((current) => updateContact(current, { linkedin: value }))
          }
        />
        <TextField
          id="cv-contact-github"
          label="GitHub"
          type="url"
          value={contact.github}
          maxLength={CV_LIMITS.url}
          placeholder="github.com/yourname"
          onChange={(value) =>
            dispatch((current) => updateContact(current, { github: value }))
          }
        />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="cv-summary">Summary</Label>
        <Textarea
          id="cv-summary"
          value={summary}
          maxLength={CV_LIMITS.summary}
          rows={4}
          placeholder="Two or three sentences: what you build, the scale you have worked at, and the kind of role you want."
          aria-describedby="cv-summary-hint"
          onChange={(event) =>
            dispatch((current) =>
              updateCv(current, { summary: event.target.value }),
            )
          }
        />
        <p
          id="cv-summary-hint"
          className="text-xs text-muted-foreground"
          aria-live="polite"
        >
          {summary.length} / {CV_LIMITS.summary} characters
        </p>
      </div>
    </EditorSection>
  );
}

export default memo(ContactSection);
