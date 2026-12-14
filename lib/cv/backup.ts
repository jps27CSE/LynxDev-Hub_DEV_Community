/**
 * @file
 *
 * When to suggest a JSON backup of the CV (production review finding R-1).
 *
 * A CV lives in one browser's `localStorage` and nowhere else. Browsers clear
 * script-written storage under quota pressure, and Safari's ITP clears it after
 * roughly seven days without interaction. When that happens the next visit is
 * indistinguishable from a first visit — `loadCv` returns `empty`, and "blank is
 * not damage" means no toast — so the user concludes the app lost their CV, with
 * no warning that it could. The only useful moment to warn is *before* the loss,
 * which is what this module decides.
 *
 * Why a day: the nudge is for a CV that has been sitting in one browser (the
 * state where the only copy is at risk), not a banner over someone who started
 * ten minutes ago and has not finished. A shorter gate would teach people to
 * dismiss it before there is anything worth backing up.
 *
 * Why the export marker: a user who just downloaded a copy already has the
 * backup this prompt is asking for. `exportedAt` is stamped by the export path,
 * so the nudge stays quiet until the CV is edited again.
 *
 * Why `nowMs` is a parameter: the rule must be testable without timers or clock
 * mocking. This module is pure — no DOM, no storage, no `Date.now`.
 */

/** 24 hours. See the header for why the gate exists at all. */
export const BACKUP_NUDGE_AFTER_MS = 24 * 60 * 60 * 1000;

export type BackupNudgeInput = {
  /** `hasCvContent(data)` — an untouched form is not worth backing up. */
  hasContent: boolean;
  /** Envelope `updatedAt` of the saved CV, ISO, or null. */
  updatedAt: string | null;
  /** ISO time of the last successful export, or null if never exported. */
  exportedAt: string | null;
  /** Injected so the rule is testable without timers. */
  nowMs: number;
};

/**
 * Whether the backup prompt should be shown for this CV right now.
 *
 * - No content, no `updatedAt`, or a CV younger than
 *   {@link BACKUP_NUDGE_AFTER_MS}: `false`.
 * - Exported at or after the last edit: `false` — this exact document has a
 *   copy on disk.
 * - Otherwise (never exported, or edited after the last export): `true`.
 * - Any date that cannot be parsed is "unknown", never "ancient": `false`. A
 *   corrupted marker is not evidence of a missing backup, and a permanent nag
 *   built on a hand-edited value is worse than silence. Both timestamps this
 *   app writes come from `Date.prototype.toISOString()`, so a bad one means
 *   outside interference.
 */
export function shouldSuggestBackup(input: BackupNudgeInput): boolean {
  if (!input.hasContent) return false;
  if (input.updatedAt === null) return false;

  const updatedMs = Date.parse(input.updatedAt);
  if (!Number.isFinite(updatedMs)) return false;
  // A non-finite clock (a caller bug) would make every comparison below false
  // and fall through to `true`; refusing to nag is the safe answer.
  if (!Number.isFinite(input.nowMs)) return false;

  // Younger than the gate: a CV still being written, not one sitting at risk.
  if (input.nowMs - updatedMs < BACKUP_NUDGE_AFTER_MS) return false;

  if (input.exportedAt !== null) {
    const exportedMs = Date.parse(input.exportedAt);
    if (!Number.isFinite(exportedMs)) return false;
    // At or after the last edit: this CV is backed up.
    if (exportedMs >= updatedMs) return false;
  }

  return true;
}
