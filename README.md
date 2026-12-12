# BookShare Kanpur

A web app where people in Kanpur rent books from each other for a fraction of the cover price.
Working name; it lives in `src/i18n/dictionaries/*.json` and is easy to change.

## Run it on your computer

```bash
npm install
npm run dev        # then open http://localhost:3000
```

## Database (Supabase)

- Setting up the real project: see [docs/setup-supabase.md](docs/setup-supabase.md).
- For local work, a practice copy runs on your computer with Docker:
  `npx supabase start`, then copy the values it prints into `.env.local` (see `.env.example`).
- Database changes live in `supabase/migrations/`.

## Tests

Browser tests need the practice database running (`npx supabase start`).


```bash
npm test           # quick checks: pricing math, translations, language choice
npm run test:e2e   # a robot browser clicks through the site on a phone and a laptop
```

## Where things are

| What | Where |
| --- | --- |
| All English text | `src/i18n/dictionaries/en.json` |
| All Hindi text | `src/i18n/dictionaries/hi.json` |
| Pricing rules (10/15/20/25% of MRP, 70/30 split) | `src/lib/pricing.ts` |
| Home page | `src/app/[lang]/page.tsx` |
| Language redirect, keeping people logged in | `src/proxy.ts` |
| Login, sign-up, profile actions | `src/app/actions/auth.ts` |
| Login and profile pages | `src/app/[lang]/login`, `signup`, `profile`, ... |
| Kanpur areas list | `src/lib/areas.ts` |
| Light and dark colours | `src/app/globals.css` |

Every page lives under `/en/...` or `/hi/...`. The site remembers the visitor's choice.
