import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, XAxis, YAxis } from 'recharts'
import type { LaunchYearAggregate } from '../types/launches.ts'

// Distinct fills so the in-progress current year reads as "not yet complete" (FR-008).
const BAR_COLOR = '#38bdf8' // sky-400 — completed years
const PARTIAL_BAR_COLOR = '#64748b' // slate-500 — current, incomplete year

type LaunchChartProps = {
  data: LaunchYearAggregate[]
}

export function LaunchChart({ data }: LaunchChartProps) {
  return (
    <ResponsiveContainer width="100%" height="100%" minWidth={0}>
      <BarChart data={data} margin={{ top: 8, right: 8, bottom: 8, left: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" vertical={false} />
        <XAxis
          dataKey="year"
          tick={{ fill: '#94a3b8', fontSize: 12 }}
          tickLine={{ stroke: '#334155' }}
          axisLine={{ stroke: '#334155' }}
          minTickGap={16}
        />
        <YAxis
          tick={{ fill: '#94a3b8', fontSize: 12 }}
          tickLine={{ stroke: '#334155' }}
          axisLine={{ stroke: '#334155' }}
          width={48}
          label={{
            value: 'Lanzamientos',
            angle: -90,
            position: 'insideLeft',
            fill: '#94a3b8',
            fontSize: 12,
            style: { textAnchor: 'middle' },
          }}
        />
        <Bar dataKey="totalLaunches" isAnimationActive={false}>
          {data.map((entry) => (
            <Cell key={entry.year} fill={entry.isPartial ? PARTIAL_BAR_COLOR : BAR_COLOR} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  )
}
