/**
 * Data contract for data/launches.json
 *
 * Produced by : scripts/fetch-launches.ts  (npm run data:fetch)
 * Consumed by : src/components/LaunchChart.tsx
 *               src/components/ChartTooltip.tsx
 *               src/components/Footer.tsx
 *
 * This file is the authoritative type definition. src/types/launches.ts
 * re-exports from here; do not duplicate these types.
 */

/** One entry per calendar year in the committed dataset. */
export type LaunchYearAggregate = {
  year: number
  totalLaunches: number
  /**
   * All countries that contributed at least one launch this year,
   * sorted descending by count (ties broken alphabetically ascending).
   * The full list is stored here; the frontend slices to top-3 for the tooltip.
   */
  byCountry: Array<{ country: string; count: number }>
  /**
   * All launch providers that contributed at least one launch this year,
   * sorted descending by count (ties broken alphabetically ascending).
   * The full list is stored here; the frontend slices to top-3 for the tooltip.
   */
  byProvider: Array<{ provider: string; count: number }>
  /** true only for the current incomplete calendar year (triggers visual distinction) */
  isPartial: boolean
}

/** Root structure of data/launches.json */
export type Dataset = {
  /** ISO 8601 UTC timestamp when the dataset was generated (displayed by Footer) */
  generatedAt: string
  source: {
    name: string        // "Launch Library 2"
    url: string         // "https://ll.thespacedevs.com/2.3.0/" (see research.md D10)
    apiVersion: string  // "2.3.0"
  }
  /** Year records sorted ascending (years[0].year === 1957) */
  years: LaunchYearAggregate[]
}

/**
 * Internal type used only inside scripts/fetch-launches.ts.
 * Represents one launch record from the LL2 API response.
 */
export interface RawLaunch {
  id: string
  net: string
  launch_service_provider: {
    name: string
    /** null for some historic providers (e.g. Soviet Space Program) — pipeline maps to "Unknown" */
    country_code: string | null
  } | null
  mission: {
    orbit: {
      name: string
    } | null
  } | null
}

/** Paginated response envelope from GET /launches/ */
export interface LL2PageResponse {
  count: number
  next: string | null
  previous: string | null
  results: RawLaunch[]
}
