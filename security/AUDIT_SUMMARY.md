# Security audit summary — Flag Check

Date: 2026-12-20, updated 2026-12-24. Scope: the whole repository at this commit, the built bundle, and
the public responses of the production site. No secrets were read.

| # | Category | Result |
|---|---|---|
| 1 | Secrets exposure | Tracked files and available git history scanned for key patterns: 0 hits. Built bundle: no server keys. `.env*` git-ignored. |
| 2 | Authentication | `/api/data` verifies the Clerk session token on every request. **Fixed:** the token must now be issued to this site (`authorizedParties`). |
| 3 | Authorization | The row is selected only by the verified user id; nothing from the request can name another user (test pinned). |
| 4 | Input validation | **Fixed:** body shape checked, 2 MB cap, at most 500 profiles, `baseUpdatedAt` checked. Client repairs stored/imported state. |
| 5 | Injection | SQL goes through tagged templates (parameterised). No `dangerouslySetInnerHTML`, no `eval`. |
| 6 | Error leakage | **Fixed:** 500 used to return the exception message; now `internal_error` only. |
| 7 | Rate limiting | **Added:** 180 requests/minute per user, in memory (best effort across instances). Durable limit: open. |
| 8 | CORS | The API sends no CORS headers: same-origin only. |
| 9 | Security headers | **Added:** HSTS, nosniff, frame DENY, Referrer-Policy, Permissions-Policy, COOP. |
| 10 | CSP | **Added as Report-Only.** Not enforced until observed clean. |
| 11 | SSRF | No server-side fetch of user-supplied URLs. |
| 12 | Data storage | Neon, EU (Frankfurt); function region `fra1`. One JSONB row per user. |
| 13 | Third parties | Clerk (sign-in), Neon (storage), Groq (called from the browser with the user's own key, after consent), the owner's own visit counter (no cookies). |
| 14 | Client storage | State in localStorage, including the user's own Groq key; the key is also synced to the server — open, owner's decision. |
| 15 | Privacy / legal | Privacy, terms and account-deletion pages; deletion removes the row, then the sign-in account, for the verified user only (tests). The controller's name and contact are open, owner. |
| 16 | Logging / monitoring | Errors go to the function log only; no error tracking — open. |
| 17 | Dependencies | `npm audit --omit=dev`: see README checks; 2 dev-only findings (vite/esbuild) need a major upgrade. |
