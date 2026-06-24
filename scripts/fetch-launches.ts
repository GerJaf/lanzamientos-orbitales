import { writeFileSync, readFileSync, existsSync, rmSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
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

// The anonymous LL2 rate limit (~15 requests/hour) cannot fetch all ~80 pages in one run.
// Instead of blocking for the full Retry-After window, we persist progress to a checkpoint
// and exit cleanly; re-running the script resumes from the next un-fetched page. The
// checkpoint stores only the slim fields the pipeline needs, keeping it small. See research.md D11.
const CHECKPOINT_PATH = resolve(import.meta.dirname, '../data/.launches-checkpoint.json')

// ── Checkpoint (resumable fetch state) ───────────────────────────────────────

interface Checkpoint {
  /** ISO timestamp of the most recent successful page in this checkpoint */
  updatedAt: string
  /** Total record count reported by the API; null until the first successful page */
  count: number | null
  /** Offset of the next page to fetch; `count` reached means the fetch is complete */
  nextOffset: number
  /** Slim launch records accumulated so far across all runs */
  launches: RawLaunch[]
}

// Thrown when the API returns 429. Caught by fetchAllLaunches to checkpoint and stop.
class ThrottledError extends Error {
  readonly retryAfterSec: number
  constructor(retryAfterSec: number) {
    super(`throttled (retry after ${retryAfterSec}s)`)
    this.name = 'ThrottledError'
    this.retryAfterSec = retryAfterSec
  }
}

function loadCheckpoint(): Checkpoint | null {
  if (!existsSync(CHECKPOINT_PATH)) return null
  try {
    return JSON.parse(readFileSync(CHECKPOINT_PATH, 'utf-8')) as Checkpoint
  } catch {
    console.warn('  ⚠ checkpoint file is corrupt — ignoring and starting fresh')
    return null
  }
}

function saveCheckpoint(cp: Checkpoint): void {
  writeFileSync(CHECKPOINT_PATH, JSON.stringify(cp), 'utf-8')
}

// Keep only the fields the pipeline consumes; drops the heavy rest of the LL2 payload
// so the checkpoint (and re-reads of it) stay small across the ~80-page accumulation.
function slim(raw: RawLaunch): RawLaunch {
  const lsp = raw.launch_service_provider
  return {
    id: raw.id,
    net: raw.net,
    launch_service_provider: lsp === null ? null : { name: lsp.name, country_code: lsp.country_code ?? null },
    mission: raw.mission == null ? null : { orbit: raw.mission.orbit == null ? null : { name: raw.mission.orbit.name } },
  }
}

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
): Promise<LL2PageResponse> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS)

  try {
    const res = await fetch(url, { signal: controller.signal })

    if (res.status === 429) {
      // The anonymous reset window is ~1 hour — far too long to block on. Surface it as a
      // ThrottledError so the caller can checkpoint progress and exit for a later resume.
      const retryAfterSec = Number(res.headers.get('Retry-After') ?? 3600)
      throw new ThrottledError(retryAfterSec)
    }

    if (!res.ok) {
      throw new Error(`HTTP ${res.status} fetching ${url}`)
    }

    return (await res.json()) as LL2PageResponse
  } catch (err) {
    // Throttling is not a failure — let the caller checkpoint and exit for a later resume.
    if (err instanceof ThrottledError) throw err

    const reason = describeNetworkError(err)

    if (isRetryableNetworkError(err) && netAttempt <= MAX_NET_RETRIES) {
      const delay = BACKOFF_MS[netAttempt - 1]!
      console.warn(
        `  ${pageLabel}: request failed (${reason}). ` +
          `Retry ${netAttempt}/${MAX_NET_RETRIES} in ${delay / 1000}s…`,
      )
      await sleep(delay)
      return await fetchPage(url, pageLabel, netAttempt + 1)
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

// Fetches every page via offset pagination, resuming from a checkpoint when present.
// `ordering=net` ascending keeps historical pages stable across runs (new launches only
// append at the end), so resuming by offset never skips or duplicates older records.
// Returns the full slim record set when complete; on throttle it checkpoints and exits(0).
async function fetchAllLaunches(): Promise<RawLaunch[]> {
  const cp = loadCheckpoint()
  const all: RawLaunch[] = cp?.launches ?? []
  let offset = cp?.nextOffset ?? 0
  let count = cp?.count ?? Infinity  // unknown until the first response reports it

  if (cp) {
    console.log(
      `↻ Resuming from checkpoint: ${all.length} records already fetched, next offset ${offset}/${cp.count}`,
    )
  }

  while (offset < count) {
    const totalPages = count === Infinity ? '?' : String(Math.max(1, Math.ceil(count / PAGE_LIMIT)))
    const page = Math.floor(offset / PAGE_LIMIT) + 1
    const pageLabel = `page ${page}/${totalPages}`
    console.log(`→ Requesting ${pageLabel} (offset ${offset})…`)

    const url = `${LL2_BASE_URL}/launches/?limit=${PAGE_LIMIT}&offset=${offset}&ordering=net&format=json`

    let data: LL2PageResponse
    try {
      data = await fetchPage(url, pageLabel)
    } catch (err) {
      if (err instanceof ThrottledError) {
        // count stays null if we were throttled before any page succeeded, so a resume
        // doesn't mistake "0 known total" for "fetch complete".
        saveCheckpoint({ updatedAt: new Date().toISOString(), count: count === Infinity ? null : count, nextOffset: offset, launches: all })
        const mins = Math.ceil(err.retryAfterSec / 60)
        console.warn(`\n⏸ Rate limit reached. Progress saved: ${all.length}${count === Infinity ? '' : `/${count}`} records.`)
        console.warn(`  Re-run \`npm run data:fetch\` in ~${mins} min to continue where it left off.`)
        process.exit(0)
      }
      throw err
    }

    all.push(...data.results.map(slim))
    count = data.count
    offset += PAGE_LIMIT
    console.log(`  ✓ ${pageLabel}: +${data.results.length} records (total ${all.length}/${count})`)

    if (data.results.length === 0) break  // safety net against an unexpected empty page

    // Persist after every page so an abrupt kill (not just a clean 429) loses nothing.
    saveCheckpoint({ updatedAt: new Date().toISOString(), count, nextOffset: offset, launches: all })

    if (offset < count) await sleep(PAGE_DELAY_MS)
  }

  return all
}

// Fetches the newest `pages` pages (ordering=-net) and merges them — deduped by id —
// into the existing checkpoint's launches, WITHOUT touching nextOffset/count so the
// ascending full fetch can still resume later. Lets the app show recent launches
// (including the in-progress current year) without waiting for the full ascending sweep.
async function fetchRecentAndMerge(pages: number): Promise<void> {
  const cp = loadCheckpoint()
  const byId = new Map<string, RawLaunch>((cp?.launches ?? []).map((l) => [l.id, l]))
  const before = byId.size

  for (let page = 1; page <= pages; page++) {
    const offset = (page - 1) * PAGE_LIMIT
    const pageLabel = `recent page ${page}/${pages}`
    console.log(`→ Requesting ${pageLabel} (offset ${offset}, newest first)…`)
    const url = `${LL2_BASE_URL}/launches/?limit=${PAGE_LIMIT}&offset=${offset}&ordering=-net&format=json`

    let data: LL2PageResponse
    try {
      data = await fetchPage(url, pageLabel)
    } catch (err) {
      if (err instanceof ThrottledError) {
        console.warn(`\n⏸ Rate limit reached after merging ${byId.size - before} new record(s).`)
        break
      }
      throw err
    }

    for (const raw of data.results.map(slim)) byId.set(raw.id, raw)
    console.log(`  ✓ ${pageLabel}: +${data.results.length} (merged total ${byId.size})`)
    if (data.results.length === 0) break
    if (page < pages) await sleep(PAGE_DELAY_MS)
  }

  const merged = Array.from(byId.values())
  // Preserve the ascending fetch's progress markers; only the launches set grows.
  saveCheckpoint({
    updatedAt: new Date().toISOString(),
    count: cp?.count ?? null,
    nextOffset: cp?.nextOffset ?? 0,
    launches: merged,
  })
  console.log(`\n✓ Merged ${merged.length - before} recent record(s) into checkpoint (now ${merged.length}).`)
}

// ── Filter ────────────────────────────────────────────────────────────────────

export function isOrbital(launch: RawLaunch): boolean {
  if (launch.launch_service_provider === null) return false
  const orbitName = launch.mission?.orbit?.name
  if (orbitName === 'Suborbital') return false
  return true
}

// ── Deduplicate ────────────────────────────────────────────────────────────────

export function deduplicate(launches: RawLaunch[]): RawLaunch[] {
  const seen = new Map<string, RawLaunch>()
  for (const launch of launches) {
    seen.set(launch.id, launch)
  }
  return Array.from(seen.values())
}

// ── Aggregate ─────────────────────────────────────────────────────────────────

export function aggregate(
  launches: RawLaunch[],
  currentYear = new Date().getUTCFullYear(),
): LaunchYearAggregate[] {
  const byYear = new Map<number, {
    totalLaunches: number
    byCountry: Map<string, number>
    byProvider: Map<string, number>
  }>()

  for (const launch of launches) {
    const year = new Date(launch.net).getUTCFullYear()
    // Skip future scheduled launches (net year beyond the current year). They are planned,
    // not flown, so counting them would put misleading bars past "present" (FR-008).
    if (year > currentYear) continue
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
  // FETCH_RECENT_PAGES=N fetches the N newest pages (ordering=-net) and merges them into
  // the checkpoint, then exits. Combined with the ascending progress already on disk, a
  // following BUILD_FROM_CHECKPOINT run yields a dataset spanning 1957 → current year.
  const recentPages = Number(process.env['FETCH_RECENT_PAGES'])
  if (Number.isFinite(recentPages) && recentPages > 0) {
    await fetchRecentAndMerge(recentPages)
    return
  }

  // BUILD_FROM_CHECKPOINT=1 builds data/launches.json from whatever is already in the
  // checkpoint, without hitting the API. Lets the UI develop against real (if partial)
  // data while the rate-limited full fetch is still accumulating. The checkpoint is left
  // intact so a later full fetch still completes and overwrites the dataset.
  let rawLaunches: RawLaunch[]
  if (process.env['BUILD_FROM_CHECKPOINT']) {
    const cp = loadCheckpoint()
    if (cp === null || cp.launches.length === 0) {
      console.error('FATAL: BUILD_FROM_CHECKPOINT set but no checkpoint data found')
      process.exit(1)
    }
    console.log(`Building dataset from checkpoint: ${cp.launches.length} records (partial fetch)…`)
    rawLaunches = cp.launches
  } else {
    console.log('Fetching launches from Launch Library 2…')
    try {
      rawLaunches = await fetchAllLaunches()
    } catch (err) {
      console.error('FATAL: fetch failed:', err)
      process.exit(1)
    }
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

  // The fetch completed end-to-end, so the resume checkpoint is no longer needed.
  // In BUILD_FROM_CHECKPOINT mode we keep it so the remaining pages can still be fetched.
  if (!process.env['BUILD_FROM_CHECKPOINT'] && existsSync(CHECKPOINT_PATH)) rmSync(CHECKPOINT_PATH)

  console.log(`\n✓ ${years.length} year records written to data/launches.json`)
  console.log(`  generatedAt: ${dataset.generatedAt}`)
  console.log(`  Years: ${years[0]?.year} – ${years.at(-1)?.year}`)
}

// Run the fetch only when executed directly (npm run data:fetch), not when the
// pure functions above are imported by the test suite.
if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  void main()
}
