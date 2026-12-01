# ADR 009: One content record, per-size presentation overrides, and a layout revision

Date: 2026-12-01 · Status: Accepted · Extends ADR 004

## Context

v1.2 adds composition controls: spacing, vertical position, text alignment, line height, heading letter spacing, and image crop. Users also want to adjust one size, such as centring the text in 4:5, without touching the others. At the same time:

- the default portrait composition left an empty area above the title;
- designs saved by v1.1 must keep rendering exactly as before.

## Options considered

1. **Separate designs per size.** Simple to render, but content drifts apart. That defeats the "one content record" promise.
2. **Per-size copies of every setting.** Very flexible, but hard to understand and to reset.
3. **Design-level composition plus a small per-size override record.** Each override covers only presentation (`density`, `vAlign`, `align`, focal point, image zoom). Content is never overridden.

## Decision

Option 3.

- `Design.composition` holds the design-wide values. `Design.overrides[sizeId]` holds only the keys that differ for that size. `compositionFor(design, size)` merges the two, and every output (preview, thumbnails, exports, share links, image API) goes through it.
- The inspector's Composition section has a scope switch: **All sizes** or **Only 4:5**. Overridden values show a badge, and **Reset 4:5 overrides** removes them.
- `layoutRevision`:
  - Revision 1 is the v1.1 behaviour. Every stored design without the field gets it on load, so old designs render byte-for-byte as before.
  - Revision 2 is used for new designs and presets. It centres the portrait Headline, Big number and Project card instead of pushing them to the bottom, and enables the optional Project card screenshot.
- `schemaVersion: 2` marks records written by v1.2. `normalizeDesign` fills in every new field with defaults that reproduce v1.1 output (balanced density, auto alignment, normal leading, no tracking, no decor, fill crop at 1×).

## Consequences

- `compat.test.ts` renders 80 fixtures from the v1.1 engine (10 layouts × 4 sizes × with and without image/logo/accent) and requires byte-identical SVG after migration.
- Share links are version 2: they carry composition, overrides, decor and revision, and leave defaults out to keep links short. Version 1 links still open, with revision 1.
- Overrides are deliberately limited to presentation. Per-size line breaks would make content differ by size. Instead, manual line breaks in the shared text apply everywhere, and the solver re-fits them per size.
