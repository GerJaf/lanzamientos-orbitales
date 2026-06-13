# Quickstart Validation Guide: Orbital Launches Visualisation

**Feature**: 001-orbital-launches-viz | **Generated**: 2026-06-13
**Purpose**: Prove the feature works end-to-end after implementation.
**See also**: [Data Model](data-model.md) | [Data Contract](contracts/dataset.ts)

## Prerequisites

- Node.js 20 LTS (`node --version` should print `v20.x.x`)
- `npm install` completed in repo root
- Network access to `https://ll2.thespacedevs.com`

---

## Step 1 — Run the Data Pipeline

```bash
npm run data:fetch
```

**Expected outcome**:
- `data/launches.json` created or updated
- Console shows page-by-page progress and a final summary, e.g.:
  ```
  Fetched 17240 launches → 15800 orbital after filter → 68 year records written
  data/launches.json updated (generatedAt: 2026-06-13T03:00:00.000Z)
  ```
- Process exits with code 0

**Spot checks**:
```bash
# Confirm first year is 1957, last year is current, isPartial is true on last
node -e "
  const d = require('./data/launches.json');
  console.log('first:', d.years[0]);
  console.log('last:', d.years.at(-1));
  console.log('source:', d.source.name);
  console.log('generatedAt:', d.generatedAt);
"

# Confirm no suborbital leakage (manual spot-check: 1961 should have ~6 orbital)
node -e "
  const d = require('./data/launches.json');
  const y1961 = d.years.find(y => y.year === 1961);
  console.log('1961:', y1961);
"
```

---

## Step 2 — Start Dev Server and Validate the Chart

```bash
npm run dev
```

Open `http://localhost:5173` (Vite default).

**Acceptance scenarios to verify manually** (mapped to spec):

| Scenario | What to check |
|---|---|
| **US1.1** — Full chart loads | One bar per year 1957–present; X-axis labelled by year; Y-axis labelled by count |
| **US1.2** — Source attribution | "Launch Library 2" and a clickable link to the API visible at all times (footer or subtitle) |
| **FR-008** — Partial year | Most recent year bar visually distinct (different shade or "parcial" label) |
| **FR-014** — Last updated | Page shows today's date in `YYYY-MM-DD` format |
| **US2.1** — Year filter | Set start year to 2000 → only bars from 2000 visible; Y-axis rescales; no page reload |
| **US2.2** — Filter reset | Reset selector → full 1957–present range restored |
| **US2.3** — Single-year range | Set start = end = 1969 → single bar displayed; no errors |
| **US3.1** — Tooltip | Hover 1969 bar → tooltip: year 1969, total N, top-3 countries (name + count), top-3 providers (name + count) |
| **US3.2** — Sparse tooltip | Hover a year with < 3 distinct countries → tooltip shows only available entries; no blank rows |
| **US3.3** — Tooltip dismiss | Move cursor off bar → tooltip disappears cleanly |
| **FR-007** — Zero bar | Find a year with 0 launches (if any in the data); confirm a zero-height bar appears on the axis |
| **FR-012** — Mobile viewport | DevTools → set viewport to 375 px wide; chart fits; no horizontal scroll |

---

## Step 3 — Production Build

```bash
npm run build
```

**Expected outcome**:
- `dist/` directory created with `index.html` and hashed assets
- No TypeScript errors (`tsc --noEmit` passes as part of build or separately)
- No ESLint errors

**Verify the pipeline script is not bundled into the frontend**:
```bash
grep -r "fetch-launches\|ll2.thespacedevs" dist/ \
  && echo "FAIL: pipeline or API URL leaked into bundle" \
  || echo "OK: pipeline code not in browser bundle"
```

**Verify `data/launches.json` is included in the build output**:
```bash
ls dist/data/launches.json \
  && echo "OK: JSON asset present" \
  || echo "FAIL: JSON missing from dist/"
```

---

## Step 4 — Network Isolation Check (SC-006)

Serve the production build locally:
```bash
npx serve dist
```

Open `http://localhost:3000`. Open DevTools → Network tab → reload the page.

After the initial page load completes:
- All requests should resolve to `localhost:3000` only
- Zero requests to `ll2.thespacedevs.com` or any analytics/CDN domain
- `data/launches.json` loads from the app's own origin as a static file

---

## Step 5 — CI Failure Simulation (FR-016)

Test that a fetch failure leaves `data/launches.json` unchanged and exits non-zero:

```bash
# Temporarily set an invalid URL via env var (implement the pipeline to respect this)
LL2_BASE_URL=https://invalid.example.com npm run data:fetch
echo "Exit code: $?"

# data/launches.json should be unchanged
node -e "
  const d = require('./data/launches.json');
  console.log('Still valid:', d.years.length, 'years,', 'generatedAt:', d.generatedAt);
"
```

**Expected**: exit code non-zero; `data/launches.json` unchanged from the last successful run.

---

## Step 6 — Type Check (Constitution Principle IV)

```bash
npx tsc --noEmit
```

**Expected**: zero errors. Any `any` usage should have been caught during development.
