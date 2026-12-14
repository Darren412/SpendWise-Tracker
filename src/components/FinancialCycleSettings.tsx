'use client';

import { useMemo, useState } from 'react';
import {
  Settings, Calendar, Info, Check, RotateCcw,
  ChevronLeft, ChevronRight, Pencil, Trash2, AlertTriangle,
} from 'lucide-react';
import { useBudgetStore } from '@/store/budgetStore';
import {
  formatFinancialPeriodRange, ordinalSuffix, startDayFor, periodKey, addPeriod,
  getFinancialPeriod, normalizeSchedule,
  setCycleFrom, setCycleForMonthOnly, setCycleForAll,
  diffPeriods, periodLengthWarnings,
} from '@/utils/financialCycle';
import Toast from '@/components/Toast';
import type { CycleSchedule } from '@/types';

const PRESET_DAYS = [1, 5, 10, 15, 20, 25, 28];
const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const keyLabel = (key: string): string => {
  const [y, m] = key.split('-');
  return `${MONTH_NAMES[Number(m) - 1]} ${y}`;
};

type Scope = 'only' | 'from' | 'all';

export default function FinancialCycleSettings({ defaultOpen = false }: { defaultOpen?: boolean }) {
  const {
    cycleSchedule, selectedMonth, selectedYear, expenses, income,
    changeCycleForMonth, changeCycleFrom, changeCycleForAll,
    removeCycleRule, setCycleSchedule,
  } = useBudgetStore();

  const schedule = useMemo(() => normalizeSchedule(cycleSchedule), [cycleSchedule]);
  const selectedKey = periodKey(selectedMonth, selectedYear);
  const selectedDay = startDayFor(schedule, selectedKey);
  const selectedRange = formatFinancialPeriodRange(selectedMonth, selectedYear, schedule);

  const [open, setOpen] = useState(defaultOpen);

  // ── Schedule-list row editing ──────────────────────────────────────────
  const [editingFrom, setEditingFrom] = useState<string | null | undefined>(undefined); // undefined = none
  const [editDay, setEditDay] = useState(1);
  const [removingKey, setRemovingKey] = useState<string | null>(null);

  // ── Change-cycle form ──────────────────────────────────────────────────
  const [formKey, setFormKey] = useState(selectedKey);
  const [formDay, setFormDay] = useState(selectedDay);
  const [scope, setScope] = useState<Scope>('only');
  const [dayError, setDayError] = useState('');
  const [confirmAll, setConfirmAll] = useState(false);
  const [toast, setToast] = useState('');

  const openPanel = () => {
    setOpen(o => !o);
    setFormKey(periodKey(selectedMonth, selectedYear));
    setFormDay(startDayFor(schedule, periodKey(selectedMonth, selectedYear)));
    setScope('only');
    setDayError('');
    setConfirmAll(false);
    setEditingFrom(undefined);
    setRemovingKey(null);
  };

  /** The schedule the form would produce (before simplify). */
  const draft: CycleSchedule = useMemo(() => {
    if (scope === 'all') return setCycleForAll(schedule, formDay);
    if (scope === 'from') return setCycleFrom(schedule, formKey, formDay);
    return setCycleForMonthOnly(schedule, formKey, formDay);
  }, [schedule, scope, formKey, formDay]);

  /** Periods the draft changes — rules' neighbourhoods only can move. */
  const diffs = useMemo(() => {
    const keys = new Set<string>();
    for (const r of [...schedule, ...draft]) {
      if (r.from) { keys.add(r.from); keys.add(addPeriod(r.from, -1)); }
    }
    keys.add(formKey); keys.add(addPeriod(formKey, -1)); keys.add(selectedKey);
    // A rewrite-all can move any labelled period — include every txn period
    // and its predecessor so the preview never under-reports.
    if (scope === 'all') {
      for (const t of [...expenses, ...income]) {
        const p = getFinancialPeriod(t.date, schedule);
        const k = periodKey(p.month, p.year);
        keys.add(k); keys.add(addPeriod(k, -1));
      }
    }
    return diffPeriods(schedule, draft, [...keys].sort());
  }, [schedule, draft, formKey, selectedKey, scope, expenses, income]);

  const warnings = useMemo(
    () => periodLengthWarnings(draft, diffs.map(d => d.key)),
    [draft, diffs]);

  /** Transactions whose label changes under the draft, counted per diff row. */
  const movedByKey = useMemo(() => {
    const counts = new Map<string, number>();
    if (diffs.length === 0) return counts;
    for (const t of [...expenses, ...income]) {
      const before = getFinancialPeriod(t.date, schedule);
      const after = getFinancialPeriod(t.date, draft);
      if (before.month === after.month && before.year === after.year) continue;
      for (const key of [periodKey(before.month, before.year), periodKey(after.month, after.year)]) {
        counts.set(key, (counts.get(key) ?? 0) + 1);
      }
    }
    return counts;
  }, [schedule, draft, diffs.length, expenses, income]);

  const movedCount = useMemo(() => {
    if (diffs.length === 0) return 0;
    let n = 0;
    for (const t of [...expenses, ...income]) {
      const before = getFinancialPeriod(t.date, schedule);
      const after = getFinancialPeriod(t.date, draft);
      if (before.month !== after.month || before.year !== after.year) n++;
    }
    return n;
  }, [schedule, draft, diffs.length, expenses, income]);

  const nextDayLabel = `${startDayFor(schedule, addPeriod(formKey, 1))}${ordinalSuffix(startDayFor(schedule, addPeriod(formKey, 1)))}`;

  const applyDraft = () => {
    const res =
      scope === 'all' ? changeCycleForAll(formDay)
        : scope === 'from' ? changeCycleFrom(formKey, formDay)
          : changeCycleForMonth(formKey, formDay);
    setToast(`Cycle updated for ${diffs.length} month${diffs.length === 1 ? '' : 's'}; ${res.moved} transaction${res.moved === 1 ? '' : 's'} re-assigned.`);
    setConfirmAll(false);
  };

  const saveRowEdit = (from: string | null, day: number) => {
    if (day < 1 || day > 28) return;
    const next = from === null
      ? normalizeSchedule([{ from: null, startDay: day }, ...schedule.slice(1)])
      : setCycleFrom(schedule, from, day);
    const res = setCycleSchedule(next);
    setEditingFrom(undefined);
    setToast(`Cycle updated; ${res.moved} transaction${res.moved === 1 ? '' : 's'} re-assigned.`);
  };

  const dayChips = (value: number, onPick: (d: number) => void) => (
    <div className="flex flex-wrap gap-2">
      {PRESET_DAYS.map(d => {
        const sel = value === d;
        return (
          <button
            key={d}
            type="button"
            onClick={() => onPick(d)}
            className="px-3 py-1.5 rounded-lg text-xs font-bold transition-all"
            style={{
              background: sel ? 'var(--purple-600)' : 'var(--bg-muted)',
              color: sel ? '#fff' : 'var(--text-700)',
              border: sel ? '1px solid var(--purple-600)' : '1px solid var(--border-default)',
              cursor: 'pointer',
            }}
          >
            {d === 1 ? '1st (Calendar)' : `${d}${ordinalSuffix(d)}`}
          </button>
        );
      })}
      <input
        type="number" min={1} max={28} value={value}
        aria-label="Custom start day"
        onChange={e => {
          const n = parseInt(e.target.value, 10);
          if (isNaN(n) || n < 1 || n > 28) { setDayError('Start day must be 1–28.'); return; }
          setDayError('');
          onPick(n);
        }}
        className="dark-input px-2 py-1.5 text-xs"
        style={{ width: 64 }}
      />
    </div>
  );

  return (
    <div className="dark-card p-0 overflow-hidden">
      {/* ── Collapsed header ── */}
      <button
        onClick={openPanel}
        className="w-full flex items-center justify-between px-5 py-4 transition-colors"
        style={{ background: 'transparent', border: 'none', cursor: 'pointer', textAlign: 'left' }}
      >
        <div className="flex items-center gap-3">
          <div className="icon-pill" style={{ background: 'var(--purple-50)' }}>
            <Settings size={14} color="var(--purple-text)" />
          </div>
          <div>
            <p className="card-header-label mb-0">Financial Cycle</p>
            <p className="text-xs" style={{ color: 'var(--text-400)' }}>
              Current period: {selectedRange} ({selectedDay}{ordinalSuffix(selectedDay)})
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {schedule.length > 1 && (
            <span className="badge" style={{ background: 'var(--purple-50)', color: 'var(--purple-text)', border: '1px solid var(--purple-200)' }}>
              {schedule.length - 1} override{schedule.length === 2 ? '' : 's'}
            </span>
          )}
          <svg
            width="16" height="16" viewBox="0 0 24 24" fill="none"
            stroke="var(--text-400)" strokeWidth="2"
            style={{ transform: open ? 'rotate(180deg)' : 'rotate(0)', transition: 'transform 0.2s' }}
          >
            <polyline points="6 9 12 15 18 9" />
          </svg>
        </div>
      </button>

      {open && (
        <div className="px-5 pb-5 space-y-4" style={{ borderTop: '1px solid var(--border-default)' }}>

          {/* Info callout */}
          <div className="flex gap-2.5 mt-4 p-3 rounded-xl" style={{ background: 'var(--amber-50)', border: '1px solid var(--amber-200)' }}>
            <Info size={14} style={{ color: 'var(--warning-text)', flexShrink: 0, marginTop: 1 }} />
            <p className="text-xs" style={{ color: 'var(--warning-text)', lineHeight: 1.6 }}>
              Each financial month can have its own start day. Changes apply only to the
              months you choose — other months keep their dates and transactions.
            </p>
          </div>

          {/* ── Schedule list ── */}
          <div>
            <p className="card-header-label mb-2">Cycle schedule</p>
            <div className="space-y-1.5">
              {schedule.map((rule) => {
                const isBase = rule.from === null;
                const firstKey = isBase
                  ? (schedule[1]?.from ? addPeriod(schedule[1].from, -1) : selectedKey)
                  : rule.from!;
                const [fy, fm] = firstKey.split('-');
                const firstRange = formatFinancialPeriodRange(fm, Number(fy), schedule);
                const label = isBase
                  ? (schedule[1]?.from ? `Before ${keyLabel(schedule[1].from!)}` : 'All months')
                  : `From ${keyLabel(rule.from!)}`;
                const isEditing = editingFrom !== undefined && editingFrom === rule.from;
                // Base rule (from === null) can never be removed — and removingKey's
                // idle value is also null, so guard against a null === null match.
                const isRemoving = rule.from !== null && removingKey === rule.from;
                return (
                  <div key={rule.from ?? '__base'} className="rounded-xl p-3" style={{ background: 'var(--bg-subtle)', border: '1px solid var(--border-default)' }}>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-semibold" style={{ color: 'var(--text-700)', flex: 1, minWidth: 140 }}>
                        {label} · {rule.startDay}{ordinalSuffix(rule.startDay)}
                        <span className="block font-normal" style={{ color: 'var(--text-400)', fontSize: '0.68rem' }}>
                          {isBase ? 'base rule' : `first period ${firstRange}`}
                        </span>
                      </span>
                      <button
                        type="button"
                        aria-label={`Edit ${label}`}
                        onClick={() => { setEditingFrom(rule.from); setEditDay(rule.startDay); setRemovingKey(null); }}
                        className="p-1.5 rounded-lg"
                        style={{ border: '1px solid var(--border-default)', background: 'var(--bg-surface)', color: 'var(--text-500)', cursor: 'pointer' }}
                      >
                        <Pencil size={11} />
                      </button>
                      {!isBase && (
                        <button
                          type="button"
                          aria-label={`Remove ${label}`}
                          onClick={() => { setRemovingKey(rule.from); setEditingFrom(undefined); }}
                          className="p-1.5 rounded-lg"
                          style={{ border: '1px solid var(--border-default)', background: 'var(--bg-surface)', color: 'var(--red-500)', cursor: 'pointer' }}
                        >
                          <Trash2 size={11} />
                        </button>
                      )}
                    </div>

                    {isEditing && (
                      <div className="mt-3 space-y-2">
                        {dayChips(editDay, setEditDay)}
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => saveRowEdit(rule.from, editDay)}
                            className="px-3 py-1.5 rounded-lg text-xs font-bold"
                            style={{ background: 'var(--purple-600)', color: '#fff', border: 'none', cursor: 'pointer' }}
                          >
                            Save
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingFrom(undefined)}
                            className="px-3 py-1.5 rounded-lg text-xs font-semibold"
                            style={{ background: 'var(--bg-muted)', color: 'var(--text-600)', border: '1px solid var(--border-default)', cursor: 'pointer' }}
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    )}

                    {isRemoving && (
                      <div className="mt-3 space-y-2">
                        <p className="text-xs" style={{ color: 'var(--danger-text)', fontWeight: 600 }}>
                          Remove this override? {keyLabel(rule.from!)} and later months fall back to the previous rule.
                        </p>
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              const res = removeCycleRule(rule.from!);
                              setRemovingKey(null);
                              setToast(`Override removed; ${res.moved} transaction${res.moved === 1 ? '' : 's'} re-assigned.`);
                            }}
                            className="px-3 py-1.5 rounded-lg text-xs font-bold"
                            style={{ background: 'var(--red-500)', color: '#fff', border: 'none', cursor: 'pointer' }}
                          >
                            Remove
                          </button>
                          <button
                            type="button"
                            onClick={() => setRemovingKey(null)}
                            className="px-3 py-1.5 rounded-lg text-xs font-semibold"
                            style={{ background: 'var(--bg-muted)', color: 'var(--text-600)', border: '1px solid var(--border-default)', cursor: 'pointer' }}
                          >
                            Keep
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* ── Change cycle form ── */}
          <div className="rounded-xl p-3 space-y-3" style={{ background: 'var(--bg-subtle)', border: '1px solid var(--border-default)' }}>
            <p className="text-xs font-semibold" style={{ color: 'var(--text-700)' }}>Change cycle</p>

            {/* Month picker */}
            <div>
              <p className="text-xs mb-1.5" style={{ color: 'var(--text-400)' }}>Financial month</p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  aria-label="Previous month"
                  onClick={() => setFormKey(addPeriod(formKey, -1))}
                  className="p-1.5 rounded-lg"
                  style={{ border: '1px solid var(--border-default)', background: 'var(--bg-surface)', color: 'var(--text-600)', cursor: 'pointer' }}
                >
                  <ChevronLeft size={13} />
                </button>
                <span className="text-xs font-bold" style={{ color: 'var(--text-800)', minWidth: 64, textAlign: 'center' }}>
                  {keyLabel(formKey)}
                </span>
                <button
                  type="button"
                  aria-label="Next month"
                  onClick={() => setFormKey(addPeriod(formKey, 1))}
                  className="p-1.5 rounded-lg"
                  style={{ border: '1px solid var(--border-default)', background: 'var(--bg-surface)', color: 'var(--text-600)', cursor: 'pointer' }}
                >
                  <ChevronRight size={13} />
                </button>
              </div>
            </div>

            {/* Start day */}
            <div>
              <p className="text-xs mb-1.5" style={{ color: 'var(--text-400)' }}>Start day</p>
              {dayChips(formDay, setFormDay)}
              {dayError && <p role="alert" className="text-xs mt-1" style={{ color: 'var(--red-500)', fontWeight: 600 }}>{dayError}</p>}
            </div>

            {/* Scope */}
            <div role="radiogroup" aria-label="Scope" className="space-y-1.5">
              {([
                { v: 'only' as Scope, label: 'Only this month', hint: `Only ${keyLabel(formKey)} changes; the next month goes back to the ${nextDayLabel}.` },
                { v: 'from' as Scope, label: 'From this month onward', hint: `Applies to ${keyLabel(formKey)} and later months until your next scheduled change.` },
                { v: 'all' as Scope, label: 'All months (rewrite history)', hint: 'Re-assigns every past transaction to the new cycle.', warn: true },
              ]).map(o => (
                <label
                  key={o.v}
                  className="flex items-start gap-2 p-2 rounded-lg cursor-pointer"
                  style={{
                    border: scope === o.v
                      ? `1.5px solid ${o.warn ? 'var(--red-300)' : 'var(--purple-300)'}`
                      : '1.5px solid var(--border-default)',
                    background: scope === o.v ? (o.warn ? 'var(--red-50)' : 'var(--purple-50)') : 'transparent',
                  }}
                >
                  <input
                    type="radio" name="cycle-scope" value={o.v} checked={scope === o.v}
                    onChange={() => setScope(o.v)}
                    style={{ marginTop: 2, accentColor: 'var(--purple-600)', flexShrink: 0 }}
                  />
                  <span>
                    <span className="block text-xs font-bold" style={{ color: o.warn && scope === o.v ? 'var(--danger-text)' : 'var(--text-700)' }}>{o.label}</span>
                    <span className="block" style={{ fontSize: '0.68rem', color: o.warn ? 'var(--warning-text)' : 'var(--text-400)', lineHeight: 1.45 }}>{o.hint}</span>
                  </span>
                </label>
              ))}
            </div>

            {/* Preview */}
            {diffs.length > 0 && (
              <div className="rounded-xl p-3 space-y-2" style={{ background: 'var(--bg-surface)', border: '1px solid var(--border-default)' }}>
                <div className="flex items-center gap-2">
                  <Calendar size={13} style={{ color: 'var(--text-500)' }} />
                  <p className="text-xs font-semibold" style={{ color: 'var(--text-700)' }}>
                    Preview — {diffs.length} month{diffs.length === 1 ? '' : 's'} change{diffs.length === 1 ? 's' : ''}, {movedCount} transaction{movedCount === 1 ? '' : 's'} move{movedCount === 1 ? 's' : ''}
                  </p>
                </div>
                <div style={{ maxHeight: 180, overflowY: 'auto' }}>
                  <table className="w-full" style={{ fontSize: '0.7rem', borderCollapse: 'collapse' }}>
                    <thead>
                      <tr style={{ color: 'var(--text-400)', textAlign: 'left' }}>
                        <th className="pb-1 pr-2 font-semibold">Month</th>
                        <th className="pb-1 pr-2 font-semibold">Before</th>
                        <th className="pb-1 pr-2 font-semibold">After</th>
                        <th className="pb-1 font-semibold" style={{ textAlign: 'right' }}>Moving</th>
                      </tr>
                    </thead>
                    <tbody>
                      {diffs.slice(0, 12).map(d => (
                        <tr key={d.key} style={{ borderTop: '1px solid var(--border-default)', color: 'var(--text-600)' }}>
                          <td className="py-1 pr-2 font-semibold">{keyLabel(d.key)}</td>
                          <td className="py-1 pr-2 num-mono" style={{ color: 'var(--text-400)' }}>{d.before.start.slice(5)} – {d.before.end.slice(5)}</td>
                          <td className="py-1 pr-2 num-mono" style={{ color: 'var(--purple-text)', fontWeight: 700 }}>{d.after.start.slice(5)} – {d.after.end.slice(5)}</td>
                          <td className="py-1 num-mono" style={{ textAlign: 'right' }}>{movedByKey.get(d.key) ?? 0}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {diffs.length > 12 && (
                    <p className="text-xs pt-1" style={{ color: 'var(--text-400)' }}>…and {diffs.length - 12} more months</p>
                  )}
                </div>
                {warnings.map(w => (
                  <p key={w.key} className="text-xs flex items-center gap-1.5" style={{ color: 'var(--warning-text)', fontWeight: 600 }}>
                    <AlertTriangle size={11} /> {keyLabel(w.key)} would be {w.days} days long
                  </p>
                ))}
              </div>
            )}

            {/* All-months confirm */}
            {confirmAll && (
              <div className="rounded-xl p-4 space-y-3" style={{ background: 'var(--red-50)', border: '1px solid var(--red-200)' }}>
                <p className="text-xs font-semibold" style={{ color: 'var(--danger-text)' }}>
                  This re-assigns ALL existing expenses and income to the {formDay}{ordinalSuffix(formDay)}-of-month cycle. This cannot be undone.
                </p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={applyDraft}
                    className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold"
                    style={{ background: 'var(--red-500)', color: '#fff', border: 'none', cursor: 'pointer' }}
                  >
                    <Check size={12} /> Apply to all months
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmAll(false)}
                    className="px-4 py-2 rounded-lg text-xs font-semibold"
                    style={{ background: 'var(--bg-muted)', color: 'var(--text-700)', border: '1px solid var(--border-default)', cursor: 'pointer' }}
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}

            {/* Apply / Reset */}
            {!confirmAll && (
              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => { if (scope === 'all') setConfirmAll(true); else applyDraft(); }}
                  disabled={diffs.length === 0}
                  className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold transition-all"
                  style={{
                    background: diffs.length > 0 ? (scope === 'all' ? 'var(--red-500)' : 'var(--purple-600)') : 'var(--border-default)',
                    color: diffs.length > 0 ? '#fff' : 'var(--text-400)',
                    border: 'none', cursor: diffs.length > 0 ? 'pointer' : 'default',
                  }}
                >
                  <Check size={12} /> Apply
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setFormKey(selectedKey);
                    setFormDay(startDayFor(schedule, selectedKey));
                    setScope('only');
                    setConfirmAll(false);
                  }}
                  className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold"
                  style={{ background: 'var(--bg-muted)', color: 'var(--text-700)', border: '1px solid var(--border-default)', cursor: 'pointer' }}
                >
                  <RotateCcw size={11} /> Reset
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      <Toast open={!!toast} message={toast} onClose={() => setToast('')} accent="var(--purple-600)" />
    </div>
  );
}
