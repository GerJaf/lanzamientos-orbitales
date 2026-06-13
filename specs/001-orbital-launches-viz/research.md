# Research: Orbital Launches Visualisation

**Feature**: 001-orbital-launches-viz | **Generated**: 2026-06-13

## Decision Log

### D1 — Launch Library 2 API: Base URL and Endpoint

**Decision**: Use `https://ll2.thespacedevs.com/api/2.3.0/launches/` as the endpoint.

**Rationale**: LL2 v2.3.0 is the current stable version. The `/launches/` endpoint
returns all launch records with pagination.

**Key query parameters**:
- `limit=100` (maximum per page)
- `offset=N` (0-based; increment by 100 per page)
- `ordering=net` (ascending by launch date; ensures consistent ordering)

**Response envelope**:
```json
{
  "count": 18500,
  "next": "https://ll2.thespacedevs.com/api/2.3.0/launches/?limit=100&offset=100",
  "previous": null,
  "results": [ /* RawLaunch[] */ ]
}
```

Pipeline follows `next` URL until null — avoids manual offset arithmetic and handles
count changes mid-fetch.

---

### D2 — Launch Library 2 API: Field Mapping

**Decision**: Use these field paths from the LL2 response:

| Pipeline need | LL2 field path | Notes |
|---|---|---|
| Deduplication key | `id` | String UUID |
| Launch date | `net` | ISO 8601 UTC, e.g. `"1957-10-04T19:28:34Z"` |
| Provider name | `launch_service_provider.name` | e.g. `"SpaceX"` |
| Country code | `launch_service_provider.country_code` | 2-letter ISO, e.g. `"US"` |
| Orbit classification | `mission.orbit.name` | Nullable |

**Suborbital filter**: `mission?.orbit?.name !== "Suborbital"` applied client-side in
the pipeline (no server-side `is_orbital` query param exists). Records with null mission
or null orbit are included in the orbital set by default unless they have an explicit
Suborbital label.

**Country display**: `country_code` is stored as-is (2-letter ISO). A display-name
mapping (e.g., `"US"` → `"Estados Unidos"`) is a frontend concern, deferred to the
implementation phase.

---

### D3 — Launch Library 2 API: Rate Limits and Pipeline Timing

**Decision**: Add 500 ms delay between pages; implement exponential backoff on 429.

**Rationale**: LL2 unauthenticated rate limit is approximately 10 requests per 15 seconds.
At ~170 pages with 500 ms inter-page delay:
- Minimum time: 170 × 0.5 s = 85 s
- With typical network latency: ~3–5 min total
- Well within GitHub Actions 6-hour job timeout

**Implementation note**: Observe `X-RateLimit-Remaining` and `Retry-After` response
headers if available; fall back to fixed delay if headers are absent.

---

### D4 — Suborbital Filter: No Query-Param Support Confirmed

**Decision**: Filter suborbitals post-fetch by `mission?.orbit?.name !== "Suborbital"`.

**Rationale**: LL2 does not expose a stable `is_orbital=true` query parameter in v2.3.0.
Filtering client-side in the pipeline is correct per FR-013 and adds only ~10–20% extra
network traffic (suborbital launches are a minority of the total).

**Alternatives considered**: Fetching only specific orbit types via `mission__orbit__name`
Django ORM filter — uncertain whether LL2 exposes this; rejected in favour of the simpler
client-side approach which is definitely correct.

---

### D5 — Vite vs Next.js Static Export

**Decision**: Vite 5 as proposed.

**Rationale**: A single-page dashboard with no routing has no need for Next.js App Router
conventions, file-based routing, or server components. Vite's dev server is faster, config
is minimal, and the output is a plain `dist/` folder suitable for Vercel static hosting.
Aligns with Constitution Principle II and Principle VII.

**Alternatives considered**: Next.js 14 static export — rejected; adds `pages/` or
`app/` directory conventions without benefit for a zero-route SPA.

---

### D6 — Vercel Deployment from GitHub Actions

**Decision**: Use `npx vercel --prod --token=$VERCEL_TOKEN` directly in the Actions step.

**Rationale**: The official `vercel/vercel-action` GitHub Action wraps the CLI but pins
to a specific action version, adding an external dependency to track and update. Using
the CLI directly via `npx` is more transparent and always uses the latest Vercel CLI.

**Required GitHub Secrets**: `VERCEL_TOKEN`, `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID`

**Vercel auto-detection**: Vercel detects Vite projects and defaults to
`buildCommand: npm run build` and `outputDirectory: dist`. A minimal `vercel.json` is
committed to make this explicit and prevent Vercel from running its own build (we build
in CI before deploying the pre-built `dist/`).

```json
{
  "buildCommand": null,
  "outputDirectory": "dist"
}
```

**Failed-deploy behaviour**: If `npm run data:fetch` exits non-zero, the GitHub Actions
job stops before reaching the deploy step. Existing production deploy remains live
(FR-016 satisfied). Vercel does not perform partial rollbacks — a failed step simply
never reaches deployment.

---

### D7 — GitHub Actions Nightly Workflow

**Decision**: Single job with sequential steps; fetch failure stops the job before deploy.

```yaml
name: Nightly data refresh & deploy
on:
  schedule:
    - cron: '0 3 * * *'   # 3 AM UTC — avoids LL2 peak usage hours
  workflow_dispatch:        # manual trigger for testing

jobs:
  refresh-and-deploy:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: '20'
          cache: 'npm'
      - run: npm ci
      - run: npm run data:fetch        # exits non-zero → job stops here
      - run: npm run build             # only runs if fetch succeeded
      - run: npx vercel --prod --token=${{ secrets.VERCEL_TOKEN }}
        env:
          VERCEL_ORG_ID: ${{ secrets.VERCEL_ORG_ID }}
          VERCEL_PROJECT_ID: ${{ secrets.VERCEL_PROJECT_ID }}
```

**Alert on failure**: GitHub Actions sends an email to the repo owner on job failure
by default. This satisfies the FR-016 alert requirement. A dedicated Slack/webhook
notification can be added in a subsequent increment.

---

### D8 — scripts/ vs src/data/ for Pipeline Script

**Decision**: Pipeline lives at `scripts/fetch-launches.ts`.

**Rationale**: Vite treats everything under `src/` as browser-bundled source. A Node.js
pipeline script using `node:fs`, `node:https`, `process.argv`, and `process.exit` placed
in `src/data/` causes Vite to attempt browser bundling (which fails for Node builtins) or
requires `optimizeDeps.exclude` config. The `scripts/` directory is the npm ecosystem
convention for non-bundled tooling. Documented as a justified deviation from Constitution
§Technical Stack "live under src/data/".

---

### D9 — Recharts Version

**Decision**: Recharts 2.x latest stable (compatible with React 18).

**Rationale**: Recharts 2 is TypeScript-native, declarative, and well-suited for bar
charts with custom tooltips. One charting library per constitution. Recharts 3.x (if
released by implementation time) requires a separate compatibility check before adopting.
