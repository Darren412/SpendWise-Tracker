import type { CycleRule, CycleSchedule } from '@/types';

/**
 * Financial cycle utilities.
 *
 * A "financial month" is defined by a configurable start day.
 * Example: startDay=25 means the financial month STARTS on the 25th of
 * each calendar month and is LABELLED by the calendar month in which
 * the cycle ENDS (i.e., the next calendar month).
 *
 *   June Financial Month (startDay=25):  May 25 → June 24
 *   July Financial Month (startDay=25): June 25 → July 24
 *
 * When startDay=1, the financial month equals the standard calendar month.
 *
 * A CycleSchedule lets each financial month carry its own start day: every
 * period uses the startDay of the rule with the greatest `from ≤ P` (the
 * `from: null` base rule covers everything earlier). Periods stay contiguous:
 * end(P) = start(P+1) − 1 day, where P+1 may have a different startDay.
 */

export type CycleLike = number | CycleSchedule;

// ── Schedule primitives ─────────────────────────────────────────────────────

/** Financial-period key for a label: 'YYYY-MM'. */
export function periodKey(month: string, year: number): string {
  return `${year}-${month.padStart(2, '0')}`;
}

/** Shift a 'YYYY-MM' period key by n months (n may be negative). */
export function addPeriod(key: string, n: number): string {
  const [y, m] = key.split('-').map(Number);
  const total = y * 12 + (m - 1) + n;
  return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, '0')}`;
}

/** Uniform schedule equivalent to the legacy single start day. */
export function scheduleFromLegacy(day: number): CycleSchedule {
  const d = Number.isFinite(day) ? Math.trunc(day) : 25;
  return [{ from: null, startDay: Math.min(28, Math.max(1, d)) }];
}

const KEY_RE = /^\d{4}-(0[1-9]|1[0-2])$/;

/**
 * Validate/sort/dedupe a schedule. Always yields exactly one `from: null`
 * base rule; invalid entries are dropped, duplicate `from` keys keep the
 * LAST occurrence. If no base rule survives, one is added with fallbackDay.
 */
export function normalizeSchedule(input: unknown, fallbackDay = 25): CycleSchedule {
  const rules: CycleRule[] = [];
  const seen = new Map<string | null, number>();
  if (Array.isArray(input)) {
    for (const r of input) {
      if (!r || typeof r !== 'object') continue;
      const from = (r as CycleRule).from;
      const startDay = (r as CycleRule).startDay;
      if (from !== null && (typeof from !== 'string' || !KEY_RE.test(from))) continue;
      if (!Number.isFinite(startDay) || Math.trunc(startDay) !== startDay || startDay < 1 || startDay > 28) continue;
      const rule: CycleRule = { from, startDay };
      // duplicate `from` (incl. null) — later occurrence wins
      const idx = seen.get(from);
      if (idx === undefined) { seen.set(from, rules.length); rules.push(rule); }
      else rules[idx] = rule;
    }
  }
  const base = rules.find(r => r.from === null);
  const rest = rules.filter(r => r.from !== null).sort((a, b) => a.from!.localeCompare(b.from!));
  return [base ?? scheduleFromLegacy(fallbackDay)[0], ...rest];
}

/** Accepts a number (uniform day) or a schedule; always returns a schedule. */
export function toSchedule(cycle: CycleLike): CycleSchedule {
  return typeof cycle === 'number' ? scheduleFromLegacy(cycle) : normalizeSchedule(cycle);
}

/** Effective startDay for a financial-period key under a schedule. */
export function startDayFor(schedule: CycleSchedule, key: string): number {
  const s = normalizeSchedule(schedule);
  let day = s[0].startDay; // base rule
  for (const r of s) {
    if (r.from !== null && r.from <= key) day = r.startDay;
  }
  return day;
}

// ── Period boundaries (pure integer math) ───────────────────────────────────

interface YMD { y: number; m: number; d: number }

/** Start date of financial period `key` ('YYYY-MM') as {y,m,d}. */
function periodStartYMD(schedule: CycleSchedule, key: string): YMD {
  const [y, m] = key.split('-').map(Number);
  const day = startDayFor(schedule, key);
  if (day === 1) return { y, m, d: 1 };
  // starts on `day` of the PREVIOUS calendar month
  return m === 1 ? { y: y - 1, m: 12, d: day } : { y, m: m - 1, d: day };
}

const cmpYMD = (a: YMD, b: YMD): number =>
  a.y - b.y || a.m - b.m || a.d - b.d;

const ymdToDate = ({ y, m, d }: YMD): Date => new Date(y, m - 1, d);

// ── Public API ──────────────────────────────────────────────────────────────

/**
 * Given a date and a cycle (uniform day or schedule), returns the financial
 * { month, year } label.
 *
 * A date in calendar month M belongs to period M+1 when it is on/after
 * start(M+1), otherwise to period M.
 */
export function getFinancialPeriod(
  date: string | Date,
  cycle: CycleLike,
): { month: string; year: number } {
  const d =
    typeof date === 'string'
      ? new Date(date.includes('T') ? date : date + 'T12:00:00')
      : new Date(date);
  if (!Number.isFinite(d.getTime())) return { month: '01', year: 1970 }; // malformed — never NaN labels
  const schedule = toSchedule(cycle);

  const cal: YMD = { y: d.getFullYear(), m: d.getMonth() + 1, d: d.getDate() };
  const keyM = `${cal.y}-${String(cal.m).padStart(2, '0')}`;
  const keyNext = addPeriod(keyM, 1);

  const labelKey = cmpYMD(cal, periodStartYMD(schedule, keyNext)) >= 0 ? keyNext : keyM;
  const [y, m] = labelKey.split('-').map(Number);
  return { month: String(m).padStart(2, '0'), year: y };
}

/**
 * Returns the start and end Date objects for a given financial month period.
 * end = start(next period) − 1 day, so periods are contiguous even when
 * consecutive months use different start days.
 */
export function getFinancialMonthRange(
  month: string,
  year: number,
  cycle: CycleLike,
): { start: Date; end: Date } {
  const schedule = toSchedule(cycle);
  const key = periodKey(month, year);
  const start = ymdToDate(periodStartYMD(schedule, key));
  const next = periodStartYMD(schedule, addPeriod(key, 1));
  const end = new Date(next.y, next.m - 1, next.d - 1);
  return { start, end };
}

/**
 * Returns the current financial period based on today's date.
 */
export function getCurrentFinancialPeriod(
  cycle: CycleLike,
): { month: string; year: number } {
  return getFinancialPeriod(new Date(), cycle);
}

/**
 * Formats a financial month range as a human-readable string.
 * E.g. "May 25 – Jun 24" or "Jun 1 – Jun 30"
 */
export function formatFinancialPeriodRange(
  month: string,
  year: number,
  cycle: CycleLike,
): string {
  const { start, end } = getFinancialMonthRange(month, year, cycle);
  const fmt = (d: Date) =>
    d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  return `${fmt(start)} – ${fmt(end)}`;
}

/**
 * Human-readable label for the financial cycle start day.
 * E.g. 25 → "25th of each month"
 */
export function ordinalSuffix(n: number): string {
  const v = n % 100;
  if (v >= 11 && v <= 13) return 'th';
  const last = v % 10;
  return last === 1 ? 'st' : last === 2 ? 'nd' : last === 3 ? 'rd' : 'th';
}

export function cycleDayLabel(day: number): string {
  return `${day}${ordinalSuffix(day)} of each month`;
}

/**
 * Today's date as a "YYYY-MM-DD" string in the LOCAL timezone.
 * `new Date().toISOString().split('T')[0]` is UTC and returns yesterday's
 * date for timezones ahead of UTC during early-morning hours.
 */
export function todayLocalISO(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

// ── Schedule editing (pure functions) ───────────────────────────────────────

const iso = (d: Date): string =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/**
 * Apply `startDay` to `fromKey` and every later period until the next
 * existing explicit rule (inserts or replaces the rule at fromKey; the base
 * rule is never touched).
 */
export function setCycleFrom(schedule: CycleSchedule, fromKey: string, startDay: number): CycleSchedule {
  const s = normalizeSchedule(schedule);
  if (!KEY_RE.test(fromKey) || startDay < 1 || startDay > 28) return s;
  const rest = s.filter(r => r.from !== null && r.from !== fromKey);
  return normalizeSchedule([s[0], ...rest, { from: fromKey, startDay }]);
}

/**
 * Change only the period at `key`: sets a rule at `key` AND, unless a rule
 * already exists at key+1, inserts a rule there restoring the startDay that
 * applied to key+1 before the edit (so later months are unaffected).
 */
export function setCycleForMonthOnly(schedule: CycleSchedule, key: string, startDay: number): CycleSchedule {
  const s = normalizeSchedule(schedule);
  if (!KEY_RE.test(key) || startDay < 1 || startDay > 28) return s;
  const next = addPeriod(key, 1);
  const prevDayForNext = startDayFor(s, next);
  let out = setCycleFrom(s, key, startDay);
  if (!out.some(r => r.from === next)) {
    out = setCycleFrom(out, next, prevDayForNext);
  }
  return out;
}

/** Explicit "rewrite all history" — one uniform rule for every period. */
export function setCycleForAll(schedule: CycleSchedule, startDay: number): CycleSchedule {
  void schedule;
  return [{ from: null, startDay: Math.min(28, Math.max(1, Math.trunc(startDay))) }];
}

/** Drop the explicit rule at `key` (the base rule cannot be removed). */
export function removeCycleRule(schedule: CycleSchedule, key: string): CycleSchedule {
  const s = normalizeSchedule(schedule);
  return normalizeSchedule(s.filter(r => r.from === null || r.from !== key));
}

/** Drop rules whose startDay equals the effective day just before them. */
export function simplifySchedule(schedule: CycleSchedule): CycleSchedule {
  const s = normalizeSchedule(schedule);
  const out: CycleRule[] = [s[0]];
  let effective = s[0].startDay;
  for (const r of s.slice(1)) {
    if (r.startDay === effective) continue;
    out.push(r);
    effective = r.startDay;
  }
  return out;
}

export interface PeriodDiff {
  key: string;
  before: { start: string; end: string };
  after: { start: string; end: string };
}

const rangeISO = (schedule: CycleSchedule, key: string): { start: string; end: string } => {
  const [y, m] = key.split('-');
  const { start, end } = getFinancialMonthRange(m, Number(y), schedule);
  return { start: iso(start), end: iso(end) };
};

/** Periods (within `keys`) whose start or end changes between two schedules. */
export function diffPeriods(
  oldSchedule: CycleSchedule,
  newSchedule: CycleSchedule,
  keys: string[],
): PeriodDiff[] {
  const oldS = normalizeSchedule(oldSchedule);
  const newS = normalizeSchedule(newSchedule);
  const diffs: PeriodDiff[] = [];
  for (const key of keys) {
    const before = rangeISO(oldS, key);
    const after = rangeISO(newS, key);
    if (before.start !== after.start || before.end !== after.end) {
      diffs.push({ key, before, after });
    }
  }
  return diffs;
}

/** Periods shorter than 20 or longer than 40 days — warnings, not errors. */
export function periodLengthWarnings(
  schedule: CycleSchedule,
  keys: string[],
): { key: string; days: number }[] {
  const s = normalizeSchedule(schedule);
  const out: { key: string; days: number }[] = [];
  for (const key of keys) {
    const { start, end } = rangeISO(s, key);
    const days = Math.round((new Date(end + 'T12:00:00').getTime() - new Date(start + 'T12:00:00').getTime()) / 86400000) + 1;
    if (days < 20 || days > 40) out.push({ key, days });
  }
  return out;
}
