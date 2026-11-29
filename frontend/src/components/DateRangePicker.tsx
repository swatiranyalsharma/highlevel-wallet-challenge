import { useEffect, useId, useRef, useState } from 'react';
import DatePicker from 'react-datepicker';
import 'react-datepicker/dist/react-datepicker.css';
import { CalendarIcon, CloseIcon } from './Icons';

type Props = {
  /** Local datetime `yyyy-MM-ddTHH:mm`, or '' for no lower bound. */
  from: string;
  /** Local datetime `yyyy-MM-ddTHH:mm`, or '' for no upper bound. */
  to: string;
  onChange: (from: string, to: string) => void;
};

type Preset = { label: string; range: () => [Date, Date] };

const PRESETS: Preset[] = [
  { label: 'Today', range: () => [today(), today()] },
  { label: 'Yesterday', range: () => [addDays(today(), -1), addDays(today(), -1)] },
  { label: 'Last 7 days', range: () => [addDays(today(), -6), today()] },
  { label: 'Last 30 days', range: () => [addDays(today(), -29), today()] },
  {
    label: 'This month',
    range: () => {
      const now = today();
      return [new Date(now.getFullYear(), now.getMonth(), 1), now];
    },
  },
  {
    label: 'Last month',
    range: () => {
      const now = today();
      return [new Date(now.getFullYear(), now.getMonth() - 1, 1), new Date(now.getFullYear(), now.getMonth(), 0)];
    },
  },
];

const START_OF_DAY = '00:00';
const END_OF_DAY = '23:59';

/** One trigger + popover for picking a from/to datetime range, with presets. */
export function DateRangePicker({ from, to, onChange }: Props) {
  const [open, setOpen] = useState(false);
  const [start, setStart] = useState<Date | null>(null);
  const [end, setEnd] = useState<Date | null>(null);
  const [startTime, setStartTime] = useState(START_OF_DAY);
  const [endTime, setEndTime] = useState(END_OF_DAY);
  const [months, setMonths] = useState(2);
  const [viewDate, setViewDate] = useState(() => new Date());
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const dialogId = useId();
  const hasValue = Boolean(from || to);

  /** Copies the applied value into the draft and opens the popover. */
  function openPopover() {
    const f = parseLocal(from);
    const t = parseLocal(to);
    setStart(f ? startOfDay(f) : null);
    setEnd(t ? startOfDay(t) : null);
    setStartTime(f ? timeOf(f) : START_OF_DAY);
    setEndTime(t ? timeOf(t) : END_OF_DAY);
    const shown = window.matchMedia('(max-width: 720px)').matches ? 1 : 2;
    const anchor = t ?? f ?? new Date();
    // With two months, end on the anchor's month so we don't open on an all-future month.
    setViewDate(new Date(anchor.getFullYear(), anchor.getMonth() - (shown - 1), 1));
    setMonths(shown);
    setOpen(true);
  }

  function close() {
    setOpen(false);
    triggerRef.current?.focus();
  }

  useEffect(() => {
    if (!open) return;
    function onPointer(event: MouseEvent) {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') close();
    }
    document.addEventListener('mousedown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const finalEnd = end ?? start;
  const draftFrom = start ? withTime(start, startTime) : null;
  const draftTo = finalEnd ? withTime(finalEnd, endTime) : null;
  const draftError = draftFrom && draftTo && draftFrom > draftTo ? 'Start time must be before end time' : null;
  const activePreset = start && finalEnd ? PRESETS.find((p) => sameRange(p.range(), [start, finalEnd]))?.label : undefined;

  function apply() {
    if (draftError) return;
    onChange(draftFrom ? toLocal(draftFrom) : '', draftTo ? toLocal(draftTo) : '');
    close();
  }

  function pickPreset(preset: Preset) {
    const [s, e] = preset.range();
    setStart(s);
    setEnd(e);
    setStartTime(START_OF_DAY);
    setEndTime(END_OF_DAY);
  }

  return (
    <div className="range" ref={rootRef}>
      <div className={hasValue ? 'range-trigger has-value' : 'range-trigger'}>
        <button
          ref={triggerRef}
          type="button"
          className="range-open"
          aria-haspopup="dialog"
          aria-expanded={open}
          aria-controls={open ? dialogId : undefined}
          onClick={() => (open ? setOpen(false) : openPopover())}
        >
          <CalendarIcon />
          <span className={hasValue ? "range-label" : "range-label is-placeholder"}>{rangeLabel(from, to)}</span>
        </button>
        {hasValue ? (
          <button type="button" className="range-clear" aria-label="Clear date range" onClick={() => onChange('', '')}>
            <CloseIcon />
          </button>
        ) : null}
      </div>

      {open ? (
        <div className="range-pop" role="dialog" aria-label="Select date range" id={dialogId}>
          <div className="range-body">
            <ul className="range-presets" aria-label="Quick ranges">
              {PRESETS.map((preset) => (
                <li key={preset.label}>
                  <button
                    type="button"
                    aria-pressed={activePreset === preset.label}
                    onClick={() => pickPreset(preset)}
                  >
                    {preset.label}
                  </button>
                </li>
              ))}
            </ul>
            <div className="range-cal">
              <DatePicker
                inline
                selectsRange
                startDate={start}
                endDate={end}
                maxDate={new Date()}
                monthsShown={months}
                openToDate={viewDate}
                onChange={(dates: [Date | null, Date | null]) => {
                  setStart(dates[0]);
                  setEnd(dates[1]);
                }}
              />
              <div className="range-times">
                <label>
                  <span>Start time</span>
                  <input type="time" value={startTime} disabled={!start} onChange={(e) => setStartTime(e.target.value || START_OF_DAY)} />
                </label>
                <label>
                  <span>End time</span>
                  <input
                    type="time"
                    value={endTime}
                    disabled={!start}
                    aria-invalid={draftError ? true : undefined}
                    onChange={(e) => setEndTime(e.target.value || END_OF_DAY)}
                  />
                </label>
              </div>
            </div>
          </div>
          <div className="range-foot">
            <p className={draftError ? 'range-summary error' : 'range-summary'} aria-live="polite">
              {draftError ?? (draftFrom ? rangeLabel(toLocal(draftFrom), draftTo ? toLocal(draftTo) : '') : 'No dates selected')}
            </p>
            <div className="range-actions">
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => {
                  setStart(null);
                  setEnd(null);
                }}
                disabled={!start}
              >
                Reset
              </button>
              <button type="button" className="btn btn-outline" onClick={close}>
                Cancel
              </button>
              <button type="button" className="btn btn-sm" onClick={apply} disabled={Boolean(draftError)}>
                Apply
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

const DAY_FMT = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
const DAY_NO_YEAR_FMT = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short' });

/** "Select date range" when empty, else a preset name, "1 Nov – 29 Nov 2026", or with times when they aren't whole days. */
function rangeLabel(from: string, to: string): string {
  const f = parseLocal(from);
  const t = parseLocal(to);
  if (!f && !t) return 'Select date range';
  if (f && t && timeOf(f) === START_OF_DAY && timeOf(t) === END_OF_DAY) {
    const preset = PRESETS.find((p) => sameRange(p.range(), [startOfDay(f), startOfDay(t)]));
    if (preset) return preset.label;
    if (sameDay(f, t)) return DAY_FMT.format(f);
    const head = f.getFullYear() === t.getFullYear() ? DAY_NO_YEAR_FMT.format(f) : DAY_FMT.format(f);
    return `${head} – ${DAY_FMT.format(t)}`;
  }
  const part = (d: Date | null) => (d ? `${DAY_FMT.format(d)}, ${timeOf(d)}` : '…');
  return `${part(f)} – ${part(t)}`;
}

function today(): Date {
  return startOfDay(new Date());
}

function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function addDays(date: Date, days: number): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
}

function sameDay(a: Date, b: Date): boolean {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

function sameRange(a: [Date, Date], b: [Date, Date]): boolean {
  return sameDay(a[0], b[0]) && sameDay(a[1], b[1]);
}

function withTime(day: Date, time: string): Date {
  const [h, m] = time.split(':').map(Number);
  return new Date(day.getFullYear(), day.getMonth(), day.getDate(), h || 0, m || 0);
}

function pad(n: number): string {
  return String(n).padStart(2, '0');
}

function timeOf(date: Date): string {
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function parseLocal(value: string): Date | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function toLocal(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${timeOf(date)}`;
}
