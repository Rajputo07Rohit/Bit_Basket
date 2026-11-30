# Deploying BIT Basket

One Netlify site serves both apps; the backend runs on Render (Netlify can't run a long-lived Node server).

```
https://your-site.netlify.app/          → shop (students)
https://your-site.netlify.app/admin     → admin app (staff)
https://your-site.netlify.app/api/...   → forwarded by Netlify to the backend on Render
```

Everyone logs in at `/login` with their email and a 6-digit code sent to it. Staff (emails a super admin added on the Staff page) land in `/admin`; students (`@bitmesra.ac.in`) land in the shop.

## 1. Put the code on GitHub

Create an empty GitHub repository, then from the project folder:

```bash
git add . && git commit -m "BIT Basket"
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
   | `BREVO_API_KEY` | Brevo → SMTP & API → **API Keys** → Generate (starts `xkeysib-`). Render's free plan blocks SMTP ports, so use this instead of `SMTP_*` |
   | `MAIL_FROM` | your verified Brevo sender, e.g. `BIT-Basket <you@gmail.com>` |
   | `PAYMENT_MODE` | `simulated` (or `off` for cash only) |

   Don't set `OTP_DEV_CODE` in production.
4. Deploy. Copy the URL Render gives you, e.g. `https://bitbasket-api.onrender.com`, and check `https://bitbasket-api.onrender.com/api/health` shows `{"ok":true}`.

The free Render plan sleeps after 15 minutes without traffic; the first request after that takes ~30–60 s.

## 3. Website on Netlify

1. https://app.netlify.com → **Add new site → Import an existing project** → pick the GitHub repository.
2. Netlify reads `netlify.toml`, so the build settings fill themselves in (`pnpm build:site`, publish `dist`).
3. **Site configuration → Environment variables** → add `API_ORIGIN` = your Render URL (e.g. `https://bitbasket-api.onrender.com`, no trailing slash).
4. Deploy. Open `https://your-site.netlify.app/login`.

## 4. Check the outside services

- **MongoDB Atlas → Network Access:** `0.0.0.0/0` must be there (Render's IP address changes).
- **Brevo → Security → Authorized IPs:** keep blocking **off** for both API and SMTP (Render's IP changes).
- **Brevo sender:** for reliable delivery to `@bitmesra.ac.in`, add your own domain in Brevo and use it in `MAIL_FROM`.

## Local development

```bash
pnpm dev:backend                          # API on :4000
pnpm dev:admin                            # admin on :5174 (served under /admin)
pnpm --filter customer dev --port 5175    # shop on :5175, also shows /admin like Netlify
```

Open http://localhost:5175/login. To test the production build locally: `API_ORIGIN=https://… pnpm build:site` creates `dist/` exactly as Netlify will publish it.
