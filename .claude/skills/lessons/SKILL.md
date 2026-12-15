---
name: lessons
description: Turn a correction from the owner into a short lasting rule under "Lessons" in CLAUDE.md, and say what was saved. Use every time the owner corrects Claude (says it's wrong, not what they meant, "don't do X", "I told you…"), or calls /lessons.
---

# lessons

Every correction becomes a rule, so the same mistake doesn't happen in a later session.

## Steps
1. If the correction is about a result, first write the miss: **"You wanted … / I built …"**.
2. Find the general rule behind it, not just this one case. Ask: what would have stopped this mistake?
   - Bad: "the button on /book should be blue"
   - Good: "Main actions always use `--primary`; never put brand red on a button."
3. Read the `## Lessons` section in `CLAUDE.md`:
   - If a lesson already covers it, sharpen that one instead of adding a duplicate.
   - Otherwise add a bullet at the top (newest first): `- YYYY-MM-DD: <rule in one line>. (Why: <the correction in a few words>)`. Remove the `_(none yet)_` placeholder.
4. If the correction is a matter of taste (love or hate), also add it under Taste in `docs/bible.md`. If it changed a decision, add it under Decisions.
5. Tell the owner in one line: **"Saved lesson: …"** and say which file(s) you changed. Then fix the actual problem.

## Rules
- One line per lesson, in plain words, that can be acted on.
- Don't save one-off facts that only matter in this conversation.
- If the list grows past ~25, merge the similar lessons and tell the owner.
