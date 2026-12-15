---
name: prototypes
description: Build 3–5 rough, clearly different versions of a page or feature so the owner can compare them in the browser and pick one. Use when the owner asks for options, variations or prototypes, can't decide on a direction, or calls /prototypes.
---

# prototypes

Quick, rough and clearly different. The point is to choose a direction, not to ship.

## Steps

1. Read `docs/bible.md` (core, references, style, taste). Restate the target in one line: "like X, but Y".
2. Plan 3–5 versions that differ in **approach** (layout, interaction model, information density), not only in color. Give each one a short name and a one-line idea, and show the list before building.
3. Pick where they live:
   - **Default: routes in the same app**, at `app/proto/<feature>/<name>/page.tsx`, with an index at `app/proto/<feature>/page.tsx` that links to every version. All of them run under one `npm run dev`, so the owner can switch tabs to compare. Add `notFound()` when `process.env.NODE_ENV === "production"` so they never ship.
   - **Git branches** (`proto/<feature>-<name>`, made with `git worktree add`) only when a version changes shared code (schema, API, layout) that the others can't share.
4. Build them **in parallel with subagents** when they're independent (each owns its own folder or worktree). Run a few at a time. Give each subagent the bible's style and taste, the version's one-line idea, its folder, and the rule "rough is fine, Arabic RTL, use the CSS variables in `app/globals.css`, mock data, no database changes".
5. Check that each version renders (`npm run dev`, open the route). Fix any that are broken.
6. Show the owner the index URL, then a table: name · idea · strength · weakness. Ask them to pick one (or mix: "A's layout with C's cards").
7. Write the choice and why under Decisions in the bible, and any reactions under Taste. Build the chosen version properly in the real route. Delete the other prototypes (folders, branches, worktrees) unless the owner wants to keep them.

## Rules
- Versions must look different at a glance. If two are similar, replace one.
- Use mock data, with no migrations or API changes, unless the prototype is about the API.
- Use real Arabic text, not lorem ipsum.
