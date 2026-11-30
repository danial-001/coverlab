# ADR 004: Constrained layouts instead of free-form positioning

Date: 2026-12-01 · Status: Accepted

## Context

A design must survive switching between 1.91:1, 1:1, 4:5, and 16:9. With free-form positioning, every element would need a manual position per size, or an automatic guess that breaks.

## Options considered

1. **Free-form canvas (drag anything)** — flexible, but ratio switching cannot preserve intent.
2. **Curated layouts defined as rules** — regions, stacking order, alignment, maximum lines, and minimum readable sizes, adjusted per aspect class (landscape / square / portrait).

## Decision

Option 2. Each layout is a small TypeScript definition. For each aspect class it declares the text region(s), image region (if any), alignment, gaps, and per-role limits. The fit solver works inside those rules.

## Consequences

- Ratio switching is reliable and explainable, and the warnings can name exactly what broke.
- Users cannot nudge elements; the README and UI say layouts are intentionally fixed.
- Adding a layout means writing and testing a definition, not drawing one.
