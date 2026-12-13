# CampusNest

A simple campus marketplace: students sell (or rent, lend and swap) books, calculators, laptops and hostel essentials to each other.

## Features

- **Accounts**: register with a college email (`@iiitsonepat.ac.in`) and a unique enrollment number, verify the email, sign in, and reset a forgotten password.
- **Listings**: post an item with a price, condition and optional photo; browse with search, category, type, price and condition filters; edit, mark as sold, or delete your own listings.
- **Messaging**: buyers message the seller about a listing. New messages and the unread badge update live.
- **Contact privacy**: a seller's email and WhatsApp stay private unless they choose to share them in their profile.
- **Admin**: users with `users.is_admin = TRUE` can view and delete users and listings at `/admin`.

## Architecture

```
React + Vite (frontend/)  ->  Express API + Socket.IO (backend/)  ->  PostgreSQL
                                   |
                                   +->  Cloudinary (listing photos)
                                   +->  SMTP (verification and reset emails)
```

| Folder | What it is |
| --- | --- |
| `frontend/` | React 18, Vite, React Router, Zustand, Axios, Socket.IO client. Styling is inline styles plus `src/index.css`. |
| `backend/` | Express, Socket.IO and parameterized SQL through `pg`. The schema lives in `src/db/init.js` (baseline) and `migrations/` (later changes). |

## Local setup

Requirements: Node.js 20.19+ (22 recommended) and PostgreSQL.

```bash
createdb campusnest

cd backend
npm install
cp .env.example .env      # set DATABASE_URL at minimum
npm run dev               # http://localhost:8000 (applies migrations on start)
npm test

cd ../frontend
npm install
npm run dev               # http://localhost:5173
npm test
npm run build
```

Without email settings (Brevo or SMTP), development prints the verification and password-reset links to the backend console instead of emailing them, so you can register locally.

To make yourself an admin: `UPDATE users SET is_admin = TRUE WHERE email = 'you@iiitsonepat.ac.in';`

## Environment variables

### `backend/.env`

| Variable | Required | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | yes | PostgreSQL connection string. For Neon, include `?sslmode=verify-full`. |
| `SECRET_KEY` | production | Signs login tokens. At least 32 random bytes in production. Generate: `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"` |
| `NODE_ENV` | production | Set to `production` on the deployed API. |
| `CLIENT_URL` | production | Frontend origin(s) allowed by CORS, comma-separated. |
| `APP_URL` | production | Public frontend URL used in email links. |
| `BREVO_API_KEY`, `EMAIL_FROM` | production (one of these or SMTP) | Email over Brevo's HTTPS API. Use this on Render's free plan, which blocks outbound SMTP. `EMAIL_FROM` (e.g. `CampusNest <you@gmail.com>`) must be a verified sender in Brevo. Takes precedence over SMTP. |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM` | production (or Brevo) | Email over SMTP, for hosts that allow it (Render paid plans, local). Registration fails with a clear error if email cannot be sent. |
| `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | for photos | Listing photo uploads. Listings without a photo work without them. |
| `TRUST_PROXY_HOPS` | no | Number of reverse proxies in front of the API, so rate limits count each visitor separately. Defaults to `1` in production (right for Render) and `0` elsewhere. `TRUSTED_PROXY_CIDRS` can list proxy ranges instead. |
| `PORT` | no | API port (default `8000`; Render sets it). |
| `ALGORITHM`, `ACCESS_TOKEN_EXPIRE_MINUTES` | no | Token signing algorithm (HS256/384/512) and lifetime (default 60 minutes in production, 7 days otherwise). |

### `frontend/.env`

| Variable | Purpose |
| --- | --- |
| `VITE_API_URL` | Public backend URL (default `http://127.0.0.1:8000`). Read at build time. |

## Deployment

| Part | Platform | Settings |
| --- | --- | --- |
| Database | Neon PostgreSQL | Copy the connection string into the backend's `DATABASE_URL`. |
| Backend | Render web service | Root directory `backend`, build `npm ci`, start `npm start`, health check path `/health`, environment `NODE_VERSION=22`, `NODE_ENV=production` plus the variables above. |
| Frontend | Vercel | Root directory `frontend`, framework Vite, `VITE_API_URL` set to the backend URL. `vercel.json` sends every route to the single-page app. |

Notes:

- The API applies pending database migrations every time it starts, so a fresh database or an older one is brought up to date by a normal deploy. `npm run migrate` does the same without starting the server.
- `VITE_API_URL` is baked in at build time: redeploy the frontend after changing it. Set the backend's `CLIENT_URL` and `APP_URL` to the frontend's URL.
- Render's free plan sleeps after inactivity; the frontend shows a "waking up the server" notice while the first request waits.
- Render's free plan also blocks outbound SMTP (ports 25, 465, 587), so sign-up cannot send its verification email over SMTP there. Set `BREVO_API_KEY` and `EMAIL_FROM` instead. The startup log line `[email] Delivery: …` shows which method is in use.
- After the first deploy you can confirm per-visitor rate limiting works by checking that different visitors are not throttled together; if they are, adjust `TRUST_PROXY_HOPS`.
