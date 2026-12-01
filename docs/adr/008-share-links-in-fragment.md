# ADR 008: Share links carry the design in the URL fragment

Date: 2026-12-01 · Status: Accepted

## Context

Users want to send a design to someone else. CoverLab has no accounts or database, and keeping designs on the device is part of the product (ADR 001).

## Options considered

1. **Store designs on a server and share an id.** Needs a database, retention rules and abuse handling, and breaks "nothing leaves your browser".
2. **Put the design in the query string.** The query string is sent to the server and ends up in logs.
3. **Put the design in the fragment (`#d=…`).** Browsers never send the fragment to the server.

## Decision

Option 3.

- Payload: `{ v: 1, d: { name, layout, size, theme, fonts, accent, type scale, non-empty text fields } }` → JSON → deflate (fflate, level 9) → base64url. A typical design is about 470 characters.
- Opening a link creates a **copy** in the receiver's browser, clears the fragment, and shows a notice. Ids, pictures, logos and custom fonts are never taken from a link.
- Decoding is defensive: payloads over 12,000 characters, inflated data over 64 KB (so a small payload cannot expand without limit), the wrong version, bad JSON, and bad base64 each give a specific message. Everything goes through `normalizeDesign`.
- The image API (ADR 007) accepts the same payload as `?d=`. There it is in the query string by necessity, and the Share panel says what it contains.

## Consequences

- No server storage and nothing to delete later. The link *is* the design, so anyone with the link can read its text.
- Pictures, logos and custom fonts do not travel. The Share panel names what will be left out.
- The format is versioned (`v`), so later versions can still read old links.
