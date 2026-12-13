import { describe, it, expect } from 'vitest';
import {
  getFinancialPeriod, getFinancialMonthRange, getCurrentFinancialPeriod,
  periodKey, addPeriod, scheduleFromLegacy, normalizeSchedule, startDayFor,
  setCycleFrom, setCycleForMonthOnly, setCycleForAll, removeCycleRule,
  simplifySchedule, diffPeriods, periodLengthWarnings,
} from './financialCycle';
import type { CycleSchedule } from '@/types';

// ── Oracle: the pre-schedule (uniform start-day) implementation ─────────────
function oldGetFinancialPeriod(date: string | Date, startDay: number): { month: string; year: number } {
  const d =
    typeof date === 'string'
      ? new Date(date.includes('T') ? date : date + 'T12:00:00')
      : new Date(date);
  let calMonth = d.getMonth() + 1;
  let calYear = d.getFullYear();
  if (startDay > 1 && d.getDate() >= startDay) {
    calMonth += 1;
    if (calMonth > 12) { calMonth = 1; calYear += 1; }
  }
  return { month: calMonth.toString().padStart(2, '0'), year: calYear };
}

function oldGetFinancialMonthRange(month: string, year: number, startDay: number): { start: Date; end: Date } {
  const m = parseInt(month, 10);
  if (startDay <= 1) {
    return { start: new Date(year, m - 1, 1), end: new Date(year, m, 0) };
  }
  let startMonth = m - 1;
  let startYear = year;
  if (startMonth < 1) { startMonth = 12; startYear -= 1; }
  return {
    start: new Date(startYear, startMonth - 1, startDay),
    end: new Date(year, m - 1, startDay - 1),
  };
}

// ── Helpers ─────────────────────────────────────────────────────────────────
const iso = (d: Date): string =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

function* days(fromISO: string, toISO: string): Generator<{ iso: string; y: number; m: number; d: number }> {
  let [y, m, d] = fromISO.split('-').map(Number);
  const [ey, em, ed] = toISO.split('-').map(Number);
  const end = new Date(ey, em - 1, ed);
  for (let cur = new Date(y, m - 1, d); cur <= end; cur.setDate(cur.getDate() + 1)) {
    yield { iso: iso(cur), y: cur.getFullYear(), m: cur.getMonth() + 1, d: cur.getDate() };
  }
}

describe('uniform schedule ≡ legacy behaviour (oracle property test)', () => {
  for (const n of [1, 5, 15, 25, 28]) {
    it(`startDay=${n}: every date 2024–2028 labels identically`, () => {
      const sched = scheduleFromLegacy(n);
      for (const day of days('2024-01-01', '2028-12-31')) {
        expect(getFinancialPeriod(day.iso, sched)).toEqual(oldGetFinancialPeriod(day.iso, n));
        expect(getFinancialPeriod(day.iso, n)).toEqual(oldGetFinancialPeriod(day.iso, n)); // number overload too
      }
    });
    it(`startDay=${n}: every labelled month 2024–2028 has an identical range`, () => {
      const sched = scheduleFromLegacy(n);
      for (let y = 2024; y <= 2028; y++) {
        for (let m = 1; m <= 12; m++) {
          const mm = String(m).padStart(2, '0');
          const a = getFinancialMonthRange(mm, y, sched);
          const b = oldGetFinancialMonthRange(mm, y, n);
          expect(iso(a.start)).toBe(iso(b.start));
          expect(iso(a.end)).toBe(iso(b.end));
        }
      }
    });
  }
});

describe('mixed schedules', () => {
  // Nov'25@25 · Dec'25@1 · Jan'26@25 — Dec/Jan rollover + day-swap both ways
  // plus a Feb month pinned to day 28 and Mar'26 back to day 1.
  const SCHEDULE: CycleSchedule = [
    { from: null, startDay: 25 },
    { from: '2025-12', startDay: 1 },
    { from: '2026-01', startDay: 25 },
    { from: '2026-02', startDay: 28 },
    { from: '2026-03', startDay: 1 },
  ];

  it('every day maps to exactly one period whose [start,end] contains it', () => {
    const rangeFor = (key: string) => {
      const [y, m] = key.split('-');
      return getFinancialMonthRange(m, Number(y), SCHEDULE);
    };
    for (const day of days('2025-01-01', '2027-12-31')) {
      const p = getFinancialPeriod(day.iso, SCHEDULE);
      const { start, end } = rangeFor(periodKey(p.month, p.year));
      expect(day.iso >= iso(start)).toBe(true);   // date-level containment
      expect(day.iso <= iso(end)).toBe(true);
    }
  });

  it('consecutive periods are contiguous: end(P)+1 = start(P+1)', () => {
    for (let i = 0; i < 24; i++) {
      const key = addPeriod('2025-01', i);
      const next = addPeriod(key, 1);
      const [y1, m1] = key.split('-');
      const [y2, m2] = next.split('-');
      const r1 = getFinancialMonthRange(m1, Number(y1), SCHEDULE);
      const r2 = getFinancialMonthRange(m2, Number(y2), SCHEDULE);
      const endPlus1 = new Date(r1.end); endPlus1.setDate(endPlus1.getDate() + 1);
      expect(iso(endPlus1)).toBe(iso(r2.start));
    }
  });

  it('boundary dates land in the right period', () => {
    // Nov 2026-style boundary with mixed days (from the spec):
    const s2: CycleSchedule = [{ from: null, startDay: 25 }, { from: '2026-12', startDay: 1 }, { from: '2027-01', startDay: 25 }];
    expect(getFinancialPeriod('2026-11-24', s2)).toEqual({ month: '11', year: 2026 });
    expect(getFinancialPeriod('2026-11-25', s2)).toEqual({ month: '11', year: 2026 }); // Nov@25…
    expect(getFinancialPeriod('2026-11-30', s2)).toEqual({ month: '11', year: 2026 });
    expect(getFinancialPeriod('2026-12-01', s2)).toEqual({ month: '12', year: 2026 }); // Dec@1
    expect(getFinancialPeriod('2026-12-24', s2)).toEqual({ month: '12', year: 2026 });
    expect(getFinancialPeriod('2026-12-25', s2)).toEqual({ month: '01', year: 2027 }); // Jan@25
    expect(getFinancialPeriod('2026-12-31', s2)).toEqual({ month: '01', year: 2027 });
    // …and Nov's end stretches to Nov 30 because Dec now starts on the 1st
    const nov = getFinancialMonthRange('11', 2026, s2);
    expect(iso(nov.start)).toBe('2026-10-25');
    expect(iso(nov.end)).toBe('2026-11-30');
    const dec = getFinancialMonthRange('12', 2026, s2);
    expect(iso(dec.start)).toBe('2026-12-01');
    expect(iso(dec.end)).toBe('2026-12-24');
  });
});

describe('schedule helpers', () => {
  it('normalizeSchedule sorts, dedupes (last wins), ensures one base rule', () => {
    const s = normalizeSchedule([
      { from: '2027-01', startDay: 5 },
      { from: '2026-01', startDay: 10 },
      { from: '2026-01', startDay: 15 },
      { from: null, startDay: 25 },
      { from: null, startDay: 20 },
      { from: 'bad', startDay: 1 },
      { from: '2026-13', startDay: 1 },
      { from: '2026-06', startDay: 29 },
    ]);
    expect(s).toEqual([
      { from: null, startDay: 20 },
      { from: '2026-01', startDay: 15 },
      { from: '2027-01', startDay: 5 },
    ]);
  });

  it('startDayFor picks the last rule with from ≤ key', () => {
    const s: CycleSchedule = [
      { from: null, startDay: 25 },
      { from: '2026-01', startDay: 1 },
      { from: '2026-03', startDay: 10 },
    ];
    expect(startDayFor(s, '2025-12')).toBe(25);
    expect(startDayFor(s, '2026-01')).toBe(1);
    expect(startDayFor(s, '2026-02')).toBe(1);
    expect(startDayFor(s, '2026-03')).toBe(10);
    expect(startDayFor(s, '2030-12')).toBe(10);
  });

  it('addPeriod handles year rollover both ways', () => {
    expect(addPeriod('2026-12', 1)).toBe('2027-01');
    expect(addPeriod('2027-01', -1)).toBe('2026-12');
    expect(addPeriod('2026-06', 14)).toBe('2027-08');
  });
});

describe('schedule editing', () => {
  const base: CycleSchedule = [{ from: null, startDay: 25 }];

  it('setCycleFrom inserts a rule; later rules stay untouched', () => {
    const s = setCycleFrom([...base, { from: '2027-01', startDay: 5 }], '2026-06', 10);
    expect(startDayFor(s, '2026-05')).toBe(25);
    expect(startDayFor(s, '2026-06')).toBe(10);
    expect(startDayFor(s, '2026-12')).toBe(10);
    expect(startDayFor(s, '2027-01')).toBe(5);   // next rule wins
    expect(startDayFor(s, '2027-06')).toBe(5);
  });

  it('setCycleFrom replaces an existing rule at the same key', () => {
    const s = setCycleFrom([...base, { from: '2026-06', startDay: 10 }], '2026-06', 15);
    expect(s.filter(r => r.from === '2026-06')).toEqual([{ from: '2026-06', startDay: 15 }]);
  });

  it('setCycleForMonthOnly inserts a restore rule at key+1', () => {
    const s = setCycleForMonthOnly(base, '2026-12', 1);
    expect(startDayFor(s, '2026-11')).toBe(25);
    expect(startDayFor(s, '2026-12')).toBe(1);
    expect(startDayFor(s, '2027-01')).toBe(25);  // restored
    expect(startDayFor(s, '2030-01')).toBe(25);
  });

  it('setCycleForMonthOnly does not clobber an existing key+1 rule', () => {
    const s0: CycleSchedule = [...base, { from: '2026-08', startDay: 7 }];
    const s = setCycleForMonthOnly(s0, '2026-07', 1);
    expect(startDayFor(s, '2026-07')).toBe(1);
    expect(startDayFor(s, '2026-08')).toBe(7);   // existing rule kept
  });

  it('setCycleForMonthOnly preserves a mid-sequence day after the month', () => {
    // day 10 applies from Jan onward; pinning Dec to 1 must restore day 10 at Jan+1
    const s0: CycleSchedule = [...base, { from: '2026-01', startDay: 10 }];
    const s = setCycleForMonthOnly(s0, '2026-12', 1);
    expect(startDayFor(s, '2027-01')).toBe(10);
  });

  it('setCycleForAll collapses to one base rule', () => {
    const s = setCycleForAll([...base, { from: '2026-01', startDay: 10 }, { from: '2027-01', startDay: 5 }], 15);
    expect(s).toEqual([{ from: null, startDay: 15 }]);
  });

  it('removeCycleRule drops an explicit rule but never the base', () => {
    const s0: CycleSchedule = [...base, { from: '2026-01', startDay: 10 }];
    expect(startDayFor(removeCycleRule(s0, '2026-01'), '2026-01')).toBe(25);
    expect(removeCycleRule(s0, 'any')).toEqual(s0);
  });

  it('simplifySchedule drops redundant rules', () => {
    const s = simplifySchedule([
      { from: null, startDay: 25 },
      { from: '2026-01', startDay: 25 },  // same as effective → redundant
      { from: '2026-03', startDay: 10 },
      { from: '2026-05', startDay: 10 },  // same as previous → redundant
      { from: '2026-07', startDay: 25 },
    ]);
    expect(s).toEqual([
      { from: null, startDay: 25 },
      { from: '2026-03', startDay: 10 },
      { from: '2026-07', startDay: 25 },
    ]);
  });

  it('diffPeriods reports exactly the periods whose ranges change', () => {
    const next = setCycleForMonthOnly(base, '2026-12', 1);
    const keys = ['2026-10', '2026-11', '2026-12', '2027-01', '2027-02'];
    const diffs = diffPeriods(base, next, keys);
    // Nov's end stretches (Dec starts on the 1st); Dec itself narrows
    expect(diffs.map(d => d.key)).toEqual(['2026-11', '2026-12']);
    expect(diffs[0].before.end).toBe('2026-11-24');
    expect(diffs[0].after.end).toBe('2026-11-30');
    expect(diffs[1].before.start).toBe('2026-11-25');
    expect(diffs[1].after.start).toBe('2026-12-01');
  });

  it('periodLengthWarnings stays quiet — contiguous periods run 27–35 days', () => {
    // With startDays 1–28, the extremes are P@1→P+1@28 (27d) and P@28→P+1@1
    // (35d), so <20/>40 warnings can't fire for valid schedules — the helper
    // exists to surface any pathological schedule that ever would.
    const extreme: CycleSchedule = [
      { from: null, startDay: 28 },
      { from: '2026-02', startDay: 1 },
      { from: '2026-03', startDay: 28 },
      { from: '2026-04', startDay: 1 },
    ];
    const w = periodLengthWarnings(extreme, ['2026-01', '2026-02', '2026-03', '2026-04']);
    expect(w).toEqual([]);
    // sanity: Jan'26 = Dec28–Jan31 (35d), Feb'26 = Feb1–Feb27 (27d)
    const jan = getFinancialMonthRange('01', 2026, extreme);
    expect(iso(jan.start)).toBe('2025-12-28');
    expect(iso(jan.end)).toBe('2026-01-31');
  });
});

describe('relabel scope — only affected transactions move', () => {
  // Data labelled under uniform 25, then "Dec 2026 only → 1st" is applied.
  const OLD = scheduleFromLegacy(25);
  const NEW = setCycleForMonthOnly(OLD, '2026-12', 1);

  it('exactly the Nov 25–30 band changes label (Dec-2026 → Nov-2026)', () => {
    const moved: string[] = [];
    for (const day of days('2026-09-01', '2027-03-31')) {
      const before = getFinancialPeriod(day.iso, OLD);
      const after = getFinancialPeriod(day.iso, NEW);
      if (before.month !== after.month || before.year !== after.year) {
        moved.push(`${day.iso}: ${before.month}-${before.year}→${after.month}-${after.year}`);
      }
    }
    // ONLY Nov 25–30 moves — Dec 1–24 stays Dec-2026, Dec 25–31 stays Jan-2027
    expect(moved).toEqual([
      '2026-11-25: 12-2026→11-2026',
      '2026-11-26: 12-2026→11-2026',
      '2026-11-27: 12-2026→11-2026',
      '2026-11-28: 12-2026→11-2026',
      '2026-11-29: 12-2026→11-2026',
      '2026-11-30: 12-2026→11-2026',
    ]);
    // Dec 25–31 remains Jan-2027 in both worlds ("now Jan")
    for (const day of days('2026-12-25', '2026-12-31')) {
      expect(getFinancialPeriod(day.iso, NEW)).toEqual({ month: '01', year: 2027 });
    }
  });

  it('all-months rewrite moves every boundary band', () => {
    const ALL = setCycleForAll(OLD, 1);
    const moved: string[] = [];
    for (const day of days('2026-01-01', '2026-12-31')) {
      const before = getFinancialPeriod(day.iso, OLD);
      const after = getFinancialPeriod(day.iso, ALL);
      if (before.month !== after.month || before.year !== after.year) moved.push(day.iso);
    }
    // every 25th–month-end date shifts back one month
    expect(moved).toContain('2026-01-25');
    expect(moved).toContain('2026-12-31');
    expect(moved.length).toBeGreaterThan(60);
    expect(getFinancialPeriod('2026-06-25', ALL)).toEqual({ month: '06', year: 2026 });
    expect(getFinancialPeriod('2026-06-25', OLD)).toEqual({ month: '07', year: 2026 });
  });
});

describe('migration', () => {
  it('no stored schedule + legacy day 25 → uniform [{null,25}]', () => {
    expect(scheduleFromLegacy(25)).toEqual([{ from: null, startDay: 25 }]);
    expect(normalizeSchedule(undefined, 25)).toEqual([{ from: null, startDay: 25 }]);
    expect(normalizeSchedule([], 25)).toEqual([{ from: null, startDay: 25 }]);
  });

  it('a uniform schedule relabels nothing when data already matches', () => {
    const sched = scheduleFromLegacy(25);
    const e = { date: '2026-11-10', ...getFinancialPeriod('2026-11-10', 25) };
    const after = getFinancialPeriod(e.date, sched);
    expect(after).toEqual({ month: e.month, year: e.year });
  });
});

describe('getCurrentFinancialPeriod', () => {
  it('accepts both numbers and schedules', () => {
    const p = getCurrentFinancialPeriod(scheduleFromLegacy(1));
    const q = getCurrentFinancialPeriod(1);
    expect(p).toEqual(q);
  });
});
