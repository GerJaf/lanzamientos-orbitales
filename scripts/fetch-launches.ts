import { writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import type { Dataset, LaunchYearAggregate, RawLaunch, LL2PageResponse } from '../src/types/launches.ts'

// ── Constants ────────────────────────────────────────────────────────────────

// ll2.thespacedevs.com serves a self-signed Kubernetes placeholder cert since 2026-06-04.
// ll.thespacedevs.com exposes the same API under /2.3.0/ with a valid Google-signed cert.
// See research.md D10 for full rationale and equivalence verification.
const LL2_BASE_URL = process.env['LL2_BASE_URL'] ?? 'https://ll.thespacedevs.com/2.3.0'
const SOURCE_NAME = 'Launch Library 2'
const API_VERSION = '2.3.0'
const PAGE_LIMIT = 100
const PAGE_DELAY_MS = 2000  // LL2 unauth rate limit ≈ 10 req/15s; 2s gives comfortable margin
const REQUEST_TIMEOUT_MS = 15_000  // abort any single request that stalls past this (no native fetch timeout)
const MAX_NET_RETRIES = 3           // retries for timeout / network errors
const BACKOFF_MS = [1000, 2000, 4000] as const  // backoff per retry: 1s, 2s, 4s
const OUTPUT_PATH = resolve(import.meta.dirname, '../data/launches.json')

// ── Fetch with rate-limit handling ───────────────────────────────────────────

async function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

// Describe a network/timeout error in human terms. Node's fetch (undici) wraps
// low-level failures as a TypeError whose `.cause` carries the real ErrnoException.
function describeNetworkError(err: unknown): string {
  if (!(err instanceof Error)) return String(err)
  if (err.name === 'AbortError') return `timeout after ${REQUEST_TIMEOUT_MS / 1000}s`
  const cause = err.cause as NodeJS.ErrnoException | undefined
  const code = (err as NodeJS.ErrnoException).code ?? cause?.code
  if (code) return code  // ECONNRESET, ETIMEDOUT, ECONNREFUSED, …
  return err.message     // e.g. "socket hang up", "fetch failed"
}

// Only transient network/timeout failures are retried. HTTP status errors
// (e.g. 404, 500) are not — they surface immediately as FATAL.
function isRetryableNetworkError(err: unknown): boolean {
  if (!(err instanceof Error)) return false
  if (err.name === 'AbortError') return true  // our own timeout abort
  const cause = err.cause as NodeJS.ErrnoException | undefined
  const code = (err as NodeJS.ErrnoException).code ?? cause?.code
  if (code && ['ECONNRESET', 'ETIMEDOUT', 'ECONNREFUSED', 'ENOTFOUND', 'EPIPE', 'EAI_AGAIN'].includes(code)) {
    return true
  }
  // undici reports network failures (incl. "socket hang up") as TypeError 'fetch failed'
  if (err instanceof TypeError) return true
  return /socket hang up|network|timeout/i.test(err.message)
}

async function fetchPage(
  url: string,
  pageLabel: string,
  netAttempt = 1,
  rateAttempt = 1,
): Promise<LL2PageResponse> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS)

  try {
    const res = await fetch(url, { signal: controller.signal })

    if (res.status === 429) {
      // Respect Retry-After header; exponential backoff capped at 60s.
      // Rate-limit retries are tracked separately and do not consume the network-retry budget.
      const retryAfterSec = Number(res.headers.get('Retry-After') ?? 10)
      const delay = Math.min(retryAfterSec * 1000 * 2 ** (rateAttempt - 1), 60_000)
      console.warn(`  ${pageLabel}: rate limited (429). Retrying in ${delay / 1000}s (attempt ${rateAttempt})…`)
      await sleep(delay)
      return await fetchPage(url, pageLabel, netAttempt, rateAttempt + 1)
    }

    if (!res.ok) {
      throw new Error(`HTTP ${res.status} fetching ${url}`)
    }

    return (await res.json()) as LL2PageResponse
  } catch (err) {
    const reason = describeNetworkError(err)

    if (isRetryableNetworkError(err) && netAttempt <= MAX_NET_RETRIES) {
      const delay = BACKOFF_MS[netAttempt - 1]!
      console.warn(
        `  ${pageLabel}: request failed (${reason}). ` +
          `Retry ${netAttempt}/${MAX_NET_RETRIES} in ${delay / 1000}s…`,
      )
      await sleep(delay)
      return await fetchPage(url, pageLabel, netAttempt + 1, rateAttempt)
    }

    // Either a non-retryable error, or the retry budget is exhausted.
    console.error(
      `\nFATAL: ${pageLabel} failed after ${Math.min(netAttempt, MAX_NET_RETRIES + 1)} attempt(s) (${reason}).`,
    )
    console.error(`  URL requested: ${url}`)
    process.exit(1)
  } finally {
    clearTimeout(timer)
  }
}

// ── Paginated fetch ───────────────────────────────────────────────────────────

async function fetchAllLaunches(): Promise<RawLaunch[]> {
  const firstUrl = `${LL2_BASE_URL}/launches/?limit=${PAGE_LIMIT}&offset=0&ordering=net`
  let nextUrl: string | null = firstUrl
  const all: RawLaunch[] = []
  let page = 1
  let totalPages = '?'  // unknown until the first response reports `count`

  while (nextUrl !== null) {
    const pageLabel = `page ${page}/${totalPages}`
    console.log(`→ Requesting ${pageLabel}…`)

    const data = await fetchPage(nextUrl, pageLabel)
    all.push(...data.results)

    if (totalPages === '?') {
      totalPages = String(Math.max(1, Math.ceil(data.count / PAGE_LIMIT)))
    }
    console.log(`  ✓ Page ${page}/${totalPages}: +${data.results.length} records (total ${all.length}/${data.count})`)

    nextUrl = data.next
    page++
    if (nextUrl !== null) await sleep(PAGE_DELAY_MS)
  }

  return all
}

// ── Filter ────────────────────────────────────────────────────────────────────

function isOrbital(launch: RawLaunch): boolean {
  if (launch.launch_service_provider === null) return false
  const orbitName = launch.mission?.orbit?.name
  if (orbitName === 'Suborbital') return false
  return true
}

// ── Deduplicate ────────────────────────────────────────────────────────────────

function deduplicate(launches: RawLaunch[]): RawLaunch[] {
  const seen = new Map<string, RawLaunch>()
  for (const launch of launches) {
    seen.set(launch.id, launch)
  }
  return Array.from(seen.values())
}

// ── Aggregate ─────────────────────────────────────────────────────────────────

function aggregate(launches: RawLaunch[]): LaunchYearAggregate[] {
  const currentYear = new Date().getUTCFullYear()
  const byYear = new Map<number, {
    totalLaunches: number
    byCountry: Map<string, number>
    byProvider: Map<string, number>
  }>()

  for (const launch of launches) {
    const year = new Date(launch.net).getUTCFullYear()
    if (!byYear.has(year)) {
      byYear.set(year, { totalLaunches: 0, byCountry: new Map(), byProvider: new Map() })
    }
    const entry = byYear.get(year)!
    entry.totalLaunches++

    // country_code is null for some historic providers (e.g. Soviet Space Program).
    // The launch is valid; aggregate under "Unknown" rather than dropping it (data-model.md FR-013 note).
    const country = launch.launch_service_provider!.country_code ?? 'Unknown'
    entry.byCountry.set(country, (entry.byCountry.get(country) ?? 0) + 1)

    const provider = launch.launch_service_provider!.name
    entry.byProvider.set(provider, (entry.byProvider.get(provider) ?? 0) + 1)
  }

  const sortDesc = (m: Map<string, number>): Array<[string, number]> =>
    Array.from(m.entries())
      .sort(([aKey, aVal], [bKey, bVal]) => bVal - aVal || aKey.localeCompare(bKey))

  return Array.from(byYear.entries())
    .sort(([a], [b]) => a - b)
    .map(([year, data]) => ({
      year,
      totalLaunches: data.totalLaunches,
      byCountry: sortDesc(data.byCountry).map(([country, count]) => ({ country, count })),
      byProvider: sortDesc(data.byProvider).map(([provider, count]) => ({ provider, count })),
      isPartial: year === currentYear,
    }))
}

// ── Main ──────────────────────────────────────────────────────────────────────

async function main(): Promise<void> {
  console.log('Fetching launches from Launch Library 2…')

  let rawLaunches: RawLaunch[]
  try {
    rawLaunches = await fetchAllLaunches()
  } catch (err) {
    console.error('FATAL: fetch failed:', err)
    process.exit(1)
  }

  const deduped = deduplicate(rawLaunches)
  const orbital = deduped.filter(isOrbital)
  console.log(`\nFetched ${rawLaunches.length} total → ${deduped.length} after dedup → ${orbital.length} orbital`)

  if (orbital.length === 0) {
    console.error('FATAL: pipeline produced 0 orbital launches — refusing to write empty dataset (FR-016)')
    process.exit(1)
  }

  const years = aggregate(orbital)

  const dataset: Dataset = {
    generatedAt: new Date().toISOString(),
    source: {
      name: SOURCE_NAME,
      url: `${LL2_BASE_URL}/`,
      apiVersion: API_VERSION,
    },
    years,
  }

  writeFileSync(OUTPUT_PATH, JSON.stringify(dataset, null, 2), 'utf-8')
  console.log(`\n✓ ${years.length} year records written to data/launches.json`)
  console.log(`  generatedAt: ${dataset.generatedAt}`)
  console.log(`  Years: ${years[0]?.year} – ${years.at(-1)?.year}`)
}

main()
