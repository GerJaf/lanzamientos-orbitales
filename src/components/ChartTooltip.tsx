import type { LaunchYearAggregate } from '../types/launches.ts'

// Recharts clones the content element with `active` and `payload` at render time.
// Each payload item carries the original datum under `.payload`.
type ChartTooltipProps = {
  active?: boolean
  payload?: Array<{ payload: LaunchYearAggregate }>
}

function Breakdown({ title, rows }: { title: string; rows: Array<{ label: string; count: number }> }) {
  if (rows.length === 0) return null
  return (
    <div className="mt-2">
      <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">{title}</p>
      <ul className="mt-1 space-y-0.5">
        {rows.map((r) => (
          <li key={r.label} className="flex justify-between gap-4 text-sm text-slate-200">
            <span className="truncate">{r.label}</span>
            <span className="tabular-nums text-slate-400">{r.count}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

export function ChartTooltip({ active, payload }: ChartTooltipProps) {
  if (!active || payload === undefined || payload.length === 0) return null

  const entry = payload[0]?.payload
  if (entry === undefined) return null

  return (
    <div className="max-w-xs rounded-md border border-slate-700 bg-slate-900/95 px-3 py-2 shadow-lg">
      <p className="text-sm font-bold text-slate-100">
        {entry.year}
        {entry.isPartial ? ' (año en curso)' : ''}
      </p>
      <p className="text-sm text-slate-300">
        {entry.totalLaunches} lanzamiento{entry.totalLaunches === 1 ? '' : 's'}
      </p>
      <Breakdown
        title="Top países"
        rows={entry.byCountry.slice(0, 3).map((c) => ({ label: c.country, count: c.count }))}
      />
      <Breakdown
        title="Top proveedores"
        rows={entry.byProvider.slice(0, 3).map((p) => ({ label: p.provider, count: p.count }))}
      />
    </div>
  )
}
