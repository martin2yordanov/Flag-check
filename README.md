# Flag Check v3

React/Vite app. Apple Notes style checklist for green/red flags. Multi-profile, weighted scoring, streak, journal, compare, AI insights.

## Deploy

```bash
npm install
npm run build           # verify it builds

git init
git add .
git commit -m "init v3"
gh repo create martin2yordanov/flag-check --public --source=. --push

vercel --prod           # framework auto-detects Vite
```

Open the Vercel URL on iPhone → Share → Add to Home Screen.

## Local dev

```bash
npm install
npm run dev
```

Data: one row per signed-in user in Neon Postgres (through `/api/data`), with a copy in localStorage.
The optional Groq API key for the AI tab is the user's own; it is kept with their data and used for
requests made straight from the browser to api.groq.com, after the user agrees.

Public pages: `/privacy`, `/terms`, `/delete-account`.

## Checks

```bash
npm run check      # lint + unit tests + build
```

## Smoke check after a deploy

```bash
curl -s -o /dev/null -w "%{http_code}\n" https://flag-check-five.vercel.app/            # 200
curl -s -o /dev/null -w "%{http_code}\n" https://flag-check-five.vercel.app/api/data    # 401 (not 500/503)
curl -s -o /dev/null -w "%{http_code}\n" -X DELETE https://flag-check-five.vercel.app/api/data  # 401
curl -sI https://flag-check-five.vercel.app/ | grep -i x-frame-options                   # DENY
```

See `CLAUDE.md` for the project rules and `WHAT-IS-LEFT.md` for what remains.
