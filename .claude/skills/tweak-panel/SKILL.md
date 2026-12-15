---
name: tweak-panel
description: Add, or extend, a hidden dev-only panel (toggled with Shift+D) that edits the site's CSS variables live (colors, spacing, font sizes, animation timings) and has a button that copies the final values so they can be saved into the code. Use when the owner wants to fine-tune the look by hand, asks for sliders or a tweak panel, or calls /tweak-panel.
---

# tweak-panel

## What to build

`components/dev/tweak-panel.tsx` (a client component), mounted in `app/layout.tsx` **only in development**:

```tsx
{process.env.NODE_ENV === "development" && <TweakPanel />}
```

Behavior:
- **Shift+D** toggles it. Ignore the shortcut while the focus is in an input or textarea. It's hidden by default.
- It docks to the screen's start side (left in RTL, so it doesn't cover the main content), scrolls, and has a close button.
- It reads the variables from `getComputedStyle(document.documentElement)` and writes them with `document.documentElement.style.setProperty(name, value)`. Changes show at once with no reload.
- Controls by type:
  - colors (`--primary`, `--brand`, …): a text field holding the `oklch(...)` value, plus a color swatch preview
  - lengths (`--radius`, `--space-*`, `--text-*`): a slider plus a number field, with the unit kept
  - timings (`--duration-*`, `--ease-*`): a slider in ms, and a text field for easing
- Group the controls by prefix (Colors / Spacing / Type / Motion), with a search filter.
- Light and dark mode: edit the active theme's values, and show which theme you're editing.
- **"Copy values"** copies a ready-to-paste CSS block holding only the changed variables (`:root { … }` or `.dark { … }`). **"Reset"** clears the overrides.
- It saves overrides in `localStorage` so they survive a reload, with a "clear saved" button.

## Steps
1. Make sure the variables exist. `app/globals.css` already has the colors and `--radius`. If spacing, font-size or motion tokens are missing, add them (`--space-*`, `--text-*`, `--duration-*`, `--ease-*`), map them in `@theme inline`, and switch the components that should be tweakable over to them. List what you changed.
2. Build the panel as above, with no new dependencies.
3. Check it: in `npm run dev`, Shift+D opens it, changing `--primary` recolors buttons at once, and "Copy values" puts valid CSS on the clipboard. Check that a production build doesn't include it (`npm run build`, then grep `.next` for the component's name, or rely on the `NODE_ENV` guard).
4. Commit. Tell the owner: press Shift+D, tweak, click "Copy values", and paste the result into the chat. Claude then saves the values into `app/globals.css` and notes the decision in the bible.
