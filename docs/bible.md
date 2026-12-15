# Project bible: 360 Space (فضاء 360)

> The single source of truth for *what* we're building and *how it should feel*.
> Every Claude Code session reads this first and updates it after every decision.

## Goal
**Name:** Arabic **فضاء 360** (shown on the site; keep it), English **360 Space** (docs and chat). Both are correct.
A booking web app for the 360 Space coworking space (Tanmia 360, Benghazi, Libya), so members can book a desk, seat or meeting room from their phone in under a minute and reception can run the day without paper.
**Who it's for:** members booking from their phones, reception staff checking people in, and admins managing spaces, plans and users.
Scale (from `design.md`): ~120 members, ~40 seats/desks, 2 meeting rooms, ~60 bookings on a busy day.
**What already exists:** booking, subscriptions, QR check-in, the admin area, and Dafa online payment.

## Core
The one thing that must feel great:
**Booking:** pick a day, see what's free, book it, and get a QR code. A booking can never be double-sold (see the booking concurrency notes in CLAUDE.md).
Secondary core: the reception check-in by QR scan.

## References
| Site | Take from it | Avoid |
|---|---|---|
| [cal.com](https://cal.com) (booking page) | The clean **date picker** (month grid) and the clear **list of free time slots** next to it. Use it as the model for `/book`. | Nothing |
| [airbnb.com](https://airbnb.com) | **Cards with big photos** for each space (desk, seat, meeting room): photo first, then the details | The crowded **filter bar** |

## Style
- Arabic, RTL, IBM Plex Sans Arabic. Mirror the references for RTL.
- Palette: calm petrol blue (primary), Tanmia red (brand only: logo, top bar, the space's name), warm sand gold (highlight), warm ivory backgrounds, dark ink-blue text. WCAG AA contrast in light and dark mode.
- Dark mode: a blue-grey "mountain night".
- shadcn/ui (new-york), radius 0.5rem.
- Overall feel (from the references): clean and calm, with plenty of white space. Photos carry the spaces; the controls stay minimal.

## Stack
Next.js 16 (App Router) + one Hono API at `/api/*` · Better Auth · Drizzle + Postgres (Neon) · Tailwind v4 + shadcn/ui · TanStack Query · deployed on Vercel (fra1). Optional online payment through Dafa. Confirmed by the owner; keep it.
(`design.md` describes a DigitalOcean deployment; the real one is Vercel + Neon.)

## Taste
### Love
- cal.com: the clean date picker and the clear free slots.
- airbnb.com: the cards and the photos.
### Hate
- airbnb.com: the crowded filters. Keep filters few, or hide them behind one button.

## Decisions
Newest first. Format: `YYYY-MM-DD: decision (why)`.
- 2026-12-15: Space cards use placeholder photos, all the same size and shape: **4:3** landscape everywhere, until the client sends real photos (core first).
- 2026-12-15: Names: Arabic فضاء 360 on the site (unchanged), English 360 Space in docs and chat. Both are correct; the Arabic only looked reversed in the owner's terminal.
- 2026-12-15: Visual references: cal.com for the booking flow, airbnb.com for the space cards (owner's choice).
- 2026-12-15: The goal, users, core, what exists and the stack were confirmed by the owner.
- 2026-12-15: Set up the bible, the "How we work" rules and 5 project skills (rewrite, prototypes, match-reference, tweak-panel, lessons).
- (from the repo) Ships to Vercel + Neon, not DigitalOcean.
- (from the repo) Face recognition check-in is deferred; reception checks people in by QR code / by hand.
- (from the repo) Dafa online payment is optional; without a key, members pay at reception.

## Open questions
- [ ] Ask the client for real photos of each space (every desk/seat area and both meeting rooms): bright, **4:3 landscape** (or larger, so it can be cropped to 4:3), and shot from a similar angle so the cards match.

## Glossary
Correct web terms for things described loosely. Format: `term: what it means (what the owner called it)`.
- RTL: right-to-left layout, used for Arabic.
- Check-in: marking a member as arrived for today's booking.
- Date picker (calendar grid): the month grid you choose a day from ("day picker").
- Time slots / availability: the list of bookable times left on the chosen day ("free slots").
- Listing card: a clickable card with a photo, title and key facts for one item, like Airbnb's homes ("the cards").
- Filter bar: the row of controls that narrows results by type, price and so on ("filters").

## Test task
On a phone, a member who has never seen the site books a desk for tomorrow and shows the QR code at reception, with no help, in under 60 seconds.
