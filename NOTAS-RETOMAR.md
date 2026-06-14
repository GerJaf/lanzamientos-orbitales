# Notas para retomar — Spec-Kit lanzamientos orbitales

## Estado actual

- **Fase Spec-Kit completada**: Phase 1 (setup), Phase 2 parcialmente (T008-T013)
- **Bloqueo**: T014 (validar data/launches.json) — el fetch falla por rate-limit
  del API anónimo de Launch Library 2
- **Pipeline funcional pero sin auth**: scripts/fetch-launches.ts está OK con
  timeout/retry, pero LL2 anónimo limita a ~15 req/hora; necesitamos ~80 páginas

## Decisión pendiente al retomar

Conseguir API key de The Space Devs:
1. Ir a https://thespacedevs.com/llapi
2. Registrarse (gratis, sin tarjeta)
3. Obtener el token desde el dashboard
4. Guardarlo en .env como: LL2_API_KEY=<token>
5. Pedir a Claude que adapte scripts/fetch-launches.ts para usar
   Authorization: Token <key>

## Próximos pasos en orden

1. Conseguir API key (offline, en el navegador)
2. Configurar .env
3. claude --resume 5577d37c-3f30-4f3d-9748-3cba1747a831
4. Pedir adaptación del script + relanzar T014
5. Si JSON se genera: commit Phase 2, continuar con Phase 3 (UI MVP)
6. Phases 3-6 (US1, US2, US3, CI/Polish)

## Cosas a recordar

- D10 ya documentada: cambio de ll2 → ll por cert roto
- D11 pendiente: documentar la decisión de auth (haré Claude al retomar)
- scripts/ NO está trackeado en git todavía (hay que añadirlo)
- El sleep 3600 de root es del sistema, no nuestro

## ID de sesión Claude Code

5577d37c-3f30-4f3d-9748-3cba1747a831

## Pendientes generales del setup completo (no del proyecto)

1. Limpiar carpetas viejas en ~ (hotel-horarios-v1.0.0, etc.)
2. Subir skills de Anthropic a claude.ai (pdf, docx, xlsx, pptx, token-efficiency)
3. Si vuelve el warning de MCP al arrancar Claude Code, diagnosticar
