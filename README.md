# Weather Referencer

Five-day weather and outfit recommendations built from the clothes you actually own.

Search a place, review the forecast, and get up to three ranked outfits per day. Every recommendation comes from your wardrobe, explains the weather it is answering, and calls out missing layers instead of inventing pieces.

## Stack

- Next.js 16 App Router, React 19, TypeScript, Tailwind CSS v4
- Better Auth with email/password sign-in and optional Google OAuth
- Drizzle ORM + Neon Postgres
- Open-Meteo forecast and place search, Photon address search

## Features

- Email and password sign-in with an optional Google button; every wardrobe row is scoped to the signed-in user.
- Optional email verification and password reset when Resend is configured.
- Five-day forecast with actual and feels-like temperatures, rain chance and amount, humidity, wind, and UV.
- Location search by city, town, or full street address, with keyboard navigation; the selected place is stored in the URL.
- Saved locations per account: save the place you are viewing, jump back to it from the account menu, and manage the list in settings.
- Wardrobe catalogue with search, category filters, descriptor chips, custom tags, descriptions, edit, and two-step delete.
- Optional colour and formality per item; when they line up, an outfit reason says so.
- Optional photo capture: drop a photo of a garment and the form fills in a draft type, colour, formality, descriptors, and description you can correct before saving.
- Folder import: pick a folder of garment screenshots, check the name, type, colour, formality, tags, and description for each piece against its photo, then add the whole batch at once. Each photo uses one daily photo read.
- Deterministic recommendation engine that derives warmth, rain, wind, and breathability from item type, descriptors, and description keywords.
- Up to three outfit options per day with reasons, warnings, and missing categories.
- Celsius/Fahrenheit toggle, dark mode, reduced-motion support, and a responsive layout down to 360px.

## Local setup

```bash
npm install
cp .env.example .env.local
# Fill in DATABASE_URL, DATABASE_URL_UNPOOLED, BETTER_AUTH_SECRET,
# BETTER_AUTH_URL. Google OAuth credentials are optional.
npm run db:migrate
npm run dev
```

Open <http://localhost:3000>.

Email and password sign-in works without any third-party account, so the app is usable as soon as the database variables are set. Google is optional: its button stays hidden until both Google credentials are present, and is disabled with a visible note on the form if only one is set. Restart the server after adding them, because the provider list is read at startup. Protected routes require a signed-in session either way.

## Environment variables

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | Pooled Neon connection used by the app. |
| `DATABASE_URL_UNPOOLED` | Direct Neon connection used by Drizzle migrations. |
| `BETTER_AUTH_SECRET` | Secret used to sign sessions. Generate with `openssl rand -base64 32`. |
| `BETTER_AUTH_URL` | Canonical app origin: `http://localhost:3000` locally, `https://weather-referencer.vercel.app` in production. Sign-in follows the host serving the page; this origin is used only when a request arrives without a host. |
| `GOOGLE_CLIENT_ID` | Google OAuth web client ID. |
| `GOOGLE_CLIENT_SECRET` | Google OAuth web client secret. |
| `GEMINI_API_KEY` | Google AI Studio key used to read wardrobe photos. Optional: without it the photo picker explains that it is unavailable and the form works exactly as before. |
| `GEMINI_MODEL` | Gemini model id for photo reading. Defaults to `gemini-3.5-flash-lite`, which is on the free tier. |
| `RESEND_API_KEY` | Resend API key for verification and password-reset mail. Optional: without it and `EMAIL_FROM`, both features stay off. |
| `EMAIL_FROM` | Sender address, such as `Weather Referencer <no-reply@example.com>`. Required together with `RESEND_API_KEY`. |

Never commit `.env.local` or paste secrets into client code. On Vercel, set them in **Project → Settings → Environment Variables**.

`GEMINI_API_KEY` is optional. Photo reading uses the Gemini free tier, which costs nothing but is rate limited (Google publishes the exact quota per project in AI Studio) and, outside the EEA, Switzerland and the UK, lets Google use submitted content to improve its products. Photos are sent only to read the garment and are never stored. When the quota runs out the form says so and keeps working.

## Optional: Google OAuth

Create a Google Cloud OAuth **Web application** client with these redirect URIs:

- `http://localhost:3000/api/auth/callback/google`
- `http://127.0.0.1:3000/api/auth/callback/google`
- `https://weather-referencer.vercel.app/api/auth/callback/google`
- `https://weather-referencer-git-main-ryan-reshadis-projects.vercel.app/api/auth/callback/google`

Authorized JavaScript origins:

- `http://localhost:3000`
- `http://127.0.0.1:3000`
- `https://weather-referencer.vercel.app`
- `https://weather-referencer-git-main-ryan-reshadis-projects.vercel.app`

Better Auth derives its base URL from the request host, so sign-in starts and finishes on whichever host serves the page. Google matches redirect URIs exactly, so every supported host needs its own callback registered above; per-deployment preview URLs change on every deployment and cannot be registered. Sessions are host-only cookies, so signing in on one host does not sign you in on another.

## Optional: email verification and password reset

Set `RESEND_API_KEY` and `EMAIL_FROM` together to turn on email verification and password reset. With both set, a new account must open the emailed link before it can sign in, and the "Forgot your password?" link appears on the sign-in form. With either one missing, sign-up opens the account immediately and the reset link stays hidden, so a deploy without a mailer cannot lock anybody out.

The two features switch on together. Adding the variables to a running deployment makes accounts created before that point unverified: their next sign-in with a correct password sends a fresh verification link before the sign-in is refused. Restart the server after adding them, because the switch is read at startup.

## Scripts

```bash
npm run dev          # local development
npm run build        # production build
npm run lint         # ESLint
npm run typecheck    # TypeScript
npm test             # Vitest
npm run db:generate  # generate a migration
npm run db:migrate   # apply migrations
npm run db:studio    # inspect the database
```

## Project notes

- Design and product decisions live in `docs/superpowers/specs/`.
- Backend and frontend implementation plans live in `docs/plans/`.
- Weather data by [Open-Meteo](https://open-meteo.com/), licensed under CC BY 4.0.
- Address search by [Photon](https://photon.komoot.io/), using data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), licensed under ODbL.
