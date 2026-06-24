import type { YearRange } from '../hooks/useYearRange.ts'

type YearRangeSelectorProps = {
  yearRange: YearRange
  minYear: number
  maxYear: number
  onChange: (range: YearRange) => void
  onReset: () => void
}

const inputClass =
  'w-24 rounded-md border border-slate-700 bg-slate-900 px-2 py-1 text-sm text-slate-100 ' +
  'focus:border-sky-400 focus:outline-none focus:ring-1 focus:ring-sky-400'

// Two number inputs (degrades gracefully on mobile vs a slider) plus a reset button.
// Each input emits the full updated range; the parent hook enforces start <= end.
export function YearRangeSelector({
  yearRange,
  minYear,
  maxYear,
  onChange,
  onReset,
}: YearRangeSelectorProps) {
  const isFullRange = yearRange.start === minYear && yearRange.end === maxYear

  return (
    <div className="flex flex-wrap items-end gap-4">
      <label className="flex flex-col gap-1 text-xs font-medium text-slate-400">
        Desde
        <input
          type="number"
          className={inputClass}
          min={minYear}
          max={maxYear}
          value={yearRange.start}
          onChange={(e) => {
            const n = Number(e.target.value)
            if (Number.isFinite(n) && e.target.value !== '') {
              onChange({ start: n, end: yearRange.end })
            }
          }}
        />
      </label>

      <label className="flex flex-col gap-1 text-xs font-medium text-slate-400">
        Hasta
        <input
          type="number"
          className={inputClass}
          min={minYear}
          max={maxYear}
          value={yearRange.end}
          onChange={(e) => {
            const n = Number(e.target.value)
            if (Number.isFinite(n) && e.target.value !== '') {
              onChange({ start: yearRange.start, end: n })
            }
          }}
        />
      </label>

      <button
        type="button"
        onClick={onReset}
        disabled={isFullRange}
        className="rounded-md border border-slate-700 px-3 py-1 text-sm text-slate-300 transition-colors hover:border-slate-500 hover:text-slate-100 disabled:cursor-not-allowed disabled:opacity-40"
      >
        Restablecer
      </button>
    </div>
  )
}
