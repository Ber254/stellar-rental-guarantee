# Auditoría de calidad web — Safexy (2026-12-21)

Metodología: skill `web-quality-audit` (evidence-led). Objetivo:
`https://rental-guarantee-stellar.vercel.app` (landing pública, desktop).

## Evidencia

| Señal | Alcance | Resultado | Fuente |
| --- | --- | --- | --- |
| Accessibility | landing, navegador real | **100/100** | Lighthouse |
| Best Practices | landing, navegador real | **100/100** | Lighthouse |
| SEO | landing, navegador real | **100/100** | Lighthouse |
| Long tasks (>50 ms) | trace de render | **0** | Trace Chromium |
| Tarea máxima | trace de render | 36 ms | Trace Chromium |
| JS de la página | trace de render | mínimo (13 scripts, 6,6 ms total) | Trace Chromium |
| LCP / INP / CLS | — | no calculados por el trazador* | — |

\* El trace del navegador no emite Core Web Vitals; la ausencia de long tasks y
el scripting mínimo son señal fuerte, pero la medición de campo (CrUX) queda
pendiente para la validación definitiva.

## Hallazgos

**Críticos: 0 · Altos: 0** — Lighthouse sin fallos en las tres categorías.

**Medios (2, mejoras):**
- **[Performance]** Sin `<link rel="preconnect">` para orígenes de terceros
  (actualmente no hay CDN externo — registrar si se agrega alguno).
  `src/app/layout.tsx`
- **[SEO]** Falta `robots.txt` y sitemap XML (Next puede generarlos con
  `app/robots.ts` y `app/sitemap.ts` — 5 minutos).

**Bajos (1):**
- **[SEO/Agentic]** Opcional: `llms.txt` con el resumen del producto para
  herramientas de IA (no afecta ranking; señal de prolijidad).

## Resumen

- Performance: sin long tasks, JS mínimo; CWV de campo pendiente
- Accesibilidad: **automático 100** — los fixes de `MD/A11Y_AUDIT_2026-12-21.md` rindieron
- SEO: 100 automático; mejoras menores listadas arriba
- Mejores prácticas: 100
- Agentic browsing: HTML semántico con labels/roles correctos (verificado en la auditoría a11y)

## Prioridad recomendada

1. `robots.ts` + `sitemap.ts` (medio, trivial)
2. Preconnect si se agregan CDN/terceros (medio, condicional)
3. `llms.txt` opcional (bajo)

## Verificación

- Re-ejecutar Lighthouse tras cada cambio de UI: debe mantener 100/100/100
- Validación de campo (CrUX) pendiente a 28 días de tráfico real
