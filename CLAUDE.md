# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

@AGENTS.md

## Project

فضاء 360 (Fadaa 360): a booking app for a coworking space in Benghazi, Libya. Members book desks, seats and meeting rooms. Reception staff check them in by QR code. Admins manage spaces, plans and users. The whole UI is Arabic and RTL (`<html lang="ar" dir="rtl">`), and most code comments and all user-facing strings are in Arabic. `design.md` is the technical design doc, tied to the PRD's FR-xx and R-x numbers. It describes a DigitalOcean deployment, but the app actually ships to **Vercel (fra1) with Neon Postgres**.

## Commands

```bash
npm run dev            # Next dev server (it also re-adds the block in AGENTS.md)
npm run build          # on Vercel, first runs pending drizzle migrations (scripts/migrate-on-vercel.mjs); locally that step does nothing
npx tsc --noEmit       # type check (no linter is set up)
npm test               # unit tests (node:test + tsx, tests/*.test.ts); no database needed

npm run db:generate    # make a SQL migration in drizzle/ after editing db/schema.ts
npm run db:migrate     # apply migrations (local: run it by hand)
npm run db:seed        # seed spaces and plans
npm run user:create    # create the first admin
npm run staff:seed     # create reception/admin accounts (they sign in with a username)

npm run test:last-seat # concurrency test: needs `npm run dev` running; args: -- <baseUrl> <requests> <capacity>
npm run test:hardening # duplicate-booking + rate-limit integration test: needs `npm run dev` and a dev DB (never production)
```

Environment: copy `.env.example` to `.env` (`DATABASE_URL`, `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, and optionally `DAFA_API_KEY` / `DAFA_API_BASE_URL` for online payment). Migrations prefer `DATABASE_URL_UNPOOLED` when it is set, because Neon migrations need a direct connection.

## Architecture

- **One Hono app serves the whole API.** `app/api/[[...route]]/route.ts` forwards every request to `server/api.ts` (`basePath("/api")`, Node runtime). Add new endpoints there, not as Next route handlers. Better Auth is mounted inside it at `/api/auth/*` (`server/better-auth.ts`).
- **Errors have one shape.** Route code throws `HttpError(status, CODE, arabicMessage, extra)` from `server/errors.ts`. `api.onError` turns it into `{ error, message, ...extra, requestId }`. A DB connection failure becomes a 503 `SERVICE_UNAVAILABLE`, and anything else a 500. Request bodies go through `parseBody(c, zodSchema)`; the schemas are in `server/validation.ts`, and a failure returns 400 `VALIDATION_ERROR` with `fieldErrors`. On the client, `lib/api-client.ts` `apiFetch` throws `ApiError` carrying the same body. `lib/staff-session.ts` `staffFetch` also sends the user to `/login` on a 401. Keep `ApiErrorBody` in step when you add `extra` fields.
- **Auth and roles.** Roles are `member | reception | admin`, stored in `user.role` (`input: false`, so nobody can choose a role at sign-up). `requireRole(...roles)` (`server/auth.ts`) reads the role fresh from the DB on every request, so revoking a role takes effect at once, and it sets `Cache-Control: no-store`. With no roles listed, any signed-in user passes. Server components use `lib/server-session.ts` (`currentViewer` / `requireViewer`). The `admin/` and `reception/` layouts check the role and render `<Forbidden>`. Post-login redirects must go through `safeNext()` in `lib/roles.ts`, which blocks open redirects.
- **Booking concurrency** is the core invariant. `POST /api/bookings` runs in a single transaction: it locks the space row with `SELECT … FOR UPDATE`, then counts that day's bookings against `capacity`. A booking past capacity returns 409. `test:last-seat` checks this behavior, so don't break the lock-then-count order. A user may hold only one confirmed booking per space per day (409 `DUPLICATE_BOOKING`): it is checked after the lock and backed by the partial unique index `bookings_user_space_date_confirmed_unique`.
- **Rate limits live in Postgres**, so they hold across Vercel instances. Better Auth (`/api/auth/*`) uses the `rate_limit` table; sensitive API routes use the `rateLimit(name)` middleware from `server/rate-limit.ts` (table `api_rate_limits`, rules in `API_RATE_LIMITS`), placed after `requireRole()`. `DAFA_MOCK` works only under `next dev` outside Vercel (`isMockAllowed()`).
- **Dates use Libya time.** "Today" is always `todayInLibya()` (`lib/dates.ts`, `Africa/Tripoli`), and opening hours and time slots are in `lib/hours.ts`. Don't use the server's local date or UTC dates for booking logic.
- **Data**: Drizzle with node-postgres. `db/index.ts` keeps a single pool, reused across dev hot reloads, with `attachDatabasePool` for Vercel. Schema: `db/schema.ts`. Migrations: `drizzle/` (generated, committed, numbered).
- **UI**: Tailwind v4 and shadcn/ui (new-york, `components/ui`, `@/*` aliases), plus TanStack Query (`components/query-provider.tsx`) and next-themes for dark mode. For RTL, use logical spacing classes (`ms-*`, `ps-*`, `start-*`) instead of left/right.
- **Online payment (Dafa)** is optional and only for pending subscriptions. Without `DAFA_API_KEY`, members pay at reception as before. `server/dafa.ts` is the HTTP client: it sends `X-API-Key`, takes the environment from the key prefix, and refuses a `dafa_test_` key when `VERCEL_ENV=production`. `server/payments.ts` is the only code that marks a payment paid and activates a subscription. It always re-reads `GET /payments/{id}` from Dafa and checks the amount and environment under `FOR UPDATE` locks, and it is idempotent. The webhook (`POST /api/payments/dafa/webhook`) is unsigned, so it is used only as a trigger for that check. Bank cards (`moamalat`) redirect to `payment_page_url` and come back to `/payments/return`; the other providers confirm with an OTP. Client-safe provider metadata lives in `lib/payments.ts`.
