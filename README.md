<h1 align="center">HTTP Labs</h1>

<p align="center">40 hands-on challenges for learning HTTP and web security, from response headers to request smuggling.</p>

## What it does

- Every challenge is a real endpoint. Solve it with curl, Burp, a script or the browser.
- Four levels with ten challenges each.
- Accounts, flag submission and a scoreboard.
- Flags are derived from a secret in your `.env`, so they differ on every install.
- Optional AI assistant that gives hints and never sees the real flags.

| Level | Points | Topics |
|---|---|---|
| Easy | 10 | Headers, methods, cookies, query strings, redirects |
| Medium | 20 | Basic auth, CORS, range and conditional requests, brute force |
| Hard | 40 | JWT, SSRF, race conditions, IDOR, path traversal |
| Expert | 80 | Request smuggling, cache poisoning, hash length extension, chained exploits |

## Run it on localhost

You need [Node.js](https://nodejs.org) 22 or newer and PostgreSQL 17.

**1. Create a database.** With Docker:

```
docker run -d --name http-labs-db -e POSTGRES_PASSWORD=change-me -e POSTGRES_DB=http_labs -p 127.0.0.1:5432:5432 postgres:17-alpine
```

Or create an empty `http_labs` database on a PostgreSQL server you already have. The app creates its
own tables.

**2. Create a file named `.env`** in the project folder:

```
DATABASE_URL=postgresql://postgres:change-me@127.0.0.1:5432/http_labs
FLAG_SECRET=
```

Set `FLAG_SECRET` to a random string. This prints one:

```
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Changing `FLAG_SECRET` later changes every flag.

**3. Install, build and start:**

```
npm install
npm run build
npm start -- -p 4310 -H 127.0.0.1
```

Open <http://localhost:4310>, register an account and pick a challenge.

## Optional settings

Add these to `.env` and restart.

| Setting | |
|---|---|
| `RIVER_API_KEY` | Turns on the AI assistant. Hidden when empty |
| `AI_BASE_URL`, `AI_MODEL` | Use another OpenAI-compatible provider or model |
| `APP_URL` | `http://localhost:4310`, needed for Google sign-in |
| `AUTH_SECRET` | Another random string, needed for Google sign-in |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | From a Google OAuth web client with the redirect URI `http://localhost:4310/api/auth/google/callback` |

## Good to know

- The challenges are vulnerable on purpose. Keep the app on localhost.
- `src/lib/labs/` contains the challenge code, so reading it spoils the solutions.
- Never commit `.env`.

## Development

Built with Next.js, Drizzle and PostgreSQL.

```
npm run dev -- -p 4310
npm run typecheck
npm run lint
```
