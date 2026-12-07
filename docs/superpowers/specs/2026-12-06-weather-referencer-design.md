# Weather Referencer — Design

## Intent

Weather Referencer answers one question well: **what can I wear from my own wardrobe over the next five days?** A signed-in user enters a location, sees the forecast, and gets a small set of ranked outfit options built only from clothes they own. Each option explains itself using the weather and the item descriptions.

## Why this shape

Weather and clothing decisions are short, repeated sessions. The app should open fast, require one location choice, and return to the same place on refresh. It should not feel like a catalogue or a dashboard with many destinations.

## Goals

- Resolve a typed place name to coordinates.
- Show five days of weather with temperature, feels-like temperature, humidity, rain chance/amount, wind, condition, and UV.
- Let a user add, edit, and delete wardrobe items with a type, structured descriptors, and a free-text description.
- Factor descriptions into selection through a transparent keyword model.
- Return up to three ranked outfit options per day, with reasons and warnings.
- Let a signed-in user save a small set of places and jump back to them.
- Sign in with Google and scope every wardrobe row to the signed-in user.
- Deploy to Vercel at `weather-referencer.vercel.app`.

## Non-goals

- Saved recommendation history, sharing, or notifications.
- Body-type, activity, or personal comfort profiles.
- Email/password authentication.
- AI-generated recommendations or prose.
- A native mobile app.
- A custom domain unless one is supplied.

## Anti-goals

- Recommending an item the user does not own.
- Hiding the weather basis for a recommendation.
- Requiring a paid weather API key.
- Exposing OAuth secrets or database credentials to the browser.
- A generic dashboard that buries the forecast and outfit answer.

## Approaches considered

1. **Next.js full-stack monolith + Neon + Better Auth + Open-Meteo** — one Vercel deployment, server-side data, typed contracts, no CORS. **Chosen.**
2. Vite SPA + separate Hono API — clearer service split, but two deployments, duplicated auth/CORS handling, and unnecessary operational surface for two pages.
3. Next.js + Supabase Auth/Postgres — capable, but introduces Supabase's auth and RLS model alongside the app's own data model. We only need Postgres.
4. Cloudflare/Freebuff Sites + D1 — conflicts with the explicit Vercel requirement.

Better Auth is the actively developed successor to Auth.js and has first-class Next.js 16 and Drizzle support. Open-Meteo needs no key and provides the daily variables and geocoding required, with CC BY 4.0 attribution.

## Constraints

- Next.js 16 App Router, React 19, TypeScript, Tailwind CSS v4.
- Vercel Hobby team, no custom domain currently attached.
- Neon Postgres provisioned through the Vercel Marketplace; free plan.
- Google OAuth client credentials are supplied by the owner before the final deployment.
- Five days means today plus the following four days.
- Weather data is attributed to Open-Meteo in the footer.

## Product behavior

### Location and forecast

The forecast page owns a location search field. Selecting a place stores its coordinates and display label in the URL. The server then fetches the five-day forecast and computes recommendations for the current user's wardrobe. Results survive refresh and can be bookmarked while signed in.

### Saved locations

A place is saved from the forecast it belongs to. Saved places are scoped to the signed-in account, capped at twelve, and identified by coordinates rounded to four decimals, so saving the same search twice does not create a second row. The account menu lists the five most recent as links, and Settings carries the full list with a remove action. Nothing about the forecast or the recommendations is stored, only the place.

### Wardrobe

Each item has a name, type, category, descriptor tags, and description. Types map to top, bottom, outerwear, footwear, accessory, or full-body categories. Descriptors are preset chips plus custom tags. Descriptions are searched for known material and weather words; those words adjust warmth, rain resistance, wind resistance, and breathability. The UI shows derived tags so the interpretation is visible.

### Recommendations

The engine is deterministic. It derives attributes from type + descriptors + description, builds candidate outfits from the user's items, scores them against apparent temperature, humidity, rain, wind, snow, and UV, and returns up to three diverse results: best match, lighter option, and warmer option. It never invents an item. Missing categories and missing rain/wind gear become warnings.

## Visual direction

Warm paper and deep ink with sky blue, amber sun, and muted teal rain accents. System typography, tight display tracking, tabular weather numbers, a translucent sticky header, and one atmospheric gradient. Motion is short and interruptible; reduced-motion users get cross-fades rather than transforms. The layout is responsive from 360px upward.

## Open decisions left to the builder

- Exact component boundaries and styling primitives.
- Keyword weights and scoring constants.
- Skeleton/error copy.
- Whether the unit toggle defaults from locale or remains explicit Celsius.
