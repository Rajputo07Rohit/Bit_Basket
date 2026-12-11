# Bit_Basket

Campus delivery for BIT Mesra: print jobs, stationery, hostel essentials and food, delivered to your hostel room.

| Part | Folder | What it is |
| --- | --- | --- |
| Shop | `apps/customer` | Students browse, order, upload PDFs to print, pay and track orders |
| Admin | `apps/admin` | Staff manage orders, products, stock, print jobs, delivery, reports |
| Backend | `backend` | Express + MongoDB API, SMS login codes (Fast2SMS) |
| Shared | `packages/` | Types, API client and UI components used by both apps |

Students log in at `/login` with their mobile number and a 6-digit SMS code. Staff log in at `/admin/login` with email and password (a super admin sets these on the Staff page).

## Run locally

```bash
pnpm install
cp backend/.env.example backend/.env   # fill in MongoDB, JWT secret, Fast2SMS key
pnpm seed                              # starter data
pnpm dev:backend                       # API on :4000
pnpm dev:admin                         # admin on :5174 (under /admin)
pnpm --filter customer dev --port 5175 # shop on :5175; /admin works here too
```

Tests: `pnpm test` (uses `MONGODB_TEST_DB`).

## Deploy

One Netlify site for both apps, backend on Render. Step by step: [DEPLOY.md](DEPLOY.md). Backend details: [backend/README.md](backend/README.md).
