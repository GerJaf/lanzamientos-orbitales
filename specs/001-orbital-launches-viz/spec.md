# Feature Specification: Orbital Launches Visualisation

**Feature Branch**: `001-orbital-launches-viz`

**Created**: 2026-06-13

**Status**: Draft

**Input**: User description: "Aplicación web pública y estática que cuantifica y visualiza los lanzamientos orbitales de satélites a nivel mundial."

## User Scenarios & Testing *(mandatory)*

### User Story 1 — Historical Overview Chart (Priority: P1)

A space enthusiast visits the site and immediately sees a bar chart showing how many
orbital launches took place each year from 1957 to the present. No interaction is
required — the full chart loads by default.

**Why this priority**: This is the core value proposition and the minimum viable product.
Every other feature (filtering, tooltips) is additive on top of this view.

**Independent Test**: Visiting the app URL displays a fully labelled chart with one bar
per year from 1957 to the current year, with a numeric Y-axis (launch count) and a year
X-axis — delivers standalone value with no other feature needed.

**Acceptance Scenarios**:

1. **Given** the user opens the app, **When** the page loads, **Then** a bar chart appears
   showing one bar per year from 1957 to the current year, with labelled axes.
2. **Given** the chart is displayed, **When** the user reads the page, **Then** the data
   source name and a direct link to the source are visible at all times.
3. **Given** the data source is temporarily unavailable **at build time** (CI fetch
   fails), **When** the CI job runs, **Then** la aplicación muestra los datos del
   último rebuild exitoso (el JSON committeado) con la fecha de generación visible;
   the CI job fails loudly and no new deploy is produced.

---

### User Story 2 — Year Range Filter (Priority: P2)

A journalist wants to focus on the last 20 years. She uses a range selector to narrow
the chart to 2004–2024; the chart updates immediately with rescaled axes.

**Why this priority**: Filtering multiplies utility for users with specific research
questions, but the app delivers clear value without it.

**Independent Test**: With the full chart displayed, using the year range control narrows
the chart to the selected range and rescales both axes to the visible data — confirming
the filter works end-to-end.

**Acceptance Scenarios**:

1. **Given** the full chart is visible, **When** the user sets the start year to 2000,
   **Then** the chart shows only bars from 2000 onwards and the Y-axis rescales.
2. **Given** a custom range is active, **When** the user resets the selector,
   **Then** the full 1957-to-present range is restored.
3. **Given** the user sets start year equal to end year, **When** the range is applied,
   **Then** the chart shows a single bar for that year without errors.

---

### User Story 3 — Per-Year Detail Tooltip (Priority: P3)

An educator preparing a lesson hovers over the 1969 bar to find the exact launch count
and the top contributing countries and providers for that year, ready to cite in class.

**Why this priority**: The tooltip enriches the primary view with dimensional breakdowns
requested in the brief, but the chart is fully useful without it.

**Independent Test**: Hovering over any bar shows a tooltip with: the year, total launch
count, top-3 countries by count, and top-3 providers by count — all sourced from the
same dataset as the chart.

**Acceptance Scenarios**:

1. **Given** the chart is displayed, **When** the user hovers over a bar for year Y,
   **Then** a tooltip appears showing: year Y, total launches N, top-3 countries
   (name + count each), top-3 providers (name + count each).
2. **Given** a year has fewer than 3 distinct countries, **When** the user hovers,
   **Then** the tooltip shows all available countries without padding with empty entries.
3. **Given** the user moves the cursor off the bar, **When** the cursor leaves the bar area,
   **Then** the tooltip disappears cleanly.

---

### Edge Cases

- What happens when a year has zero launches? The year still appears on the X-axis with
  an explicit zero-height bar — it is never omitted from the timeline.
- What happens when the current year has only partial data? The bar for the current year
  is visually distinguished (e.g., a different shade or a "(partial)" label) to prevent
  misleading year-over-year comparison.
- What if the data source is unreachable at fetch time?
  - **BUILD-TIME (CI)**: if the fetch fails, the CI job MUST fail loudly and NOT produce
    a new deploy. The previous deployment remains live with its data. No browser-side
    caching is involved.
  - **RUNTIME (browser)**: no fallback applies because all data is served from the
    committed static JSON.
- What if a top-3 tie exists (two providers with identical count)? Ties are broken
  alphabetically; the tooltip shows a maximum of 3 entries.
- What if the API returns duplicate entries for the same launch? See FR-015.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The application MUST display a chart showing total orbital launch attempts
  per year from 1957 to the most recently available data, with an upper bound of 24 hours
  of staleness (guaranteed nightly rebuild + redeploy).
- **FR-002**: The chart MUST label the X-axis by year and the Y-axis by launch count,
  with units visible without additional interaction.
- **FR-003**: The data source name and a direct link to the source MUST be visible on
  the page at all times (footer or chart subtitle).
- **FR-004**: Users MUST be able to restrict the chart to a custom year range using a
  visual range selector.
- **FR-005**: When the year range changes, the chart MUST update immediately and the
  Y-axis MUST rescale to the visible data — no full page reload required.
- **FR-006**: Hovering over a year's bar MUST display a tooltip showing: total launches
  that year, top-3 countries by launch count (name and count), top-3 launch providers
  by launch count (name and count).
- **FR-007**: A year with zero launches MUST appear as an explicit zero bar, not be
  omitted from the axis.
- **FR-008**: The current (incomplete) year MUST be visually distinguished from complete
  years.
- **FR-009**: The application MUST be fully functional without any server-side runtime
  and MUST deploy as a static file bundle.
- **FR-010**: The application MUST contain no third-party analytics scripts, advertising
  pixels, or tracking cookies.
- **FR-011**: All launch data MUST be fetchable and the full chart reproducible by
  running the command `npm run data:fetch && npm run build`, which executes the script at
  `scripts/fetch-launches.ts` and produces `data/launches.json` before the frontend
  build — with no manual steps.
- **FR-012**: The application MUST be usable on viewports at least 375 px wide without
  horizontal scrolling.
- **FR-013**: The data pipeline MUST include only launches whose orbit classification in
  Launch Library 2 is NOT 'Suborbital'. Specifically, launches where the
  `mission.orbit.name` field (or equivalent) indicates a suborbital trajectory are
  excluded.
- **FR-014**: The page MUST display the data's last-updated date in YYYY-MM-DD format,
  read from the `generatedAt` field of the committed dataset.
- **FR-015**: The data pipeline MUST deduplicate launches by their unique Launch Library 2
  identifier (field `id`) before aggregating counts.
- **FR-016**: If the nightly CI job fails, the production deploy MUST remain intact and
  the team MUST receive an alert (exact mechanism defined in the plan). A dataset that is
  incomplete or empty MUST NEVER be deployed.

### Key Entities

- **Launch**: A single orbital launch attempt. Attributes: launch date (year extracted),
  outcome (success/failure — both are counted), country of launch provider, launch
  provider name. Suborbital launches are excluded.
- **AnnualSummary**: Aggregated data for one calendar year. Attributes: year, total
  launch count, ranked list of countries with individual counts, ranked list of providers
  with individual counts.
- **YearRange**: The active filter. Attributes: start year, end year. Defaults to
  full range (1957 – current year).

### Data Contract

The committed static JSON asset (`data/launches.json`) conforms to the following
TypeScript types:

```typescript
type LaunchYearAggregate = {
  year: number
  totalLaunches: number
  byCountry: Array<{ country: string; count: number }>  // ordenado desc, top 3 mantenido en cliente
  byProvider: Array<{ provider: string; count: number }>
  isPartial: boolean  // true solo para año actual
}

type Dataset = {
  generatedAt: string  // ISO 8601 UTC
  source: { name: string; url: string; apiVersion: string }
  years: LaunchYearAggregate[]
}
```

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A first-time visitor can identify the year with the most launches and
  its count within 10 seconds of the page loading, without any interaction.
- **SC-002**: Filtering the chart to a custom year range requires no more than 3 user
  interactions and the chart updates without a perceptible delay.
- **SC-003**: A journalist can cite a specific year's launch count with source
  attribution in under 30 seconds (hover tooltip + visible source link).
- **SC-004**: The application displays the chart on a standard mobile device within
  5 seconds on a 4G connection.
- **SC-005**: The complete dataset from 1957 to present can be regenerated from source
  with a single documented command and zero manual steps.
- **SC-006**: No third-party network request is made after the initial page load,
  verifiable via the browser network inspector.

## Assumptions

- **Data source**: Launch Library 2 (The Space Devs) is the primary source, accessed via
  `https://ll.thespacedevs.com/2.3.0/launches/` (valid TLS, Google Trust Services). The
  canonical domain `ll2.thespacedevs.com` has served a self-signed certificate since
  2026-06-04 and is not used (see research.md D10). Data is available without
  authentication for reasonable request volumes.
- **"Country" definition**: Country refers to the nationality of the launch
  provider/operator (e.g., SpaceX → USA, Arianespace → France), not the launch site
  country or the payload owner's country.
- **Launch counting**: All orbital launch attempts are counted, including failures,
  consistent with standard historical launch statistics practice.
- **Data currency**: Data is fetched at build time and committed to the repository as
  a static JSON asset. The site is redeployed on a nightly CI schedule so data is at
  most ~24 hours stale — acceptable given the ~250 launches/year cadence. This approach
  satisfies Constitution Principle V (full reproducibility via a single command),
  Principle II (zero server runtime), and Principle VII (one data path, no dual
  fetch logic). It also eliminates runtime API rate-limit and CORS concerns.
- **Suborbital exclusion**: Only Earth-orbit-and-beyond missions are counted; suborbital
  flights are excluded.
- **Mobile range selector**: The year-range selector may degrade to text inputs on small
  viewports in v1 if a drag-based slider is not practical at that width.
- **No user accounts**: No login, preferences, or personalisation of any kind.
- **Interface language**: The UI is in Spanish; data values (country names, provider
  names) appear in English as returned by the API.
