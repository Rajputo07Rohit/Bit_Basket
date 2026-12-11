# Deploying BitBasket

One Netlify site serves both apps; the backend runs on Render (Netlify can't run a long-lived Node server).

```
https://your-site.netlify.app/          → shop (students)
https://your-site.netlify.app/admin     → admin app (staff)
https://your-site.netlify.app/api/...   → forwarded by Netlify to the backend on Render
```

Students log in at `/login` with their mobile number and a 6-digit SMS code. Staff log in at `/admin/login` with the email and password a super admin set on the Staff page.

## 1. Put the code on GitHub

Create an empty GitHub repository, then from the project folder:

```bash
git add . && git commit -m "BitBasket"
git remote add origin https://github.com/<you>/bitbasket.git
git push -u origin master
```

`backend/.env` is git-ignored, so your database password and keys stay on your computer.

## 2. Backend on Render

1. https://render.com → **New → Web Service** → connect the GitHub repository.
2. Settings:
   - **Root Directory:** leave empty
   - **Runtime:** Node
   - **Build Command:** `corepack enable && pnpm install --frozen-lockfile`
   - **Start Command:** `pnpm --filter backend start`
   - **Health Check Path:** `/api/health`
3. **Environment** → add the same values as in `backend/.env`:

   | Key | Value |
   | --- | --- |
   | `NODE_VERSION` | `22` |
   | `MONGODB_URI` | your Atlas connection string |
   | `MONGODB_DB` | `bitbasket` |
   | `JWT_SECRET` | a **new** long random string (not the local one) |
   | `CLOUDINARY_URL` | Cloudinary → Dashboard → **API environment variable** (`cloudinary://…`). Product photo uploads |
   | `TWOFACTOR_API_KEY` | 2factor.in → API key. Sends students' login codes |
   | `PAYMENT_MODE` | `cashfree` for online payments, `off` for cash on delivery only |
   | `CASHFREE_APP_ID`, `CASHFREE_SECRET_KEY` | Cashfree → Payment Gateway → Developers → API Keys |
   | `SITE_URL` | `https://getbitbasket.com` (must be whitelisted in Cashfree → Developers → Whitelisting) |

   Don't set `OTP_DEV_CODE` in production. Until `TWOFACTOR_API_KEY` is set, every student's login code is `123456` (testing only: anyone can log in as any student).
4. Deploy. Copy the URL Render gives you, e.g. `https://bitbasket-api.onrender.com`, and check `https://bitbasket-api.onrender.com/api/health` shows `{"ok":true}`.

The free Render plan sleeps after 15 minutes without traffic; the first request after that takes ~30–60 s.

## 3. Website on Netlify

1. https://app.netlify.com → **Add new site → Import an existing project** → pick the GitHub repository.
2. Netlify reads `netlify.toml`, so the build settings fill themselves in (`pnpm build:site`, publish `dist`).
3. **Site configuration → Environment variables** → add `API_ORIGIN` = your Render URL (e.g. `https://bitbasket-api.onrender.com`, no trailing slash).
4. Deploy. Open `https://your-site.netlify.app/login`.

## 4. Check the outside services

- **MongoDB Atlas → Network Access:** `0.0.0.0/0` must be there (Render's IP address changes).
- **2Factor:** keep some SMS balance; each login code is one SMS.
- **Staff passwords:** accounts created before password login have none. Set the super admin's once with `pnpm --filter backend set-password <email>` (with `MONGODB_URI` pointing at the live database), then set everyone else's on the Staff page.

## Local development

```bash
pnpm dev:backend                          # API on :4000
pnpm dev:admin                            # admin on :5174 (served under /admin)
pnpm --filter customer dev --port 5175    # shop on :5175, also shows /admin like Netlify
```

Open http://localhost:5175/login. To test the production build locally: `API_ORIGIN=https://… pnpm build:site` creates `dist/` exactly as Netlify will publish it.
