# Data Model: Orbital Launches Visualisation

**Feature**: 001-orbital-launches-viz | **Generated**: 2026-06-13

## Entities

### 1. RawLaunch (Pipeline-Internal)

Represents one launch record as returned by the Launch Library 2 API.
Used exclusively inside `scripts/fetch-launches.ts`; never written to `data/launches.json`.

```typescript
interface RawLaunch {
  id: string                              // UUID — deduplication key (FR-015)
  net: string                             // ISO 8601 UTC, e.g. "1957-10-04T19:28:34Z"
  launch_service_provider: {
    name: string                          // e.g. "SpaceX", "Roscosmos"
    country_code: string | null           // 2-letter ISO or null (Soviet-era programs)
  } | null
  mission: {
    orbit: {
      name: string                        // e.g. "Low Earth Orbit", "Suborbital"
    } | null
  } | null
}
```

**Field mapping** (endpoint: `https://ll.thespacedevs.com/2.3.0/launches/` — see research.md D10):

| Pipeline need | LL2 field path | Notes |
|---|---|---|
| Deduplication key | `id` | String UUID |
| Launch date | `net` | ISO 8601 UTC |
| Provider name | `launch_service_provider.name` | Non-null when provider exists |
| Country code | `launch_service_provider.country_code` | **Nullable** — `null` for some historic providers |
| Orbit classification | `mission.orbit.name` | Nullable (null mission or null orbit) |

**Filter rules applied in order**:
1. Exclude if `launch_service_provider === null` (no provider attribution possible)
2. Exclude if `mission?.orbit?.name === "Suborbital"` (FR-013)
3. Deduplicate by `id` using a `Map<string, RawLaunch>` before aggregation (FR-015)
4. **country_code null → aggregate under `"Unknown"`** — provider exists, launch is valid; do not exclude. Applies to Soviet Space Program and other historic programs with no country assignment in LL2.

---

### 2. LaunchYearAggregate (JSON Asset Record)

One record per calendar year in the committed `data/launches.json`.
This is the data contract between the pipeline and every frontend component.
See canonical type definition in `contracts/dataset.ts`.

```typescript
type LaunchYearAggregate = {
  year: number
  totalLaunches: number
  /** All countries sorted descending by count. Frontend slices to top-3 for tooltip. */
  byCountry: Array<{ country: string; count: number }>
  /** All providers sorted descending by count. Frontend slices to top-3 for tooltip. */
  byProvider: Array<{ provider: string; count: number }>
  /** true only for the current incomplete calendar year (FR-008) */
  isPartial: boolean
}
```

**Sorting invariant**: Within `byCountry` and `byProvider`, ties are broken alphabetically
(ascending) so that ordering is deterministic across re-runs — consistent with the
tooltip tie-breaking rule in the spec (US3.2).

**Coverage invariant**: All countries and providers are included, not just top-3. The
frontend client slices to top-3 in `ChartTooltip.tsx`. Keeping the full list in the JSON
allows future tooltip expansion without a pipeline re-run.

---

### 3. Dataset (JSON Asset Root)

Root structure of `data/launches.json`.
See canonical type definition in `contracts/dataset.ts`.

```typescript
type Dataset = {
  generatedAt: string      // ISO 8601 UTC, e.g. "2026-06-13T03:00:00Z" (FR-014)
  source: {
    name: string           // "Launch Library 2"
    url: string            // "https://ll2.thespacedevs.com/api/2.3.0/"
    apiVersion: string     // "2.3.0"
  }
  years: LaunchYearAggregate[]   // sorted ascending by year (1957 → current)
}
```

---

### 4. YearRange (UI State — Not Persisted)

Client-side filter state managed by `useYearRange.ts`. Never serialised to localStorage,
URL params, or cookies (v1 constraint; FR-010).

```typescript
interface YearRange {
  start: number    // integer ≥ 1957
  end: number      // integer ≥ start, ≤ currentYear
}

// Initial state derived from the dataset
const initial: YearRange = {
  start: dataset.years[0].year,           // 1957
  end: dataset.years.at(-1)!.year,        // current year
}
```

**State transitions**:

| Event | Constraint | Result |
|---|---|---|
| Set start year | `newStart ≤ end` | Update start; chart re-renders |
| Set end year | `newEnd ≥ start` | Update end; chart re-renders |
| Start = End | Allowed (US2.3) | Single-bar chart, no error |
| Reset | — | Restore to `initial` |

---

## Pipeline Processing Steps

```
1. FETCH     GET /launches/?limit=100&offset=N&ordering=net
             Follow `next` URL until null; 500 ms delay between pages

2. DEDUP     Collect results into Map<id, RawLaunch>; last-seen wins on collision
             (identical IDs should not differ, but this handles API inconsistencies)

3. FILTER    Exclude: launch_service_provider === null
             Exclude: mission?.orbit?.name === "Suborbital"

4. EXTRACT   year = new Date(launch.net).getUTCFullYear()

5. AGGREGATE Per year:
               totalLaunches++
               byCountry: Map<country_code, count>++
               byProvider: Map<provider_name, count>++

6. SORT      Within each year's byCountry and byProvider:
               sort descending by count, then ascending by name (tie-break)

7. MARK      isPartial = (year === new Date().getUTCFullYear())

8. WRITE     data/launches.json:
               { generatedAt: new Date().toISOString(), source: { ... }, years: [...] }
             Sorted ascending by year. Exit 0 on success, non-zero on any failure.
```

## Component → Data Relationships

| Component | Data consumed | Source |
|---|---|---|
| `LaunchChart.tsx` | `Dataset.years[].{ year, totalLaunches, isPartial }` | `data/launches.json` |
| `ChartTooltip.tsx` | `LaunchYearAggregate.{ year, totalLaunches, byCountry[:3], byProvider[:3] }` | Recharts `payload` (same dataset) |
| `YearRangeSelector.tsx` | `YearRange` state; `Dataset.years[0].year`, `Dataset.years.at(-1).year` | Hook + dataset |
| `Footer.tsx` | `Dataset.{ source, generatedAt }` | `data/launches.json` |
