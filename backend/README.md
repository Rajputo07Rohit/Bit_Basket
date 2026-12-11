# BitBasket backend

Express + MongoDB API for both apps. The admin and customer apps talk to it through `/api` (Vite proxies that to `http://localhost:4000` in development).

## Setup

1. Copy `.env.example` to `.env` and fill in `MONGODB_URI` and a long random `JWT_SECRET`.
2. Load the starter data: `pnpm seed` (from the repo root). Use `pnpm seed -- --reset` to wipe and reload.
3. Start everything: `pnpm dev` (backend :4000, customer :5173, admin :5174). If 5173 is taken, run `pnpm dev:backend`, `pnpm dev:admin` and `pnpm --filter customer dev --port 5175` separately.

## Signing in

- **Students** (`/login`): mobile number, then a 6-digit code by SMS. The first login creates a blank profile that must be completed before ordering. Older accounts are matched by the phone on their profile. Students stay logged in for **15 days**. The phone is the login, so it can't be edited on the profile.
- **Staff** (`/admin/login`): email and password. A super admin adds staff and sets or resets their password on the admin **Staff** page; staff can change their own with the key button in the top bar. 5 wrong passwords lock the account for 15 minutes. Staff stay logged in for **2 days**. Changing or resetting a password, or disabling the account, logs out their other sessions.
- **Starter data:** `pnpm seed` makes the super admin `ADMIN_EMAIL` with password `ADMIN_PASSWORD` (a random one is printed if that's not set). The other sample staff have no password until you set one.
- **Locked out / first switch to passwords:** `pnpm --filter backend set-password <email>` sets a staff password straight in the database named in `.env`.

SMS codes expire after 5 minutes and allow 5 wrong tries. One number can ask for a new code every 30 seconds, and at most 5 codes an hour (each SMS costs money). While `OTP_DEV_CODE` is set, every code is that value (testing only).

## Login codes by SMS

Codes are sent and checked by 2Factor (2factor.in) when `TWOFACTOR_API_KEY` is set, using the `OTP1` SMS template in that account. Without the key every code is `123456` (testing only). While `OTP_DEV_CODE` is set, no SMS is sent. If an SMS can't be sent, the student sees "Couldn't send the SMS" and can retry straight away.

## Tests

`pnpm test` runs the API tests against `MONGODB_TEST_DB` (wiped and re-seeded on every run — never point it at the real database).

## Product photos

Photos are stored on Cloudinary, not in MongoDB. Set `CLOUDINARY_URL` (Cloudinary dashboard → API environment variable). In the admin product form, **Upload photo** asks the server to sign the upload (`POST /api/product-images/sign`, staff only), then the browser sends the photo straight to Cloudinary into `bitbasket/products`. Photos bigger than 2000 px are scaled down on upload, and the product stores only the URL. The shop asks Cloudinary for a copy at the size shown (`f_auto,q_auto,w_…`), so phones get small AVIF/WebP files.

## Payments

`PAYMENT_MODE=cashfree` takes real UPI/card payments through Cashfree (needs `CASHFREE_APP_ID` and `CASHFREE_SECRET_KEY`); `off` (the default) offers only cash on delivery; `simulated` approves payments without a gateway, for local testing (ignored on Render). The code is in `src/cashfree.ts` and `src/payments.ts`.

All orders of one checkout are paid as one Cashfree order whose id is the `groupId`. An order is marked paid only after the server asks Cashfree and the amount matches: when the student returns to `/payment/:groupId`, when Cashfree calls `POST /api/payments/cashfree/webhook`, and before an unpaid order expires (30 minutes). Cancelling or refunding a paid order refunds it through Cashfree (one refund per order, refund id = order id); refunds Cashfree couldn't take, and payments that land after a cancellation, are handled every 10 minutes.

## What's covered

**Students:** phone + SMS OTP login, profile, placing orders (prices, stock, opening hours, COD limit and minimum order all checked on the server; stock reserved atomically, one order per department), payments, order history and tracking, cancelling before preparation, PDF upload for printing (stored in MongoDB GridFS, deleted after delivery or cancellation).

**Staff:** Staff login (email + password, 2-day token, lockout after 5 wrong tries), role checks on every route (same roles as the admin sidebar; department staff only see their departments, riders only their deliveries), departments, products, stock with history, orders (status flow, cancel → restock/refund, rider assignment, refunds), print jobs, students (COD block), staff, settings, dashboard, reports and the audit log.

