---
name: rewrite
description: Rewrite a long, messy or emotional request from the owner the way a senior web developer would write it, keeping every detail, show it, wait for an OK, then carry it out. Use when the owner sends a long, rambling, frustrated or multi-part message, or calls /rewrite.
---

# rewrite

A long or angry message is information, not noise. Turn it into a precise brief without losing anything.

## Steps

1. Read `docs/bible.md` (goal, core, references, taste, glossary) so the rewrite uses the project's words.
2. Pull out **every** detail of the message: each request, complaint, example, feeling ("this feels slow" becomes a perceived-performance issue) and constraint. Leave nothing out, even what looks minor or repeated.
3. Write the brief in this shape:

   ```
   ## What you asked for (rewritten)
   **Goal:** one sentence, phrased as "like X, but Y" when it's about something visual.
   **Must have:**
   - … (each concrete item, using the correct web terms)
   **Problems with what exists now:**
   - … (what's wrong → what it should be)
   **Constraints / taste:** …
   **Out of scope:** … (only what the owner excluded)
   **Open questions:** … (only what can't be guessed; at most 3)
   **Plan:** 3–6 numbered steps, core first.
   ```

4. Under the brief, list any new web terms you used ("you said X → the term is Y") and add them to the bible's glossary.
5. Show the brief and **stop**. Ask: "Is this right? OK to run it?" Don't change any code before the owner says OK.
6. Once they approve, run the plan by the "How we work" rules in CLAUDE.md: core first, small steps, a commit after each working step. Save any love/hate reactions from the message under Taste in the bible.

## Rules
- Never soften or drop a complaint. If the owner was angry about something, it goes in as a high-priority item.
- Keep the owner's own examples and references word for word.
- If the message mixes several features, number them and suggest an order (core first).
