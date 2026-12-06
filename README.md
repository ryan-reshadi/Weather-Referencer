# Weather Referencer

Five-day weather and outfit recommendations built from the clothes you actually own.

## Stack

- Next.js 16 App Router, React 19, TypeScript, Tailwind CSS v4
- Better Auth with Google OAuth
- Drizzle ORM + Neon Postgres
- Open-Meteo forecast and geocoding APIs

## Local setup

```bash
npm install
cp .env.example .env.local
# Fill in DATABASE_URL, BETTER_AUTH_SECRET, and Google OAuth credentials.
npm run db:migrate
npm run dev
```

Open <http://localhost:3000>.

## Scripts

```bash
npm run dev          # local development
npm run build        # production build
npm run lint         # ESLint
npm run typecheck    # TypeScript
npm test             # Vitest
npm run db:generate  # generate a migration
npm run db:migrate   # apply migrations
```

## Google OAuth

Create a Google Cloud OAuth **Web application** client with these redirect URIs:

- `http://localhost:3000/api/auth/callback/google`
- `https://weather-referencer.vercel.app/api/auth/callback/google`

Keep the client ID and secret in `.env.local` or the Vercel dashboard. Never commit them.

## Weather attribution

Weather data by [Open-Meteo](https://open-meteo.com/), licensed under CC BY 4.0.
