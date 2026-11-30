# ADR 001: Client-only app with React, Vite, and Zustand

Date: 2026-12-01 · Status: Accepted

## Context

CoverLab edits one design at a time and produces files. Nothing needs to be shared between users or devices in v1, and the product promise includes "nothing leaves your device".

## Options considered

1. **Next.js with a database** — enables accounts and sync later, but adds hosting, auth, and privacy obligations that v1 does not need.
2. **React + Vite static SPA, IndexedDB storage** — simple, free to host, works offline, private by default.

## Decision

Option 2. React + TypeScript + Vite, Zustand for editor state (small, no boilerplate, easy to snapshot for undo), `idb` for a typed IndexedDB wrapper, Tailwind CSS + Radix UI for accessible controls.

## Consequences

- Hosting is a static Vercel deployment with no environment variables.
- Designs are tied to one browser profile; clearing site data deletes them. The README states this.
- Cloud sync would be a later, separate decision.
