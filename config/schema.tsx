import {
  bigint,
  boolean,
  index,
  int,
  json,
  mysqlTable,
  text,
  timestamp,
  uniqueIndex,
  varchar,
} from "drizzle-orm/mysql-core";
import { SITE_NOTICE_TITLE_MAX } from "@/config/site-notice";

export const usersTable = mysqlTable("users", {
  id: int().primaryKey().autoincrement(),
  clerk_id: varchar("clerk_id", { length: 255 }).unique(),
  name: varchar({ length: 255 }).notNull(),
  email: varchar({ length: 255 }).notNull().unique(),
  bio: text(),
  skills: json(),
  points: int().default(0),
  subscription: varchar({ length: 255 }),
});

export const courses = mysqlTable("courses", {
  id: int().primaryKey().autoincrement(),
  title: varchar({ length: 255 }).notNull(),
  description: text().notNull(),
  icon: varchar({ length: 255 }),
  difficulty: varchar({ length: 50 }).notNull().default("Beginner"),
  category: varchar({ length: 100 }),
  order_index: int("order_index").default(0),
  is_published: boolean("is_published").default(true),
  chapter_count: int("chapter_count").default(0).notNull(),
});

export const chapters = mysqlTable("chapters", {
  id: int().primaryKey().autoincrement(),
  course_id: int("course_id")
    .references(() => courses.id)
    .notNull(),
  title: varchar({ length: 255 }).notNull(),
  content: json().notNull(),
  order_index: int("order_index").default(0),
  points_reward: int("points_reward").default(10),
});

export const enrollments = mysqlTable(
  "enrollments",
  {
    id: int().primaryKey().autoincrement(),
    user_id: int("user_id")
      .references(() => usersTable.id)
      .notNull(),
    course_id: int("course_id")
      .references(() => courses.id)
      .notNull(),
    progress: json(),
    started_at: timestamp("started_at").defaultNow(),
    updated_at: timestamp("updated_at").defaultNow(),
    completed_at: timestamp("completed_at"),
  },
  (table) => [
    uniqueIndex("enrollments_user_id_course_id_idx").on(
      table.user_id,
      table.course_id,
    ),
  ],
);

export const interviewCategories = mysqlTable("interview_categories", {
  id: int().primaryKey().autoincrement(),
  name: varchar({ length: 100 }).notNull(),
  slug: varchar({ length: 100 }).notNull().unique(),
  description: text().notNull(),
  icon: varchar({ length: 10 }),
  color: varchar({ length: 50 }),
  order_index: int("order_index").default(0),
});

export const interviewCategoryChapters = mysqlTable(
  "interview_category_chapters",
  {
    id: int().primaryKey().autoincrement(),
    category_id: int("category_id")
      .references(() => interviewCategories.id)
      .notNull(),
    chapter_id: int("chapter_id")
      .references(() => interviewChapters.id)
      .notNull(),
    order_index: int("order_index").default(0),
  },
);

export const interviewChapters = mysqlTable("interview_chapters", {
  id: int().primaryKey().autoincrement(),
  title: varchar({ length: 255 }).notNull(),
  content: json().notNull(),
});

export const interviewQuestions = mysqlTable("interview_questions", {
  id: int().primaryKey().autoincrement(),
  question: text().notNull(),
  answer: text().notNull(),
  difficulty: varchar({ length: 20 }).notNull().default("medium"),
  tags: json(),
  is_top50: boolean("is_top50").default(false),
});

export const interviewQuestionChapters = mysqlTable(
  "interview_question_chapters",
  {
    id: int().primaryKey().autoincrement(),
    question_id: int("question_id")
      .references(() => interviewQuestions.id)
      .notNull(),
    chapter_id: int("chapter_id")
      .references(() => interviewChapters.id)
      .notNull(),
  },
);

export const mentorConversations = mysqlTable("mentor_conversations", {
  id: int().primaryKey().autoincrement(),
  user_id: int("user_id")
    .references(() => usersTable.id)
    .notNull(),
  messages: json().notNull(),
  created_at: timestamp("created_at").defaultNow(),
  updated_at: timestamp("updated_at").defaultNow(),
});

export const rateLimits = mysqlTable("rate_limits", {
  bucket: varchar({ length: 255 }).primaryKey(),
  window_start: bigint("window_start", { mode: "number" }).notNull(),
  count: int().notNull().default(0),
});

export const problems = mysqlTable("problems", {
  id: int().primaryKey().autoincrement(),
  title: varchar({ length: 255 }).notNull(),
  description: text().notNull(),
  difficulty: varchar({ length: 20 }).notNull().default("medium"),
  category: varchar({ length: 100 }),
  tags: json(),
  starter_code: text("starter_code"),
  solution_code: text("solution_code"),
  test_cases: json("test_cases"),
  order_index: int("order_index").default(0),
});

export const feedbackTickets = mysqlTable(
  "feedback_tickets",
  {
    id: int().primaryKey().autoincrement(),
    user_id: int("user_id")
      .references(() => usersTable.id)
      .notNull(),
    title: varchar({ length: 120 }).notNull(),
    message: text().notNull(),
    category: varchar({ length: 20 }).default("other"),
    status: varchar({ length: 20 }).default("open"),
    admin_notes: text("admin_notes"),
    metadata: json(),
    created_at: timestamp("created_at").defaultNow(),
    updated_at: timestamp("updated_at").defaultNow().onUpdateNow(),
    resolved_at: timestamp("resolved_at"),
    is_deleted: boolean("is_deleted").default(false),
  },
  (table) => [
    index("feedback_user_idx").on(
      table.user_id,
      table.is_deleted,
      table.created_at,
    ),
    index("feedback_admin_list_idx").on(table.status, table.created_at),
  ],
);

export const siteNotices = mysqlTable("site_notices", {
  id: int().primaryKey(),
  is_enabled: boolean("is_enabled").notNull().default(false),
  severity: varchar({ length: 10 }).notNull().default("info"),
  display: varchar({ length: 10 }).notNull().default("banner"),
  title: varchar({ length: SITE_NOTICE_TITLE_MAX })
    .notNull()
    .default("Heads up"),
  message: text().notNull(),
  expires_at: timestamp("expires_at"),
  updated_at: timestamp("updated_at").notNull().defaultNow().onUpdateNow(),
  updated_by: varchar("updated_by", { length: 255 }),
});

export const sdUserState = mysqlTable("sd_user_state", {
  user_id: int("user_id")
    .references(() => usersTable.id)
    .primaryKey(),
  lessons_completed: json(),
  tasks: json(),
  updated_at: timestamp("updated_at").defaultNow().onUpdateNow(),
});

export const dsaUserState = mysqlTable("dsa_user_state", {
  user_id: int("user_id")
    .references(() => usersTable.id)
    .primaryKey(),
  lessons_completed: json(),
  tasks: json(),
  updated_at: timestamp("updated_at").defaultNow().onUpdateNow(),
});

/**
 * Per-task state, one row per (user, task). Replaces the single JSON blob
 * `sd_user_state.tasks`, which rewrote all 15 tasks on every save — O(N) write
 * amplification that grew with learner progress (production review §8.5).
 */
export const sdTaskState = mysqlTable(
  "sd_task_state",
  {
    id: int().primaryKey().autoincrement(),
    user_id: int("user_id")
      .references(() => usersTable.id)
      .notNull(),
    task_slug: varchar("task_slug", { length: 120 }).notNull(),
    graph: json(),
    criteria_met: json(),
    attempts: int().default(0),
    revealed: json(),
    updated_at: timestamp("updated_at").defaultNow().onUpdateNow(),
  },
  (t) => [
    uniqueIndex("sd_task_state_user_task_idx").on(t.user_id, t.task_slug),
  ],
);

/**
 * A member's own AI provider credential, sealed at rest (plan 31, D1 / D13).
 *
 * ## Why this is its own table and must never be a column on `users`
 *
 * `app/api/user/route.ts:62` returns `NextResponse.json({ ...user, clerk_id })`
 * — the whole row, spread, on every sign-in sync — and `:77` returns
 * `created[0]` raw. Ten call sites also do `db.select()` from `usersTable` with
 * no field list. A `secret` column on `users` would therefore ship ciphertext to
 * the browser from two endpoints and pull it into memory everywhere, on paths
 * that have nothing to do with AI. With a separate table, a `select()` on
 * `users` **structurally cannot** return it. The temptation to "just add a
 * column" is the whole reason this comment exists.
 *
 * ## Columns
 *
 * - `secret` is `base64(iv).base64(tag).base64(ciphertext)` (lib/crypto/seal.ts)
 *   and is `NULL` after a delete. Nothing else may read it: `loadCredential` is
 *   the only reader, and `getCredentialMetadata` exists so the UI never has to.
 * - `key_version` is mandatory, not decoration: without it, rotating the master
 *   key makes every stored credential permanently undecryptable (D6, §5.5).
 * - `last4` is plaintext on purpose — four characters of a 40+ character secret
 *   carry negligible entropy, and it is what makes "····4f2a" recognisable
 *   (D4). It is never enough to reconstruct the key.
 * - `provider_id` / `model` are plaintext because they are not secrets, so the
 *   settings page never touches the cipher (§5.3).
 *
 * One row per user (`uniqueIndex` on `user_id`), not one per provider: v1
 * supports exactly one active credential per account. The unique index also
 * serves the foreign key, so no second index is needed.
 */
export const aiCredentials = mysqlTable(
  "ai_credentials",
  {
    id: int().primaryKey().autoincrement(),
    user_id: int("user_id")
      .references(() => usersTable.id, { onDelete: "cascade" })
      .notNull(),
    provider_id: varchar("provider_id", { length: 32 }).notNull(),
    model: varchar("model", { length: 80 }).notNull(),
    // base64(iv).base64(tag).base64(ct) — NULL after a delete (D13).
    secret: text("secret"),
    key_version: int("key_version").notNull().default(1),
    last4: varchar("last4", { length: 4 }),
    model_last_verified_at: timestamp("model_last_verified_at"),
    created_at: timestamp("created_at").defaultNow().notNull(),
    updated_at: timestamp("updated_at").defaultNow().onUpdateNow().notNull(),
  },
  (t) => [uniqueIndex("ai_credentials_user_uq").on(t.user_id)],
);
