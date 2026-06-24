import { useCallback, useMemo, useState } from 'react'
import type { Dataset } from '../types/launches.ts'

export type YearRange = {
  start: number
  end: number
}

export type UseYearRange = {
  range: YearRange
  minYear: number
  maxYear: number
  /** Set the start year, clamped so it never exceeds the current end. */
  setStart: (n: number) => void
  /** Set the end year, clamped so it never falls below the current start. */
  setEnd: (n: number) => void
  /** Restore the full [minYear, maxYear] range. */
  reset: () => void
}

// Derives the selectable bounds from the dataset and tracks the active [start, end]
// window, keeping start <= end at all times (FR-009/FR-010).
export function useYearRange(dataset: Dataset): UseYearRange {
  const { minYear, maxYear } = useMemo(() => {
    const years = dataset.years
    return {
      minYear: years[0]?.year ?? 0,
      maxYear: years.at(-1)?.year ?? years[0]?.year ?? 0,
    }
  }, [dataset])

  const [range, setRange] = useState<YearRange>({ start: minYear, end: maxYear })

  const setStart = useCallback((n: number) => {
    setRange((r) => ({ ...r, start: Math.min(n, r.end) }))
  }, [])

  const setEnd = useCallback((n: number) => {
    setRange((r) => ({ ...r, end: Math.max(n, r.start) }))
  }, [])

  const reset = useCallback(() => {
    setRange({ start: minYear, end: maxYear })
  }, [minYear, maxYear])

  return { range, minYear, maxYear, setStart, setEnd, reset }
}
