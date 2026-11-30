# BitBasket backend

Express + MongoDB API for both apps. The admin and customer apps talk to it through `/api` (Vite proxies that to `http://localhost:4000` in development).

## Setup

1. Copy `.env.example` to `.env` and fill in `MONGODB_URI` and a long random `JWT_SECRET`.
2. Load the starter data: `pnpm seed` (from the repo root). Use `pnpm seed -- --reset` to wipe and reload.
3. Start everything: `pnpm dev` (backend :4000, customer :5173, admin :5174). If 5173 is taken, run `pnpm dev:backend`, `pnpm dev:admin` and `pnpm --filter customer dev --port 5175` separately.

## Signing in

Everyone uses the same login page (`/login`) with just their email and a 6-digit code sent to it; there are no passwords.

- **Staff:** a super admin adds the person's email (any email they can open) on the admin **Staff** page. That email can then log in and lands in the admin app. Disabling the account on the Staff page logs them out immediately.
- **Students:** any `@bitmesra.ac.in` email; the first login creates their profile.
- **Starter data:** the super admin is `ADMIN_EMAIL` from `.env` (or `admin@bitbasket.in` without it). The other sample staff have made-up `@bitbasket.in` emails, so change them to real ones on the Staff page.

Codes expire after 5 minutes, allow 5 wrong tries, and one email can request a new code every 30 seconds. While `OTP_DEV_CODE` is set, every code is that value (testing only).

## Tests

`pnpm test` runs the API tests against `MONGODB_TEST_DB` (wiped and re-seeded on every run — never point it at the real database).

## Students

Students sign in with their `@bitmesra.ac.in` email and a 6-digit code (same `OTP_DEV_CODE` rule as staff, max one code per 30 s). A first login creates a blank profile that must be completed before ordering.

## Login codes by email

Codes are emailed through Brevo's HTTPS API when `BREVO_API_KEY` is set (needed on Render's free plan, which blocks SMTP ports), otherwise over SMTP when `SMTP_HOST` is set (see the examples in `.env.example`). Remove `OTP_DEV_CODE` so every login gets a random code. On startup the server checks the SMTP login and prints whether email is working. If an email can't be sent, the student sees "Couldn't send the email" and can retry straight away.

## Payments

There is no real payment gateway yet. `PAYMENT_MODE=simulated` approves UPI/card payments after a short pause; `PAYMENT_MODE=off` hides UPI/card so only cash on delivery is offered. Unpaid online orders are cancelled after 30 minutes and their stock released. Connecting Razorpay (or similar) means replacing `confirmPayment` in `src/orders.ts` with the gateway's verified callback.

## What's covered

**Students:** OTP login, profile, placing orders (prices, stock, opening hours, COD limit and minimum order all checked on the server; stock reserved atomically, one order per department), payments, order history and tracking, cancelling before preparation, PDF upload for printing (stored in MongoDB GridFS, deleted after delivery or cancellation).

**Staff:** Staff login (email + emailed code, 12 h token), role checks on every route (same roles as the admin sidebar; department staff only see their departments, riders only their deliveries), departments, products, stock with history, orders (status flow, cancel → restock/refund, rider assignment, refunds), print jobs, students (COD block), staff, settings, dashboard, reports and the audit log.

Not yet: a real payment gateway, refunds through a gateway.
