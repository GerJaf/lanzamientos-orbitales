# Tasks: Orbital Launches Visualisation

**Input**: Design documents from `specs/001-orbital-launches-viz/`

**Prerequisites**: plan.md ✅ | spec.md ✅ | research.md ✅ | data-model.md ✅ | contracts/ ✅

**Tests**: Vitest unit tests incluidos únicamente para lógica del pipeline (agregación,
filtros, deduplicación) — los acceptance scenarios de UI se validan manualmente per
quickstart.md.

**Organization**: Tareas agrupadas por user story para permitir implementación y
verificación independiente de cada historia.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Se puede ejecutar en paralelo (archivos distintos, sin dependencias pendientes)
- **[Story]**: Historia de usuario a la que pertenece la tarea (US1/US2/US3)
- Rutas exactas de archivo incluidas en cada descripción

---

## Phase 1: Setup (Infraestructura compartida)

**Purpose**: Inicialización del proyecto y estructura de directorios

- [x] T001 Inicializar proyecto con `npm create vite@latest . -- --template react-ts` y verificar que arranca el servidor de desarrollo
- [x] T002 Configurar `tsconfig.json` con `strict: true`, `noUnusedLocals`, `noUnusedParameters`, `exactOptionalPropertyTypes`, `noImplicitReturns`, `noFallthroughCasesInSwitch`
- [x] T003 [P] Instalar y configurar Tailwind CSS 3: `tailwind.config.ts`, `postcss.config.js`, directiva `@tailwind` en `src/index.css`
- [x] T004 [P] Instalar Recharts 2 (`recharts`) y verificar compatibilidad con React 18
- [x] T005 [P] Instalar `tsx`; añadir scripts a `package.json`: `"data:fetch": "tsx scripts/fetch-launches.ts"`, `"type-check": "tsc --noEmit"`
- [x] T006 [P] Instalar Vitest y `@vitest/coverage-v8`; crear `vitest.config.ts` con `include: ['tests/**/*.test.ts']`
- [x] T007 Crear estructura de directorios: `src/components/`, `src/hooks/`, `src/types/`, `scripts/`, `data/`, `tests/`, `public/`

**Checkpoint**: `npm run dev` levanta en localhost:5173 sin errores TypeScript

---

## Phase 2: Foundational (Prerequisitos bloqueantes)

**Purpose**: Pipeline de datos y tipos compartidos que DEBEN estar completos antes de
cualquier historia de usuario. Todos los componentes React consumen `data/launches.json`.

**⚠️ CRÍTICO**: Ninguna historia de usuario puede comenzar hasta completar esta fase.

- [x] T008 [P] Crear `src/types/launches.ts` re-exportando `Dataset`, `LaunchYearAggregate`, `RawLaunch`, `LL2PageResponse` desde `specs/001-orbital-launches-viz/contracts/dataset.ts` (copiar los tipos al árbol fuente)
- [x] T009 Crear `scripts/fetch-launches.ts`: importar tipos de `src/types/launches.ts`; definir constantes `LL2_BASE_URL = "https://ll2.thespacedevs.com/api/2.3.0/"`, `SOURCE_NAME`, `API_VERSION`; stub `main()` con `process.exit(0)`
- [x] T010 Implementar bucle de paginación en `scripts/fetch-launches.ts`: `GET /launches/?limit=100&offset=N&ordering=net`; seguir campo `next` hasta `null`; delay de 500 ms entre páginas; backoff exponencial en respuesta 429
- [x] T011 Añadir filtrado y deduplicación en `scripts/fetch-launches.ts`: excluir registros con `launch_service_provider === null`; excluir `mission?.orbit?.name === "Suborbital"` (FR-013); deduplicar por `id` con `Map<string, RawLaunch>` antes de agregar (FR-015)
- [x] T012 Implementar agregación en `scripts/fetch-launches.ts`: extraer año de `new Date(net).getUTCFullYear()`; acumular `totalLaunches`, `Map<country_code, count>`, `Map<provider_name, count>` por año; ordenar cada mapa desc por count + asc por nombre en empates
- [x] T013 Implementar escritura del JSON en `scripts/fetch-launches.ts`: construir `Dataset` con `generatedAt: new Date().toISOString()`, `source: { name, url, apiVersion }`, `years` ordenados asc; marcar `isPartial: true` solo para el año actual (FR-008); escribir `data/launches.json` con `fs.writeFileSync`; salir con código no-zero ante cualquier fallo (FR-016)
- [x] T014 Ejecutar `npm run data:fetch` y validar `data/launches.json`: primer año 1957, último año actual con `isPartial: true`, `generatedAt` en ISO 8601, `source.name === "Launch Library 2"`

**Checkpoint**: `data/launches.json` existe, cumple el schema `Dataset`, y el pipeline
sale con código 0

---

## Phase 3: User Story 1 — Historical Overview Chart (Priority: P1) 🎯 MVP

**Goal**: El visitante ve inmediatamente un bar chart con un bar por año (1957–presente),
ejes etiquetados, atribución de fuente y fecha de última actualización — sin ninguna
interacción requerida.

**Independent Test**: Abrir `http://localhost:5173` muestra el bar chart completo con
barra por año desde 1957, eje Y con conteo, eje X con año, nombre de fuente + enlace
visibles, y fecha de actualización en YYYY-MM-DD. La barra del año actual se distingue
visualmente.

- [x] T015 [P] [US1] Crear `src/components/LaunchChart.tsx`: `<BarChart>` de Recharts con `<XAxis dataKey="year">`, `<YAxis>` con label "Lanzamientos", `<Bar dataKey="totalLaunches">`; prop `data: LaunchYearAggregate[]`; color de barra diferenciado cuando `isPartial === true` (FR-008)
- [x] T016 [P] [US1] Crear `src/components/Footer.tsx`: recibe `source: Dataset['source']` y `generatedAt: string`; renderiza nombre de fuente como enlace `<a href={source.url}>` (FR-003); muestra `generatedAt` formateado como `YYYY-MM-DD` (FR-014)
- [x] T017 [US1] Actualizar `src/App.tsx`: importar `data/launches.json` como asset estático tipado (`import dataset from '../data/launches.json' assert { type: 'json' }`); renderizar `<LaunchChart data={dataset.years} />` y `<Footer source={dataset.source} generatedAt={dataset.generatedAt} />`
- [x] T018 [US1] Aplicar layout Tailwind responsive en `src/App.tsx` y `src/components/LaunchChart.tsx`: contenedor `w-full`, chart con `min-w-0`, viewport mínimo 375 px sin scroll horizontal (FR-012); altura del chart proporcional en mobile
- [x] T019 [US1] Verificar manualmente los acceptance scenarios de US1 según `quickstart.md` Step 2: una barra por año 1957-presente, ejes etiquetados, enlace de fuente visible, barra del año actual distinguida, fecha de actualización visible

**Checkpoint**: US1 completamente funcional e independientemente testeable —
MVP desplegable

---

## Phase 4: User Story 2 — Year Range Filter (Priority: P2)

**Goal**: La periodista puede restringir el chart a un rango de años personalizado;
el chart se actualiza inmediatamente con ejes re-escalados.

**Independent Test**: Con el chart completo visible, cambiar el año inicial a 2000
muestra solo barras desde 2000 y el eje Y re-escala. Resetear restaura el rango completo.
Fijar inicio = fin = 1969 muestra una sola barra sin errores.

- [x] T020 [P] [US2] Crear `src/hooks/useYearRange.ts`: estado `YearRange { start, end }`; valores iniciales derivados de `dataset.years[0].year` y `dataset.years.at(-1).year`; `setStart(n)` con validación `n <= end`; `setEnd(n)` con validación `n >= start`; `reset()` restaura valores iniciales
- [x] T021 [P] [US2] Crear `src/components/YearRangeSelector.tsx`: recibe `yearRange: YearRange`, `minYear: number`, `maxYear: number`, `onChange: (r: YearRange) => void`, `onReset: () => void`; renderiza dos `<input type="number">` con `min`/`max`; botón de reset; en mobile puede degradar a inputs en lugar de slider (Assumption §Mobile range selector)
- [x] T022 [P] [US2] Actualizar `src/components/LaunchChart.tsx`: añadir prop opcional `yearRange?: YearRange`; filtrar `data` con `year >= start && year <= end` antes de pasar al `<BarChart>`; el `<YAxis>` sin `domain` fijo para que Recharts auto-escale al rango visible
- [x] T023 [US2] Actualizar `src/App.tsx`: instanciar `useYearRange(dataset)`; renderizar `<YearRangeSelector>` conectado al hook; pasar `yearRange` a `<LaunchChart>` (depends on T020, T021, T022)
- [x] T024 [US2] Verificar manualmente los acceptance scenarios de US2 según `quickstart.md` Step 2: filtro a 2000-presente, reset a rango completo, rango de un solo año (start=end=1969)

**Checkpoint**: US1 y US2 funcionan independientemente; el filtro no rompe el chart base

---

## Phase 5: User Story 3 — Per-Year Detail Tooltip (Priority: P3)

**Goal**: Al hacer hover sobre una barra el educador ve: año, total de lanzamientos,
top-3 países con conteo, top-3 proveedores con conteo — listo para citar.

**Independent Test**: Hovear la barra de 1969 muestra tooltip con año 1969, total N,
tres países (nombre + conteo), tres proveedores (nombre + conteo). Un año con < 3 países
muestra solo los disponibles. Al salir el cursor el tooltip desaparece limpiamente.

- [x] T025 [P] [US3] Crear `src/components/ChartTooltip.tsx`: componente Recharts `CustomTooltip` con prop `payload`; extrae `LaunchYearAggregate` del payload; muestra año, `totalLaunches`, `byCountry.slice(0, 3)` (country + count), `byProvider.slice(0, 3)` (provider + count); no rellena con filas vacías si hay < 3 entradas (US3.2)
- [x] T026 [US3] Conectar `ChartTooltip` en `src/components/LaunchChart.tsx`: añadir `<Tooltip content={<ChartTooltip />} />` dentro del `<BarChart>`
- [x] T027 [US3] Verificar manualmente los acceptance scenarios de US3 según `quickstart.md` Step 2: tooltip en 1969, tooltip con < 3 países en años tempranos, tooltip desaparece al salir el cursor

**Checkpoint**: Las tres historias de usuario (US1 + US2 + US3) son funcionales
e independientemente testeables

---

## Phase 6: CI/CD, Tests y Polish

**Purpose**: Pipeline de CI nocturno, tests de pipeline, verificación de constitución
y validación end-to-end.

- [x] T028 Crear `.github/workflows/nightly.yml`: cron `0 3 * * *` + `workflow_dispatch`; job `refresh-and-deploy` con pasos: `actions/checkout@v4`, `actions/setup-node@v4` (Node 20, cache npm), `npm ci`, `npm run data:fetch`, `npm run build`, `npx vercel --prod --token=${{ secrets.VERCEL_TOKEN }}` con env `VERCEL_ORG_ID` y `VERCEL_PROJECT_ID` (D6, D7 en research.md)
- [x] T029 Crear `vercel.json` con `{ "buildCommand": null, "outputDirectory": "dist" }` para deploy del `dist/` pre-construido en CI sin que Vercel re-ejecute el build
- [x] T030 [P] Escribir tests unitarios en `tests/pipeline.test.ts` con Vitest: (a) suborbital filter excluye `orbit.name === "Suborbital"`; (b) deduplicación elimina IDs repetidos; (c) `isPartial` es `true` solo para el año actual; (d) tie-breaking alfabético en byCountry/byProvider; (e) registros con `launch_service_provider === null` son excluidos
- [x] T031 [P] Ejecutar `npm run type-check` y corregir cualquier error TypeScript hasta obtener salida limpia (Constitution Principle IV)
- [x] T032 Ejecutar la validación completa de `quickstart.md` Steps 1-6: pipeline, chart manual, build de producción, bundle check, network isolation, CI failure simulation
- [x] T033 [P] Verificar FR-010 y SC-006: abrir `npx serve dist` en el browser, comprobar en DevTools Network que no hay requests a dominios de terceros tras la carga inicial

---

## Dependencies & Execution Order

### Phase Dependencies

```
Phase 1 (Setup)        → sin dependencias, puede comenzar inmediatamente
Phase 2 (Foundational) → requiere Phase 1 completa; BLOQUEA todas las historias
Phase 3 (US1)          → requiere Phase 2 (necesita data/launches.json y tipos)
Phase 4 (US2)          → requiere Phase 2; puede solaparse con Phase 3 parcialmente
Phase 5 (US3)          → requiere Phase 3 (LaunchChart debe existir para añadir tooltip)
Phase 6 (CI/Polish)    → requiere Phases 3-5 según los items; T030-T031 pueden empezar antes
```

### User Story Dependencies

- **US1 (P1)**: Comienza tras Phase 2 — sin dependencias en otras historias
- **US2 (P2)**: Comienza tras Phase 2 — integra con LaunchChart (T022 depende de T015)
- **US3 (P3)**: Comienza tras T015 (LaunchChart.tsx debe existir) — independiente de US2

### Within Each User Story

- T015 y T016 son paralelos (archivos distintos) → T017 los une
- T020 y T021 son paralelos → T022 puede hacerse en paralelo → T023 une todo
- T025 es paralela → T026 la conecta

---

## Parallel Opportunities

### Phase 1 — Setup
```
Parallel batch: T003, T004, T005, T006  (Tailwind / Recharts / tsx / Vitest)
Sequential:     T001 → T002 → parallel batch → T007
```

### Phase 2 — Foundational
```
T008 [P]  (src/types/launches.ts)   ─┐
T009      (scripts/fetch-launches.ts)─┘ (T008 y T009 en paralelo, distintos archivos)
T010 → T011 → T012 → T013 → T014   (secuencial dentro del mismo script)
```

### Phase 3 — US1
```
Parallel: T015 (LaunchChart)  T016 (Footer)
          └──────────┬──────────┘
                   T017 (App.tsx) → T018 (estilos) → T019 (verificación)
```

### Phase 4 — US2
```
Parallel: T020 (hook)  T021 (selector)  T022 (chart filter)
          └──────────────────┬───────────────────┘
                           T023 (App.tsx wire) → T024 (verificación)
```

### Phase 5 — US3
```
T025 (ChartTooltip) → T026 (conectar) → T027 (verificación)
```

### Phase 6 — CI/Polish
```
Parallel: T029 (vercel.json)  T030 (Vitest tests)  T031 (type-check)  T033 (network audit)
Sequential: T028 (workflow.yml) → T032 (quickstart end-to-end)
```

---

## Implementation Strategy

### MVP First (User Story 1 solamente)

1. Completar Phase 1: Setup (T001-T007)
2. Completar Phase 2: Foundational — pipeline operativo (T008-T014)
3. Completar Phase 3: US1 — chart histórico (T015-T019)
4. **PARAR Y VALIDAR**: Verificar US1 independientemente
5. Desplegar como MVP

### Entrega incremental

```
Setup + Foundational  →  pipeline operativo y tipos definidos
+ US1                 →  bar chart completo (MVP desplegable) ✓
+ US2                 →  filtro de rango de años ✓
+ US3                 →  tooltip con desglose ✓
+ CI/Polish           →  cron nocturno + tests + verificación final ✓
```

Cada incremento añade valor sin romper el anterior.

---

## Notes

- `[P]` = archivos distintos o sin dependencias pendientes; pueden ejecutarse en paralelo
- `[Story]` mapea la tarea a una historia de usuario para trazabilidad
- El pipeline completo (T009-T013) es secuencial — todas las funciones van en el mismo archivo
- La validación de acceptance scenarios (T019, T024, T027) se hace manualmente con el browser
- T030 (Vitest) cubre únicamente la lógica pura del pipeline, no el rendering del chart
- `data/launches.json` debe existir antes de `npm run dev`; en CI se genera en el mismo job
- Hacer commit después de cada checkpoint verificado
