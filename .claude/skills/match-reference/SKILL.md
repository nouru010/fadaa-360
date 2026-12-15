---
name: match-reference
description: Make a page match a reference screenshot or site. Runs the page, screenshots it with Playwright at desktop and mobile widths, compares it with the reference, lists every difference, fixes them and repeats until they match. Use whenever the owner pastes a screenshot or link as a visual target, says "make it look like this", or calls /match-reference.
---

# match-reference

The reference is the target: copy it exactly unless the owner says otherwise.

## Setup (first time only)
- `npx playwright --version`. If it's missing: `npm i -D playwright` then `npx playwright install chromium`.
- Save references in `docs/references/<page>/` (`desktop.png`, `mobile.png`, or `ref.url` holding the link). Add the reference under References in the bible.
- If the reference is a link, screenshot it too, with the same command and the same widths.

## Loop

1. **Run** the app: `npm run dev` in the background (it may already be running; check first). Note the URL and port.
2. **Screenshot** the page at two widths:
   ```bash
   npx playwright screenshot --full-page --viewport-size=1440,900 http://localhost:3000/<route> docs/references/<page>/ours-desktop.png
   npx playwright screenshot --full-page --viewport-size=390,844  http://localhost:3000/<route> docs/references/<page>/ours-mobile.png
   ```
   For pages behind a login, write a short Playwright script (in the scratchpad, not the repo) that signs in with a dev account first. For dark mode, add `--color-scheme=dark`.
3. **Compare.** Read the reference and our screenshot side by side with the Read tool. List **every** difference in a table: area · reference · ours · fix. Cover layout and order, spacing, sizes, font size and weight, colors, radius, shadows, icons, images, copy and alignment.
4. **Fix** the differences, most visible first. Put values in CSS variables (`app/globals.css`), not inline magic numbers. Keep RTL: use logical properties (`ms-*`, `ps-*`, `start-*`).
5. **Repeat** steps 2–4 until no visible differences are left, or for at most 5 rounds. Then report what's still different and why.
6. **Report:** the final screenshots (paths), the difference table with every row marked fixed or not fixed, and what can't be matched exactly (say so honestly: custom illustrations, licensed fonts, photos), with the closest good option. Then ask: is it useful/fun to use?
7. Commit the working step.

## Notes
- The reference may be left-to-right (English). Mirror it for RTL unless the owner says not to.
- Don't edit the reference images. Keep `ours-*.png` out of git (add them to `.gitignore` if needed) unless the owner asks to keep them.
