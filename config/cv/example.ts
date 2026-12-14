/**
 * @file
 *
 * One coherent, fictional example CV for the builder (plan `30-cv-builder.md`
 * §3). It serves two roles:
 *
 * 1. The "Load example" seed in Task 3 — a new user sees a complete, realistic
 *    engineering CV rather than an empty form.
 * 2. The review engine's clean fixture: the example is expected to produce
 *    **zero errors** and no warnings. That dual role is deliberate. If the
 *    example trips a rule, either the content is bad or the rule is wrong, and
 *    the diff shows which one moved.
 *
 * Every name, company, institution and address is invented. Contact details
 * use `example.com` so the document cannot be mistaken for a real person's.
 *
 * Data conventions come from `./types`: `""` means "absent" (never
 * `undefined`), dates are `YYYY-MM` strings, and `end` is `null` exactly when
 * `current` is true.
 */

import type { CvData } from "./types";

/** A backend-leaning full-stack engineer with ~4 years of experience. */
export const EXAMPLE_CV: CvData = {
  contact: {
    fullName: "Alex Rivera",
    headline: "Backend-leaning Full-Stack Engineer",
    email: "alex.rivera@example.com",
    phone: "+91 90000 00000",
    location: "Bengaluru, India",
    website: "https://example.com",
    linkedin: "https://linkedin.com/in/alexrivera",
    github: "https://github.com/alexrivera",
  },

  summary:
    "Backend-leaning full-stack engineer with 4 years of experience building payment and messaging systems in TypeScript, Go, and PostgreSQL. Comfortable owning a service from schema design through production on-call, and partial to measurable outcomes over rewrites.",

  skills: [
    {
      group: "Languages",
      items: ["TypeScript", "Go", "Python", "SQL"],
    },
    {
      group: "Frameworks",
      items: ["Node.js", "Next.js", "React", "FastAPI"],
    },
    {
      group: "Infrastructure",
      items: ["PostgreSQL", "Redis", "Docker", "Kubernetes", "AWS"],
    },
  ],

  experience: [
    {
      company: "Fintrail Payments",
      role: "Backend Engineer",
      location: "Bengaluru, India",
      start: "2024-04",
      end: null,
      current: true,
      bullets: [
        "Cut p95 checkout latency from 480 ms to 120 ms by adding a Redis read-through cache for merchant lookups.",
        "Migrated 14 payment-consumer services from a shared PostgreSQL schema to per-service databases with zero downtime.",
        "Led a 4-engineer team that shipped idempotent retry handling, reducing duplicate charges to 0 per 10,000 requests.",
        "Designed a ledger reconciliation job that now verifies 2.1M daily transactions and flags mismatches within 5 minutes.",
        "Automated release rollbacks, cutting mean recovery time for failed deploys from 22 minutes to 3 minutes.",
      ],
    },
    {
      company: "Northwind Labs",
      role: "Software Engineer",
      location: "Bengaluru, India",
      start: "2022-08",
      end: "2024-03",
      current: false,
      bullets: [
        "Built a Go webhook dispatcher that delivered 8M events per month with 99.95% successful first attempts.",
        "Reduced PostgreSQL query time for the activity feed from 900 ms to 140 ms with composite indexes and pagination.",
        "Instrumented the API with OpenTelemetry traces and 23 alerts, cutting time to detect incidents from 30 minutes to 6.",
        "Shipped a self-serve billing portal used by 3,200 customers, replacing a manual 2-day onboarding process.",
      ],
    },
  ],

  projects: [
    {
      name: "Ledgerline",
      link: "https://github.com/alexrivera/ledgerline",
      tech: ["TypeScript", "Fastify", "PostgreSQL"],
      start: "2023-11",
      end: "2024-06",
      current: false,
      bullets: [
        "Built a double-entry ledger API that records 5,000 transfers per second in local load tests on a single node.",
        "Designed an append-only journal with hash chaining, so 100% of balance edits are auditable and tamper-evident.",
        "Wrote 140 integration tests covering concurrency and crash recovery, keeping the build under 40 seconds.",
      ],
    },
    {
      name: "Payhook",
      link: "",
      tech: ["Go", "Redis", "Docker"],
      start: "2025-02",
      end: null,
      current: true,
      bullets: [
        "Shipped a webhook relay that retries failed deliveries with exponential backoff and a 6-attempt ceiling.",
        "Cut delivery duplication from 1.8% to 0.1% by adding idempotency keys and a dedupe window in Redis.",
        "Dockerised the stack with 3 Compose profiles, so a contributor can run the full service in under 2 minutes.",
      ],
    },
  ],

  education: [
    {
      institution: "Vidyanagar Institute of Technology",
      degree: "B.Tech in Computer Science",
      location: "Bengaluru, India",
      start: "2018-08",
      end: "2022-06",
      details:
        "CGPA 8.4/10. Coursework: databases, distributed systems, operating systems, and computer networks.",
    },
    {
      institution: "Bengaluru Polytechnic",
      degree: "Diploma in Computer Science",
      location: "Bengaluru, India",
      start: "2015-08",
      end: "2018-05",
      details:
        "Completed with 82%. Capstone built a library management system in Java for a 6,000-title collection.",
    },
  ],

  extras: [
    {
      label: "Certifications",
      items: [
        "AWS Certified Developer — Associate, 2024",
        "Redis Certified Developer, 2023",
      ],
    },
  ],
};
