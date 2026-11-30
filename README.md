# Bit_Basket

Campus delivery for BIT Mesra: print jobs, stationery, hostel essentials and food, delivered to your hostel room.

| Part | Folder | What it is |
| --- | --- | --- |
| Shop | `apps/customer` | Students browse, order, upload PDFs to print, pay and track orders |
| Admin | `apps/admin` | Staff manage orders, products, stock, print jobs, delivery, reports |
| Backend | `backend` | Express + MongoDB API, emailed login codes (Brevo SMTP) |
| Shared | `packages/` | Types, API client and UI components used by both apps |

Everyone logs in at `/login` with their email and a 6-digit code. Staff (added on the admin Staff page) land in `/admin`, everyone else in the shop.

## Run locally

```bash
pnpm install
cp backend/.env.example backend/.env   # fill in MongoDB, JWT secret, SMTP
pnpm seed                              # starter data
pnpm dev:backend                       # API on :4000
pnpm dev:admin                         # admin on :5174 (under /admin)
pnpm --filter customer dev --port 5175 # shop on :5175; /admin works here too
```

Tests: `pnpm test` (uses `MONGODB_TEST_DB`).

## Deploy

One Netlify site for both apps, backend on Render. Step by step: [DEPLOY.md](DEPLOY.md). Backend details: [backend/README.md](backend/README.md).
