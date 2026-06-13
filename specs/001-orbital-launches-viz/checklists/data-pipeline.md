# Data Pipeline Checklist: Orbital Launches Visualisation

**Purpose**: Validate that data pipeline requirements are precise, complete, and unambiguous
before implementation planning begins
**Created**: 2026-06-13
**Feature**: [spec.md](../spec.md)
**Depth**: Lightweight — pre-planning gate (8–12 items)
**Audience**: Author, before /speckit-plan

## Requirement Clarity

- [x] CHK001 — Is the "single documented command" in FR-011 specified beyond its mere
  existence — e.g., which script, which file it lives in, and what environment it requires?
  [Clarity, Spec §FR-011]
  **Resolved**: FR-011 now specifies `npm run data:fetch && npm run build`, script at
  `scripts/fetch-launches.ts`, output `data/launches.json`.

- [x] CHK002 — Does FR-001's phrase "most recently available data" define an upper bound
  on acceptable staleness (e.g., ≤24 h), or is that bound only implicit in the build-time
  assumption? [Ambiguity, Spec §FR-001 & Assumptions]
  **Resolved**: FR-001 now includes "with an upper bound of 24 hours of staleness
  (guaranteed nightly rebuild + redeploy)."

- [x] CHK003 — Is the suborbital exclusion filter specified as a testable requirement
  (e.g., "only launches with orbit class X are included") rather than left as a prose
  assumption? [Clarity, Spec §Assumptions]
  **Resolved**: Added FR-013 — pipeline must exclude launches where `mission.orbit.name`
  indicates suborbital trajectory.

## Requirement Completeness

- [x] CHK004 — Is the "last updated" date that US1 scenario 3 requires visibly displayed
  captured in a Functional Requirement (FR), or does it exist only in the acceptance
  scenario narrative? [Completeness, Gap — Spec §US1 vs §FR-001–012]
  **Resolved**: Added FR-014 — page MUST display last-updated date in YYYY-MM-DD format
  read from `generatedAt`.

- [ ] CHK005 — Are API rate-limit and pagination requirements defined for a full
  1957-to-present fetch (likely thousands of records across multiple pages)?
  [Completeness, Gap]
  **Deferred to plan** — Detalle técnico: paginación, rate limits y endpoints exactos
  se resuelven en plan.md.

- [x] CHK006 — Is the structure and schema of the committed static JSON asset specified
  anywhere in the requirements — field names, nesting, encoding — so implementation
  and the chart consumer agree on a contract? [Completeness, Gap]
  **Resolved**: Added "Data Contract" section after Key Entities with `LaunchYearAggregate`
  and `Dataset` TypeScript types. JSON committed at `data/launches.json`.

- [x] CHK007 — Is the deduplication rule formally stated as a Functional Requirement,
  or does it appear only as an edge case note ("deduplicate by launch identifier")?
  [Completeness, Spec §Edge Cases]
  **Resolved**: Promoted to FR-015 — pipeline MUST deduplicate by Launch Library 2 `id`
  field before aggregating counts.

## Scenario Coverage & Conflicts

- [x] CHK008 — Is there a conflict between US1 scenario 3 ("chart displays using most
  recently cached data" when source is unavailable) and the edge case ("fetch script must
  fail loudly")? The spec does not distinguish runtime unavailability (user's browser)
  from build-time failure (CI). Are both contexts covered by separate requirements?
  [Conflict, Spec §US1 & §Edge Cases]
  **Resolved**: US1.3 rewritten to build-time context (CI job fails loudly, no new deploy,
  previous data visible with generation date). Edge case split into BUILD-TIME and RUNTIME
  branches. Phrase "chart displays using the most recently cached data" eliminated.

- [x] CHK009 — Are CI failure recovery requirements defined: if the nightly fetch fails,
  does the previous deployment remain live, and is a failure alert or visible status
  required? [Gap, Exception Flow]
  **Resolved**: Added FR-016 — production deploy stays intact on CI failure, team receives
  alert, incomplete/empty dataset MUST NEVER be deployed.

## Dependencies & Assumptions

- [ ] CHK010 — Are the Launch Library 2 API endpoint(s), query parameters, and response
  fields treated as documented assumptions (with a version/stability note), rather than
  left as implicit knowledge for the implementor to discover? [Completeness, Spec §Assumptions]
  **Deferred to plan** — Detalle técnico: paginación, rate limits y endpoints exactos
  se resuelven en plan.md.

## Notes

- CHK005 y CHK010 están diferidos a plan.md por ser decisiones de implementación técnica
  (endpoints, paginación, rate limits) que no pertenecen al spec de requisitos.
- Todos los demás ítems están resueltos — el spec está listo para `/speckit-plan`.
