import { describe, expect, it } from 'vitest'
import { aggregate, deduplicate, isOrbital } from '../scripts/fetch-launches.ts'
import type { RawLaunch } from '../src/types/launches.ts'

// Minimal RawLaunch factory; override only the fields a test cares about.
function makeLaunch(overrides: Partial<RawLaunch> = {}): RawLaunch {
  return {
    id: overrides.id ?? crypto.randomUUID(),
    net: overrides.net ?? '2020-01-01T00:00:00Z',
    launch_service_provider:
      overrides.launch_service_provider !== undefined
        ? overrides.launch_service_provider
        : { name: 'Test Provider', country_code: 'US' },
    mission: overrides.mission !== undefined ? overrides.mission : { orbit: { name: 'Low Earth Orbit' } },
  }
}

describe('isOrbital', () => {
  it('(a) excludes launches whose orbit is Suborbital', () => {
    const suborbital = makeLaunch({ mission: { orbit: { name: 'Suborbital' } } })
    const orbital = makeLaunch({ mission: { orbit: { name: 'Low Earth Orbit' } } })
    expect(isOrbital(suborbital)).toBe(false)
    expect(isOrbital(orbital)).toBe(true)
  })

  it('(e) excludes records with a null launch_service_provider', () => {
    const noProvider = makeLaunch({ launch_service_provider: null })
    expect(isOrbital(noProvider)).toBe(false)
  })

  it('keeps launches with a null mission/orbit (only "Suborbital" is excluded)', () => {
    expect(isOrbital(makeLaunch({ mission: null }))).toBe(true)
    expect(isOrbital(makeLaunch({ mission: { orbit: null } }))).toBe(true)
  })
})

describe('deduplicate', () => {
  it('(b) removes records sharing the same id', () => {
    const launches = [
      makeLaunch({ id: 'dup', net: '1999-01-01T00:00:00Z' }),
      makeLaunch({ id: 'dup', net: '1999-02-01T00:00:00Z' }),
      makeLaunch({ id: 'unique' }),
    ]
    const result = deduplicate(launches)
    expect(result).toHaveLength(2)
    expect(result.map((l) => l.id).sort()).toEqual(['dup', 'unique'])
  })
})

describe('aggregate', () => {
  it('(c) marks isPartial true only for the current year', () => {
    const years = aggregate(
      [makeLaunch({ net: '2020-06-01T00:00:00Z' }), makeLaunch({ net: '2026-06-01T00:00:00Z' })],
      2026,
    )
    const y2020 = years.find((y) => y.year === 2020)
    const y2026 = years.find((y) => y.year === 2026)
    expect(y2020?.isPartial).toBe(false)
    expect(y2026?.isPartial).toBe(true)
  })

  it('(d) breaks count ties alphabetically (ascending) in byCountry and byProvider', () => {
    const launches = [
      makeLaunch({ net: '2000-01-01T00:00:00Z', launch_service_provider: { name: 'Beta', country_code: 'ZZ' } }),
      makeLaunch({ net: '2000-02-01T00:00:00Z', launch_service_provider: { name: 'Alpha', country_code: 'AA' } }),
    ]
    const [year] = aggregate(launches, 2026)
    expect(year?.byCountry.map((c) => c.country)).toEqual(['AA', 'ZZ'])
    expect(year?.byProvider.map((p) => p.provider)).toEqual(['Alpha', 'Beta'])
  })

  it('excludes future scheduled launches (net year beyond the current year)', () => {
    const years = aggregate(
      [
        makeLaunch({ net: '2026-06-01T00:00:00Z' }),
        makeLaunch({ net: '2030-01-01T00:00:00Z' }),
        makeLaunch({ net: '2039-12-01T00:00:00Z' }),
      ],
      2026,
    )
    expect(years.map((y) => y.year)).toEqual([2026])
  })

  it('aggregates a null country_code under "Unknown" rather than dropping the launch', () => {
    const [year] = aggregate(
      [makeLaunch({ net: '1961-01-01T00:00:00Z', launch_service_provider: { name: 'Soviet Space Program', country_code: null } })],
      2026,
    )
    expect(year?.totalLaunches).toBe(1)
    expect(year?.byCountry).toEqual([{ country: 'Unknown', count: 1 }])
  })
})
