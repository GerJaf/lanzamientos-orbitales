<!--
Sync Impact Report
Version change: (none) → 1.0.0 — initial ratification
Added sections:
  - Core Principles (7 principles: I–VII)
  - Technical Stack & Constraints
  - Governance
Modified principles: N/A (initial version)
Removed sections: N/A (initial version)
Templates checked:
  - .specify/templates/plan-template.md  ✅ Constitution Check section present; references constitution generically — no update needed
  - .specify/templates/spec-template.md  ✅ No constitution-specific references — no update needed
  - .specify/templates/tasks-template.md ✅ No constitution-specific references — no update needed
Deferred TODOs: none
-->

# Lanzamientos Orbitales Constitution

## Core Principles

### I. Public & Verifiable Data Sources

All data MUST originate from publicly accessible, verifiable sources.
Every source URL or dataset reference MUST be cited in code — either as an
inline comment at the fetch call site or in a dedicated `src/data/sources.ts`
constants file. No proprietary, paywalled, or unverifiable data may be used.

**Rationale**: Reproducibility and trust depend entirely on traceable, open origins.

### II. Static Frontend — No Own Backend

The application MUST be deployable as a fully static site or client-rendered
bundle. No custom server-side runtime (API routes serving dynamic data,
databases, user sessions) may be introduced. All data fetching MUST occur
client-side from public APIs or pre-built static assets committed to the repo.

**Rationale**: Eliminates operational burden and an entire class of backend
security concerns for a read-only data dashboard.

### III. Clarity Over Quantity in Visualisations

A new chart MUST answer a clearly stated question before it is added. Prefer
one well-labelled chart over three that overlap in insight. Axes, units, and
data sources MUST be visible or accessible on every visualisation. Adding a
chart that duplicates existing insight requires explicit written justification.

**Rationale**: Cognitive load compounds; dashboards bloat without this gate.

### IV. TypeScript with Explicit Types

All source files MUST be TypeScript. `any` is forbidden — use `unknown` and
narrow where necessary. Every exported function MUST carry explicit parameter
and return types. Type assertions (`as T`) require an inline justification
comment. The project MUST pass `tsc --noEmit` cleanly before any merge.

**Rationale**: Explicit types serve as machine-checked documentation and catch
data-shape mismatches early — especially important when consuming external
public APIs whose schemas vary or evolve.

### V. Full Reproducibility

Any chart or derived dataset MUST be regeneratable by running a single
documented command (e.g., `npm run fetch && npm run build`) against the
original public source, with no manual download, copy-paste, or intermediate
step outside the repo. Raw-data transform scripts MUST be committed. One-off
data wrangling performed outside the repository is prohibited.

**Rationale**: A visualisation that cannot be reproduced from source is
effectively undocumented and will silently rot as upstream data changes.

### VI. Zero Third-Party Tracking

The deployed application MUST NOT load third-party analytics scripts,
advertising pixels, or any cookie-setting resource not strictly necessary for
core functionality. No `localStorage` or `sessionStorage` keys may be written
for user-tracking purposes. Dependencies that bundle telemetry (e.g., certain
CDN-hosted resources with embedded beacons) MUST be replaced or self-hosted.

**Rationale**: A public data tool has no reason to surveil its visitors;
tracking would contradict the project's transparency ethos.

### VII. Simplicity First — Incremental Complexity

The initial scope MUST be: launches per year (count over time). Each
additional data dimension (vehicle type, country, success rate, orbit class…)
MUST be introduced as a discrete, reviewable increment — not bundled with
other dimensions. Every new dimension MUST be justified by a concrete user
question it answers.

**Rationale**: Starting simple surfaces data-quality issues early and
prevents scope creep from undermining the foundation before it is solid.

## Technical Stack & Constraints

- **Language**: TypeScript strict mode (`noImplicitAny`, `exactOptionalPropertyTypes`,
  `noUnusedLocals`, `noUnusedParameters`)
- **Rendering**: Static export or client-side rendering (Next.js static export
  or Vite); no SSR runtime required in production
- **Charting**: One charting library per project (e.g., Recharts, Chart.js, or
  Observable Plot); mixing multiple chart renderers is prohibited
- **Data pipeline**: Fetch/transform scripts live under `src/data/` and MUST
  run without a prior build step (e.g., via `tsx` or `ts-node`)
- **Package manager**: One lockfile per repo; do not mix npm/yarn/pnpm

## Governance

This constitution supersedes all other project-level practices. Amendments require:

1. A rationale explaining which principle is added, changed, or removed and why.
2. A version bump per semantic versioning:
   - MAJOR: principle removal or redefinition that breaks existing patterns
   - MINOR: new principle or section added
   - PATCH: clarifications, wording fixes, non-semantic refinements
3. An updated Sync Impact Report (HTML comment at the top of this file).

All implementation plans (`plan.md`) MUST include a Constitution Check section
mapping each gating principle to the proposed design. Any violation MUST be
justified in the plan's Complexity Tracking table before work begins.

**Version**: 1.0.0 | **Ratified**: 2026-06-13 | **Last Amended**: 2026-06-13
