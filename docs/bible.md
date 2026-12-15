# Project bible: فضاء 360 (Fadaa 360)

> The single source of truth for *what* we're building and *how it should feel*.
> Every Claude Code session reads this first and updates it after every decision.
> Items marked **(draft)** were inferred from the repo and still need the owner's confirmation.

## Goal
**(draft)** A booking web app for the Fadaa 360 coworking space (Tanmia 360, Benghazi, Libya), so members can book a desk, seat or meeting room from their phone in under a minute and reception can run the day without paper.
Scale (from `design.md`): ~120 members, ~40 seats/desks, 2 meeting rooms, ~60 bookings on a busy day.

## Core
The one thing that must feel great:
**(draft)** Booking: pick a day, see what's free, book it, and get a QR code. A booking can never be double-sold (see the booking concurrency notes in CLAUDE.md).
Secondary core: the reception check-in by QR scan.

## References
Sites or screenshots that are the visual target (link, plus what to take from each):
- _TBD: ask the owner for 1–3._

## Style
**(draft, from `app/globals.css`)**
- Arabic, RTL, IBM Plex Sans Arabic.
- Palette: calm petrol blue (primary), Tanmia red (brand only: logo, top bar, the space's name), warm sand gold (highlight), warm ivory backgrounds, dark ink-blue text. WCAG AA contrast in light and dark mode.
- Dark mode: a blue-grey "mountain night".
- shadcn/ui (new-york), radius 0.5rem.

## Stack
Next.js 16 (App Router) + one Hono API at `/api/*` · Better Auth · Drizzle + Postgres (Neon) · Tailwind v4 + shadcn/ui · TanStack Query · deployed on Vercel (fra1). Optional online payment through Dafa.
(`design.md` describes a DigitalOcean deployment; the real one is Vercel + Neon.)

## Taste
### Love
- _(empty: add when the owner reacts)_
### Hate
- _(empty)_

## Decisions
Newest first. Format: `YYYY-MM-DD: decision (why)`.
- 2026-12-15: Set up the bible, the "How we work" rules and 5 project skills (rewrite, prototypes, match-reference, tweak-panel, lessons).
- (from the repo) Ships to Vercel + Neon, not DigitalOcean.
- (from the repo) Face recognition check-in is deferred; reception checks people in by QR code / by hand.
- (from the repo) Dafa online payment is optional; without a key, members pay at reception.

## Glossary
Correct web terms for things described loosely. Format: `term: what it means (what the owner called it)`.
- RTL: right-to-left layout, used for Arabic.
- Check-in: marking a member as arrived for today's booking.

## Test task
A short real task for judging whether a change is "useful":
**(draft)** On a phone, a member who has never seen the site books a desk for tomorrow and shows the QR code at reception, with no help, in under 60 seconds.
