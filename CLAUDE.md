# Flag Check — Claude Code notes

## How to answer the owner

Always in Bulgarian, and briefly.

## Stack

- Vite + React 18 SPA, plain JavaScript (no TypeScript). Hosted on Vercel:
  https://flag-check-five.vercel.app
- Sign-in: Clerk (`@clerk/react`). Storage: Neon Postgres, one JSONB row per
  user (`user_data`), reached only through `api/data.js`.
- Capacitor config exists (`capacitor.config.json`, remote `server.url`); there
  is no `ios/` or `android/` project in the repository yet. Its `errorPath` is
  `public/offline.html`, shown when the site cannot be reached. On iOS Capacitor
  also loads `errorPath` for navigations that were only cancelled: copy
  `AppViewController` from Gift-List's `SceneDelegate.swift` when `ios/` is added.
- The AI tab calls Groq **from the browser with the user's own key**; the key
  is part of the user's synced state. There is no server-side AI key.
  Nothing goes there before the reader agrees once per device (`aiConsentKey`).
- Visits and feedback: the owner's own script, loaded in `index.html` and the
  legal pages; `window.mc.feedback` sends the form. No cookies, no storage.

## Structure

- `src/App.jsx` — the whole UI (one large file). `src/lib/model.js` — the pure
  data model: repairing stored/imported state and the compatibility score.
  `src/lib/localStore.js` — the copy in this browser.
  `src/lib/sync.js` — deadlines and state comparison. `src/ErrorBoundary.jsx`.
  `src/components/` — first-screen text, footer, feedback form, account deletion.
- `public/privacy.html`, `terms.html`, `delete-account.html` — plain pages, served
  without `.html` (`cleanUrls`). They link to `/?feedback`, which opens the form;
  `/?register` opens sign-up.
- `api/data.js` — the only route: `GET`/`PUT`/`DELETE /api/data`, Clerk session
  required. `DELETE` removes the row and then the Clerk user. Clerk's own delete
  button is hidden, since it would leave the row; so would deleting a user from
  Clerk's dashboard.
  `api/_lib/guard.js` — body validation, size caps, allowed token origins, rate
  brake. A name starting with `_` under `api/` is not a route.
- `migrations/` — numbered SQL, run by hand, never from the build.
- `vercel.json` — function region and security headers.

## Run and check

```
npm install
npm run dev        # UI only; /api needs `vercel dev` and .env.local (see .env.example)
npm run check      # lint + unit tests + build — must pass before anything reaches main
npm run licenses   # regenerate THIRD-PARTY-NOTICES.md after a dependency change
```

There is no CI (GitHub Actions is not used on this account), so `npm run check`
locally is the gate.

## Git workflow

**Push to `main`; Vercel deploys `main` automatically.** Work on `main` or on a
short-lived branch merged right after `npm run check` passes. Never leave work
on a branch — only `main` is deployed. No force-push, no history rewrite.

## Paid services

**The owner does not pay for any service, GitHub above all.** Never propose, set
up or depend on anything that costs money: no paid plans or upgrades, no billing
changes, no GitHub Actions minutes, no paid APIs or hosting tiers. Choose the
free option; if there is none, say so plainly instead of suggesting a purchase.

## Rules that cost something to learn

- **This repository is public.** No key, token, connection string or personal
  detail in code, tests, docs or commit messages. `.env*` is git-ignored except
  `.env.example`. `CLERK_SECRET_KEY` and `DATABASE_URL` are server-only: never
  give them a `VITE_` prefix.
- **The user id comes only from the verified session token.** Nothing in the
  body, query or headers may name a row. `apiData.test.js` pins it.
- **Stored state is repaired, never trusted** (`normalizeState`). A value of the
  wrong type from an import file used to throw during render, and because state
  is saved and synced at once, one bad import blanked the account on every
  device. Anything new added to the state needs a line there and a test.
- **The AI key never travels in a backup file** (`backupOf`, `restoreBackup`): it is
  left out on export, and an import keeps the key already on the account.
- **Never save before knowing what the server holds.** If the first load fails,
  the next save pulls first and shows the conflict banner when the copies
  differ; a blind `PUT` with no `baseUpdatedAt` overwrote a newer copy from
  another phone.
- **Nothing waits on Clerk or the network without a deadline** (`withDeadline`,
  `fetchWithDeadline`): a sync that never settles never shows "error" either.
- **Whoever changes what leaves the device changes `public/privacy.html` in the
  same commit.** The page says what the AI, the statistics and the form send.
- **The first screen exists twice**, in `index.html` and in `Intro.jsx`;
  `publicPages.test.js` fails when they differ.
- **Errors leave the server as `internal_error` and nothing else**; the detail
  goes to the function log.
- **The session token must be issued to this site** (`authorizedParties` = the
  host the request arrived on). If the app is ever served from bundled files in
  a native shell, add its origin through `CLERK_AUTHORIZED_PARTIES`.
- **CSP is report-only** (`vercel.json`). It lists Clerk's development domain;
  a production Clerk instance (`clerk.<domain>`) must be added before enforcing.
- `no-undef` and `react/jsx-no-undef` in ESLint are the only thing that notices
  a missing import in this untyped codebase — keep `npm run lint` in the gate.
