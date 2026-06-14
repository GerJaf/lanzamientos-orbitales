/** One entry per calendar year in the committed dataset. */
export type LaunchYearAggregate = {
  year: number
  totalLaunches: number
  /**
   * All countries sorted descending by count (ties broken alphabetically).
   * Frontend slices to top-3 for the tooltip.
   */
  byCountry: Array<{ country: string; count: number }>
  /**
   * All providers sorted descending by count (ties broken alphabetically).
   * Frontend slices to top-3 for the tooltip.
   */
  byProvider: Array<{ provider: string; count: number }>
  /** true only for the current incomplete calendar year */
  isPartial: boolean
}

/** Root structure of data/launches.json */
export type Dataset = {
  /** ISO 8601 UTC timestamp when the dataset was generated */
  generatedAt: string
  source: {
    name: string
    url: string
    apiVersion: string
  }
  /** Year records sorted ascending (years[0].year === 1957) */
  years: LaunchYearAggregate[]
}

/** One launch record from the LL2 API — used only inside scripts/fetch-launches.ts */
export interface RawLaunch {
  id: string
  net: string
  launch_service_provider: {
    name: string
    /** null for some historic providers (e.g. Soviet Space Program); pipeline uses "Unknown" */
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
