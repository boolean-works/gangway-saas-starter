# Gangway

**Live:** https://gangway-saas-starter.vercel.app

![Gangway](screenshots/cover.png)

## What it does

Gangway is a SaaS starter: the part of a SaaS product that every founder needs before the first real feature, built and tested. Open the live demo and you're the owner of Fernhollow Labs, a fictional team of four on a paid plan. Invite people, change their roles, add seats, play a failed payment, then use **View as** to see what a member can and can't do.

- **Accounts.** Sign-up, sign-in and sign-out. Passwords are hashed with scrypt, sign-in attempts are rate-limited, and a missing account takes as long to reject as a wrong password. Email confirmation and password resets use single-use links that expire (24 hours and 30 minutes). Only a hash of each link's token is stored, and a reset ends every other session.
- **Organisations and invites.** One person can belong to several teams and switch between them. Invites go by email, expire after 7 days, and only work for the address they were sent to. Re-inviting someone replaces the old link.
- **Roles checked on the server.** Owner, admin and member, from one permission table (`src/lib/permissions.ts`). Every server action re-reads membership before it runs, so hiding a button is never the only guard. Nobody can act on the owner, admins can't remove other admins, and ownership can be handed over.
- **Per-seat Stripe billing.** Checkout for new subscriptions, prorated seat and plan changes, cancel at the end of the period, and the customer portal. Each member and each pending invite takes a seat, and the seat limit is enforced. The app never decides on its own that someone has paid: Stripe's signed webhook is the only thing that changes a plan.
- **Email with a fallback.** Mail goes out through Resend when a key is set. Without one it lands in an outbox page, so every flow works on a laptop.
- **An activity log** of invites, role changes, seat changes and payment events. Owners and admins can read it; members can't.
- **Runs two ways from the same code.** With no database, each visitor gets a private sandbox: their whole workspace, compressed and encrypted (AES-256-GCM) into one cookie. With `DATABASE_URL` set, it runs on Postgres. Both stores pass one contract test suite.

### How billing stays correct

1. The webhook verifies Stripe's signature against the raw request body. A tampered or unsigned body gets a 400.
2. Each event id is applied once. A retried event is acknowledged and skipped, with no duplicate log entry.
3. For subscription events the subscription is re-read from Stripe, so an event that arrives late can't roll the plan back.
4. Every change goes through one function, `applyBillingEvent()`, which ignores events for a subscription the organisation no longer has.
5. With no Stripe keys, a test checkout that says plainly it isn't real feeds the same events through the same function. Buttons on the billing page play a failed payment, a recovery and a cancellation.

## Screens

| | |
|---|---|
| ![Projects and usage](screenshots/desktop-app.png) | ![Team and invites](screenshots/desktop-team.png) |
| ![Billing](screenshots/desktop-billing.png) | ![Test checkout](screenshots/desktop-checkout.png) |
| ![Role table](screenshots/desktop-roles.png) | ![Activity log](screenshots/desktop-activity.png) |
| ![Past-due warning](screenshots/desktop-past-due.png) | ![Viewing as a member](screenshots/desktop-member-view.png) |

Also: [landing page](screenshots/desktop-home-full.png) · [pricing](screenshots/desktop-pricing.png) · [outbox](screenshots/desktop-outbox.png) · [sign-up](screenshots/desktop-signup.png). Mobile: [home](screenshots/mobile-home.png) · [projects](screenshots/mobile-app.png) · [team](screenshots/mobile-team.png) · [billing](screenshots/mobile-billing.png). There's also a [26-second walkthrough](screenshots/walkthrough.mp4).

## Stack

- **Framework:** Next.js 16.5 (App Router, Cache Components, server actions), React 19.3, TypeScript strict
- **UI:** Material UI v9 with a theme of its own (harbour navy, a rust signal colour, warm paper, Figtree), Emotion styles in their own cascade layer, forms that work without JavaScript
- **Data:** Postgres through `pg` with parameterised queries and an idempotent schema, or the encrypted cookie sandbox
- **Billing:** `stripe` 23 (API version 2026-12-16)
- **Email:** Resend HTTP API, or the outbox
- **Validation:** zod 4
- **Tests:** Node's test runner (38 tests: one contract suite run against both stores on a real Postgres, the permission table, the billing state machine, and the webhook with payloads signed the way Stripe signs them) and Playwright (19 tests, desktop and mobile, local and production)

## Architecture

```mermaid
flowchart LR
  B[Browser] -- form posts --> SA[Server actions<br/>zod · rate limits]
  SA --> P{can role do it?<br/>permissions.ts}
  P --> S[(Store)]
  S --- SB[Sandbox<br/>AES-GCM cookie]
  S --- PG[(Postgres)]
  SA -- checkout / portal --> ST[Stripe]
  ST -- signed webhook --> WH[/api/stripe/webhook/]
  WH --> AB[applyBillingEvent]
  TC[Test checkout] --> AB
  AB --> S
  SA --> M[deliver]
  M --- RS[Resend]
  M --- OB[Outbox]
```

- `src/lib/store/types.ts` is the whole storage interface. `sandbox.ts` and `postgres.ts` implement it, and `contract.test.ts` holds both to the same behaviour: single-use tokens, scoped deletes, cascades, ordering.
- `src/lib/session.ts` reads who is signed in and which organisation they're looking at. Membership is read again on every request, not trusted from the cookie.
- `src/lib/actions/` holds every mutation. Each one validates its input, checks the role, writes, logs to the activity log, and returns a message the form can announce.
- `src/lib/stripe.ts` maps Stripe objects to the app's own `Subscription` (including `current_period_end`, which moved to subscription items in recent API versions) and drops incomplete checkouts and prices it doesn't recognise.
- In sandbox mode the cookie holds at most 8 people, 3 organisations and 40 projects. It trims the oldest activity and mail to stay under 3.9 KB. The seeded demo is about 1.6 KB.

## Run

```bash
pnpm install
pnpm dev                                   # http://localhost:3000, sandbox mode
pnpm test:unit                             # sandbox store, rules, Stripe mapping
TEST_DATABASE_URL=postgres://localhost/gangway_test pnpm test:unit   # adds Postgres and the webhook (wipes that database)
pnpm build && pnpm test:e2e                # Playwright against a local production build
BASE_URL=https://gangway-saas-starter.vercel.app pnpm test:e2e
pnpm shots                                 # screenshots, walkthrough, covers
```

To take payments, create two recurring per-seat prices in Stripe, set the variables below, and point a webhook at `/api/stripe/webhook` for `customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted` and `invoice.payment_failed`.

## Environment

| Variable | Needed for | Without it |
|---|---|---|
| `SESSION_SECRET` | Encrypting the sandbox cookie (32+ characters) | Required in production; a fixed development key is used locally |
| `DATABASE_URL` | Postgres store, shared by all users | Each visitor gets a private cookie sandbox |
| `STRIPE_SECRET_KEY` | Checkout, seat changes, portal | Test checkout |
| `STRIPE_WEBHOOK_SECRET` | Verifying the webhook signature | Webhook returns 404 |
| `STRIPE_PRICE_TEAM`, `STRIPE_PRICE_BUSINESS` | Per-seat price ids for the two paid plans | Test checkout |
| `RESEND_API_KEY`, `EMAIL_FROM` | Sending real email | Mail lands in the outbox |
| `APP_URL` | Links in emails | Vercel's production URL, then `http://localhost:3000` |

Stripe billing switches on only when the four Stripe variables **and** `DATABASE_URL` are set, because Stripe's webhooks need a shared database to write to. The live demo runs with `SESSION_SECRET` only.

## Lighthouse

Mobile, measured on the live site:

| Page | Performance | Accessibility | Best practices | SEO |
|---|---|---|---|---|
| `/` | 100 | 100 | 100 | 100 |
| `/pricing` | 100 | 100 | 100 | 100 |
| `/login` | 100 | 100 | 100 | 100 |
| `/signup` | 100 | 100 | 100 | 100 |
| `/app` (signed in) | 98 | 100 | 100 | 60 (`noindex` on purpose) |
| `/app/team` (signed in) | 98 | 100 | 100 | 60 (`noindex` on purpose) |
| `/app/billing` (signed in) | 98 | 100 | 100 | 60 (`noindex` on purpose) |

## Limits, stated plainly

- **The Stripe path is tested, not run live.** The webhook handler is tested against a real Postgres with payloads signed the way Stripe signs them. The calls that go out to Stripe (Checkout, subscription updates, the portal) haven't been run against a Stripe account, because this deployment has no keys.
- **Resend sending is untested** for the same reason. The outbox path is covered by the end-to-end tests.
- **Rate limits live in memory**, so on serverless they apply per instance. Put Upstash or Postgres behind `limited()` for a hard global limit.
- **The sandbox is a demo, not a product mode.** It belongs to one browser, is capped to fit in a cookie, and is gone when the cookie is cleared.
- **Without an email provider in production**, invites and resets can't reach anyone else, and the outbox shows a signed-in user only mail addressed to them.

## Image credits

No photographs are used. People in the demo are shown as initials. The Gangway mark and covers were drawn for this project. Figtree is used under the SIL Open Font License. Material UI icons are Apache 2.0. Fernhollow Labs and its team are fictional, and every address is @example.com.

---

Built by Boolean Works — [booleanworks.com](https://booleanworks.com) — available for projects like this.
